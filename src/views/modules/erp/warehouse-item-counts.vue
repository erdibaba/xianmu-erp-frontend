<template>
  <section v-if="groups.length" class="warehouse-item-counts" v-loading="loading">
    <el-alert v-if="error" :title="error" type="error" :closable="false"><el-button type="text" @click="refresh">重试</el-button></el-alert>
    <template v-if="requiredRows.length">
      <h4>整柜本次计费品数</h4>
      <p>同仓同柜填写一次，冷冻仓储、冷藏仓储及分色费共用；请按本次实际计费品数确认，不随剩余库存变化。</p>
      <el-table :data="requiredRows" border max-height="620" size="small">
        <el-table-column prop="warehouseName" label="计费仓库" min-width="200"></el-table-column>
        <el-table-column prop="containerNo" label="柜号" width="130" show-overflow-tooltip></el-table-column>
        <el-table-column label="本次计费品数（必填）" min-width="190"><template slot-scope="scope">
          <el-input :value="values[scope.row.key]" :disabled="disabled" placeholder="手动填写正整数" @input="change(scope.row, $event)"></el-input>
        </template></el-table-column>
      </el-table>
    </template>
  </section>
</template>
<script>
const key = row => `${row.warehouseId}|${String(row.containerNo || '').trim()}`
export default {
  props: {
    value: { type: Array, default: () => [] },
    rows: { type: Array, default: () => [] },
    date: { type: String, default: '' },
    warehouseField: { type: String, default: 'warehouseId' },
    warehouseId: { default: null },
    disabled: Boolean
  },
  data () { return { values: {}, modes: {}, loading: false, error: '', sequence: 0, pending: null } },
  computed: {
    groups () {
      const groups = new Map()
      this.rows.forEach(row => {
        const value = { warehouseId: this.warehouseId || row[this.warehouseField], containerNo: String(row.containerNo || '').trim() }
        if (!value.warehouseId) return
        value.key = key(value)
        value.warehouseName = (this.modes[value.warehouseId] || {}).warehouseName || row.warehouseName || String(value.warehouseId)
        groups.set(value.key, value)
      })
      return Array.from(groups.values())
    },
    requestKey () { return `${this.date.slice(0, 10)}|${Array.from(new Set(this.groups.map(row => row.warehouseId))).sort().join(',')}` },
    requiredRows () { return this.groups.filter(row => (this.modes[row.warehouseId] || {}).required) }
  },
  watch: {
    requestKey: { immediate: true, handler () { this.refresh() } },
    value: { immediate: true, deep: true, handler (rows) { this.values = {}; (rows || []).forEach(row => this.$set(this.values, key(row), row.itemCount)) } }
  },
  methods: {
    refresh () {
      const sequence = ++this.sequence
      this.error = ''
      this.modes = {}
      const ids = Array.from(new Set(this.groups.map(row => row.warehouseId)))
      if (!ids.length || !this.date) { this.loading = false; this.pending = Promise.resolve(); return this.pending }
      this.loading = true
      this.pending = this.$http({ url: this.$http.adornUrl('/erp/warehouse/item-billing/requirements'), method: 'get', params: this.$http.adornParams({ warehouseIds: ids.join(','), date: this.date.slice(0, 10) }) }).then(({ data }) => {
        if (sequence !== this.sequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '查询仓库计费方式失败')
        const modes = {}
        ;(data.list || []).forEach(row => { modes[row.warehouseId] = row })
        if (ids.some(id => !modes[id])) throw new Error('仓库计费方式返回不完整，请重试')
        this.modes = modes
      }).catch(error => { if (sequence === this.sequence) this.error = error.message || '查询仓库计费方式失败，请重试' }).then(() => { if (sequence === this.sequence) this.loading = false })
      return this.pending
    },
    change (row, value) { this.$set(this.values, row.key, value); this.$emit('input', this.payload()) },
    payload () { return this.requiredRows.map(row => ({ warehouseId: row.warehouseId, containerNo: row.containerNo, itemCount: this.values[row.key] === '' || this.values[row.key] === undefined ? null : Number(this.values[row.key]) })) },
    async validate () {
      await this.$nextTick()
      let sequence
      do { sequence = this.sequence; await this.pending } while (sequence !== this.sequence)
      if (this.error) { this.$message.error(this.error); return false }
      const invalid = this.requiredRows.find(row => !row.containerNo || !/^[1-9]\d*$/.test(String(this.values[row.key] || '')) || Number(this.values[row.key]) > 2147483647)
      if (invalid) { this.$message.error(`请填写柜号${invalid.containerNo || '（缺失）'}的整柜本次计费品数，必须为正整数`); return false }
      this.$emit('input', this.payload())
      return true
    }
  }
}
</script>
<style scoped>
.warehouse-item-counts { margin: 16px 0; }
h4 { margin: 0 0 8px; }
p { color: #606266; line-height: 1.6; margin: 0 0 10px; }
</style>
