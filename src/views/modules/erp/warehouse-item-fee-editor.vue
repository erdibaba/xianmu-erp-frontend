<template>
  <section class="item-fee-editor">
    <h4>仓库按品数分档</h4>
    <p>只改变费率档位，不改变费用发生条件、日期、重量和天数；分色与分拣是同一费用，启用品数方式后不叠加原分拣费。</p>
    <div v-for="fee in fees" :key="fee.type" class="item-fee-section">
      <el-form-item :label="fee.label">
        <el-radio-group v-model="rate[fee.field]">
          <el-radio label="LEGACY">原方式</el-radio><el-radio label="ITEM_COUNT">按品数分档</el-radio>
        </el-radio-group>
      </el-form-item>
      <template v-if="rate[fee.field] === 'ITEM_COUNT'">
        <el-button size="small" @click="add(fee.type)">新增{{ fee.label }}档位</el-button>
        <span class="fee-unit">{{ fee.unit }}；两端均包含，结束品数留空表示无上限</span>
        <el-table :data="rows(fee.type)" border size="small" max-height="620">
          <el-table-column label="开始品数" min-width="120"><template slot-scope="scope"><el-input v-model="scope.row.rangeStart" placeholder="正整数"></el-input></template></el-table-column>
          <el-table-column label="结束品数" min-width="140"><template slot-scope="scope"><el-input v-model="scope.row.rangeEnd" placeholder="留空为无上限"></el-input></template></el-table-column>
          <el-table-column :label="fee.unit" min-width="150"><template slot-scope="scope"><el-input v-model="scope.row.feeAmount" placeholder="非负金额，最多2位小数"></el-input></template></el-table-column>
          <el-table-column label="操作" width="80"><template slot-scope="scope"><el-button type="text" @click="remove(scope.row)">删除</el-button></template></el-table-column>
        </el-table>
      </template>
    </div>
  </section>
</template>
<script>
export default {
  props: { rate: { type: Object, required: true } },
  data () {
    return { fees: [
    { type: 'FROZEN_STORAGE', field: 'frozenStorageMode', label: '冷冻仓储费', unit: '元/吨/天' },
    { type: 'CHILLED_STORAGE', field: 'chilledStorageMode', label: '冷藏仓储费', unit: '元/吨/天' },
    { type: 'COLOR', field: 'colorFeeMode', label: '分色费', unit: '元/柜（本次一笔）' }
    ] }
  },
  methods: {
    rows (type) { return (this.rate.itemFeeTierList || []).filter(row => row.feeType === type) },
    add (type) { if (!this.rate.itemFeeTierList) this.$set(this.rate, 'itemFeeTierList', []); this.rate.itemFeeTierList.push({ feeType: type, rangeStart: '', rangeEnd: null, feeAmount: '' }) },
    remove (row) { this.rate.itemFeeTierList.splice(this.rate.itemFeeTierList.indexOf(row), 1) },
    payload () { return (this.rate.itemFeeTierList || []).map(row => ({ feeType: row.feeType, rangeStart: Number(row.rangeStart), rangeEnd: row.rangeEnd === '' || row.rangeEnd === null || row.rangeEnd === undefined ? null : Number(row.rangeEnd), feeAmount: Number(row.feeAmount) })) },
    validate () {
      for (const fee of this.fees) {
        const rows = this.rows(fee.type)
        if (this.rate[fee.field] === 'ITEM_COUNT' && !rows.length) return `请维护${fee.label}品数档位`
        for (const row of rows) {
          if (!/^[1-9]\d*$/.test(String(row.rangeStart)) || Number(row.rangeStart) > 2147483647) return '档位开始品数必须为正整数'
          if (row.rangeEnd !== '' && row.rangeEnd !== null && row.rangeEnd !== undefined && (!/^[1-9]\d*$/.test(String(row.rangeEnd)) || Number(row.rangeEnd) < Number(row.rangeStart) || Number(row.rangeEnd) > 2147483647)) return '档位结束品数不能小于开始品数，留空为无上限'
          if (!/^\d+(\.\d{1,2})?$/.test(String(row.feeAmount)) || Number(row.feeAmount) >= 1000000000000) return '档位费率必须为非负金额，沿用原费率最多2位小数'
        }
        const sorted = rows.slice().sort((a, b) => Number(a.rangeStart) - Number(b.rangeStart))
        for (let i = 1; i < sorted.length; i++) {
          const end = sorted[i - 1].rangeEnd
          if (end === '' || end === null || end === undefined || Number(sorted[i].rangeStart) <= Number(end)) return `${fee.label}档位重叠，请明确边界`
        }
      }
      return ''
    }
  }
}
</script>
<style scoped>
.item-fee-editor { padding: 16px; border: 1px solid #dcdfe6; margin: 12px 0; }
h4 { margin: 0 0 8px; }
p, .fee-unit { color: #606266; line-height: 1.6; }
.item-fee-section { margin: 16px 0; }
.el-table { margin-top: 8px; }
</style>
