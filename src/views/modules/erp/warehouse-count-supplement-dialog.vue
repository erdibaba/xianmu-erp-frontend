<template>
  <el-dialog title="补录计费品数" :visible.sync="visible" width="94%" append-to-body
             :close-on-click-modal="false" :close-on-press-escape="false" :before-close="close">
    <div class="count-supplement-summary">
      <strong>{{ adjustment ? '转仓、鲜转冻' : '原始入库' }} · {{ rows.length }} 条待补录</strong>
      <span>只显示仍有库存且缺少计费品数的来源。原品项供核对，请按仓库实际计费口径填写，不自动带入。</span>
    </div>
    <el-form :inline="true" size="small" class="count-supplement-filters" @submit.native.prevent>
      <el-form-item>
        <el-input v-model="keyword" clearable :placeholder="adjustment ? '柜号 / 调整单号 / 确认函 / 产品' : '柜号 / 确认函 / 产品'" @input="page = 1"></el-input>
      </el-form-item>
      <el-form-item>
        <el-select v-model="warehouseId" filterable clearable placeholder="全部仓库" @change="page = 1">
          <el-option v-for="warehouse in warehouses" :key="warehouse.id" :label="warehouse.name" :value="warehouse.id"></el-option>
        </el-select>
      </el-form-item>
    </el-form>
    <el-table v-loading="loading" :data="pageRows" :row-key="rowKey" border stripe size="small" :max-height="540"
              :empty-text="loadError || '没有符合条件的待补录记录'">
      <el-table-column v-if="adjustment" prop="adjustmentNo" label="调整单号" min-width="175" show-overflow-tooltip></el-table-column>
      <el-table-column prop="warehouseName" label="仓库" min-width="165" show-overflow-tooltip></el-table-column>
      <el-table-column prop="containerNo" label="柜号" width="132"></el-table-column>
      <el-table-column prop="businessDate" :label="adjustment ? '业务日期' : '入库日期'" width="110"></el-table-column>
      <el-table-column prop="confirmContracts" label="关联确认函" min-width="154" show-overflow-tooltip></el-table-column>
      <el-table-column prop="products" label="原业务产品" min-width="195" show-overflow-tooltip></el-table-column>
      <el-table-column prop="referenceProductCount" label="原品项数（参考）" width="118" align="right"></el-table-column>
      <el-table-column prop="requiredFees" label="需补费用" min-width="110" show-overflow-tooltip></el-table-column>
      <el-table-column label="计费品数" width="106" fixed="right">
        <template slot-scope="scope">
          <el-input v-model.trim="scope.row.itemCount" size="mini" maxlength="10" placeholder="待填写" :disabled="saving"></el-input>
        </template>
      </el-table-column>
      <el-table-column v-if="hasGrossBands" label="计费毛重KG" width="128" fixed="right">
        <template slot-scope="scope">
          <el-input v-if="needsGross(scope.row)" v-model.trim="scope.row.grossWeightKg" size="mini" maxlength="21"
                    placeholder="必填" :disabled="saving"></el-input>
          <span v-else>—</span>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination :current-page="page" :page-size="pageSize" :page-sizes="[10, 20, 50]" :total="filtered.length"
                   layout="total, sizes, prev, pager, next" @size-change="changePageSize" @current-change="page = $event">
    </el-pagination>
    <div slot="footer" class="count-supplement-footer">
      <span>已填 {{ filled.length }} 条（含其他页），空白不保存。每次最多保存 100 条。</span>
      <el-button v-if="loadError" :disabled="loading || saving" @click="load">重试查询</el-button>
      <el-button :disabled="saving" @click="close()">关闭</el-button>
      <el-button type="primary" :loading="saving" :disabled="!filled.length || loading" @click="save">保存已填品数</el-button>
    </div>
  </el-dialog>
</template>

<script>
import { buildCountSupplementInputs, needsCountSupplementGross } from '@/utils/warehouse-count-supplement'

export default {
  props: { adjustment: { type: Boolean, default: false } },
  data () {
    return { visible: false, loading: false, saving: false, loadError: '', rows: [], keyword: '', warehouseId: '', page: 1, pageSize: 10 }
  },
  computed: {
    endpoint () { return `/erp/warehouse/item-billing/supplement/${this.adjustment ? 'adjustment' : 'inbound'}` },
    warehouses () {
      const index = new Map()
      this.rows.forEach(row => index.set(row.warehouseId, { id: row.warehouseId, name: row.warehouseName }))
      return Array.from(index.values())
    },
    filtered () {
      const q = this.keyword.trim().toLowerCase()
      return this.rows.filter(row => (!this.warehouseId || row.warehouseId === this.warehouseId) && (!q ||
        [row.containerNo, row.adjustmentNo, row.confirmContracts, row.products].some(value => String(value || '').toLowerCase().includes(q))))
    },
    pageRows () { return this.filtered.slice((this.page - 1) * this.pageSize, this.page * this.pageSize) },
    filled () { return this.rows.filter(row => row.itemCount !== '') },
    hasGrossBands () { return this.rows.some(row => (row.grossBands || []).length > 0) }
  },
  methods: {
    needsGross: needsCountSupplementGross,
    rowKey (row) { return `${row.sourceId}|${row.warehouseId}|${row.containerNo}` },
    changePageSize (size) { this.pageSize = size; this.page = 1 },
    open () {
      if (this.loading || this.saving) return
      this.keyword = ''
      this.warehouseId = ''
      this.rows = []
      this.visible = true
      this.load()
    },
    close (done) {
      if (this.saving) return
      const dismiss = () => typeof done === 'function' ? done() : (this.visible = false)
      if (!this.filled.length) return dismiss()
      this.$confirm('还有尚未保存的计费品数，关闭后将放弃本次填写。', '确认关闭', { type: 'warning' })
        .then(dismiss).catch(() => {})
    },
    async load () {
      this.loading = true
      this.loadError = ''
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl(this.endpoint), method: 'get' })
        if (!data || data.code !== 0) throw new Error(data && data.msg ? data.msg : '查询待补录品数失败')
        this.rows = (data.list || []).map(row => ({ ...row, itemCount: '', grossWeightKg: '' }))
        if (this.warehouseId && !this.warehouses.some(warehouse => warehouse.id === this.warehouseId)) this.warehouseId = ''
        this.page = 1
      } catch (e) {
        this.loadError = e.message || '查询待补录品数失败'
      } finally {
        this.loading = false
      }
    },
    async save () {
      if (this.saving || this.loading || !this.filled.length) return
      this.saving = true
      try {
        const inputs = buildCountSupplementInputs(this.filled)
        const { data } = await this.$http({
          url: this.$http.adornUrl(this.endpoint), method: 'post', data: this.$http.adornData(inputs, false)
        })
        if (!data || data.code !== 0) throw new Error(data && data.msg ? data.msg : '计费品数补录失败')
        const keys = new Set(inputs.map(this.rowKey))
        this.rows = this.rows.filter(row => !keys.has(this.rowKey(row)))
        this.$message.success(`已补录 ${data.saved} 条计费品数`)
        this.$emit('saved')
        await this.load()
      } catch (e) {
        this.$message.error(e.message || '计费品数补录失败')
      } finally {
        this.saving = false
      }
    }
  }
}
</script>

<style scoped>
.count-supplement-summary { display: flex; flex-wrap: wrap; gap: 8px 16px; padding: 12px; background: #f1f7fa; border: 1px solid #dbe8ef; }
.count-supplement-filters { margin-top: 14px; }
.count-supplement-filters .el-input { width: 255px; max-width: 100%; }
.count-supplement-footer > span { display: inline-block; margin-right: 12px; margin-bottom: 8px; }
</style>
