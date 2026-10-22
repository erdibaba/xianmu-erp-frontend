<template>
  <el-dialog title="调整销售单剩余数量" :visible.sync="visible" :close-on-click-modal="false" width="1180px" top="2vh" append-to-body>
    <el-alert title="仅调整尚未实际出库的剩余数量。已出库数量和正在执行批次的计划数量不能减少；已出库部分如需退回，请使用销售退货。" type="warning" :closable="false" show-icon></el-alert>
    <el-table :data="itemList" border stripe v-loading="loading" height="560" style="margin-top: 14px;">
      <el-table-column type="index" label="序号" width="55" align="center"></el-table-column>
      <el-table-column prop="productCode" label="产品编码" width="100"></el-table-column>
      <el-table-column prop="marketCirculationName" label="市场流通名称" min-width="160" show-overflow-tooltip></el-table-column>
      <el-table-column prop="confirmContractNo" label="确认函合同号" width="135" show-overflow-tooltip></el-table-column>
      <el-table-column prop="containerNo" label="柜号" width="125" show-overflow-tooltip></el-table-column>
      <el-table-column prop="factoryNo" label="厂号" width="80"></el-table-column>
      <el-table-column label="生产日期" width="105" align="center"><template slot-scope="s">{{ dateText(s.row.productionDate) }}</template></el-table-column>
      <el-table-column label="过期日期" width="105" align="center"><template slot-scope="s">{{ dateText(s.row.expiryDate) }}</template></el-table-column>
      <el-table-column label="当前箱数" width="90" align="right"><template slot-scope="s">{{ numberText(s.row.currentBoxes, 3) }}</template></el-table-column>
      <el-table-column label="最低箱数" width="90" align="right"><template slot-scope="s">{{ numberText(s.row.minimumBoxes, 3) }}</template></el-table-column>
      <el-table-column label="调整后箱数" width="145">
        <template slot-scope="s"><el-input-number v-model="s.row.adjustedBoxes" :min="adjustmentInputMin(s.row.currentBoxes, s.row.minimumBoxes)" :precision="3" :controls="false" style="width: 125px;"></el-input-number></template>
      </el-table-column>
      <el-table-column label="当前重量KG" width="110" align="right"><template slot-scope="s">{{ numberText(s.row.currentWeightKg, 3) }}</template></el-table-column>
      <el-table-column label="最低重量KG" width="110" align="right"><template slot-scope="s">{{ numberText(s.row.minimumWeightKg, 3) }}</template></el-table-column>
      <el-table-column label="调整后重量KG" width="150">
        <template slot-scope="s"><el-input-number v-model="s.row.adjustedWeightKg" :min="adjustmentInputMin(s.row.currentWeightKg, s.row.minimumWeightKg)" :precision="3" :controls="false" style="width: 130px;"></el-input-number></template>
      </el-table-column>
    </el-table>
    <span slot="footer">
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存调整</el-button>
    </span>
  </el-dialog>
</template>

<script>
export default {
  data () {
    return { visible: false, saleOrderId: 0, itemList: [], loading: false, saving: false }
  },
  methods: {
    adjustmentInputMin (currentValue, minimumValue) {
      const current = Number(currentValue || 0)
      const minimum = Number(minimumValue || 0)
      // Preserve historical originals below shipped totals; the server still validates intentional edits.
      return Math.max(0, Math.min(Number.isFinite(current) ? current : 0, Number.isFinite(minimum) ? minimum : 0))
    },
    init (saleOrderId) {
      this.visible = true
      this.saleOrderId = saleOrderId
      this.itemList = []
      this.loading = true
      this.$http({
        url: this.$http.adornUrl('/erp/saleorder/remaining-adjust/items/' + saleOrderId),
        method: 'get'
      }).then(({ data }) => {
        if (data && data.code === 0) this.itemList = data.list || []
        else this.$message.error((data && data.msg) || '加载可调整明细失败')
      }).finally(() => { this.loading = false })
    },
    numberText (value, precision) {
      const number = Number(value || 0)
      return Number.isFinite(number) ? number.toFixed(precision) : '0'
    },
    dateText (value) {
      if (!value) return '-'
      return String(value).substring(0, 10)
    },
    save () {
      if (!this.itemList.length) return
      this.$confirm('保存后会立即更新销售单剩余数量，已出库和执行中批次不受影响，是否继续？', '确认调整', { type: 'warning' }).then(() => {
        this.saving = true
        this.$http({
          url: this.$http.adornUrl('/erp/saleorder/remaining-adjust/save'),
          method: 'post',
          data: this.$http.adornData({ saleOrderId: this.saleOrderId, itemList: this.itemList })
        }).then(({ data }) => {
          if (data && data.code === 0) {
            this.$message.success('销售单剩余数量已调整')
            this.visible = false
            this.$emit('refreshDataList')
          } else this.$message.error((data && data.msg) || '调整失败')
        }).finally(() => { this.saving = false })
      }).catch(() => {})
    }
  }
}
</script>
