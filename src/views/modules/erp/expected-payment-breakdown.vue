<template>
  <el-dialog title="系统预计应付明细" :visible.sync="visible" width="min(540px, 94vw)" append-to-body
    :close-on-click-modal="false" @close="sequence++">
    <div v-loading="loading" class="expected-payment-detail">
      <div class="expected-payment-caption">
        <strong>{{ batchNo }}</strong>
        <span>{{ source }}<template v-if="date"> · {{ date }}</template></span>
      </div>
      <el-alert v-if="error" :title="error" type="warning" :closable="false" show-icon></el-alert>
      <template v-if="breakdown">
        <el-table :data="breakdown.items" border size="mini" max-height="420">
          <el-table-column prop="label" label="费用项目" min-width="185"></el-table-column>
          <el-table-column label="金额（元）" width="122" align="right">
            <template slot-scope="scope">{{ money(scope.row.amount) }}</template>
          </el-table-column>
          <el-table-column label="是否计入" width="92" align="center">
            <template slot-scope="scope">{{ scope.row.included ? '计入' : '仅供参考' }}</template>
          </el-table-column>
        </el-table>
        <p v-if="breakdown.items.some(item => item.label === '未拆分差额')" class="expected-payment-note">
          未拆分差额是原预计应付与可核实项目之差，不当作新费用。
        </p>
        <div class="expected-payment-total">系统预计应付：<strong>¥{{ money(breakdown.total) }}</strong></div>
      </template>
    </div>
    <span slot="footer"><el-button size="small" @click="visible = false">关闭</el-button></span>
  </el-dialog>
</template>

<script>
export default {
  data () {
    return { visible: false, loading: false, sequence: 0, batchNo: '', source: '', date: '', breakdown: null, error: '' }
  },
  methods: {
    money (value) {
      return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    show (values) {
      if (values && values.total != null && Array.isArray(values.items)) this.breakdown = values
      else this.error = '没有可核实的系统预计应付明细，请刷新后重试。'
    },
    async open (row, estimate) {
      const request = ++this.sequence
      this.visible = true
      this.loading = false
      this.batchNo = row.batchNo
      this.source = row.settlementId ? '已保存对账' : '列表试算'
      this.date = row.settlementId ? String(row.settlementDate || '').slice(0, 10) : (estimate && estimate.date) || ''
      this.error = ''
      this.breakdown = null
      if (!row.settlementId) return this.show(estimate && estimate.breakdown)
      this.loading = true
      try {
        const { data } = await this.$http({
          url: this.$http.adornUrl('/erp/funder-finance/fee-reconciliation/info'),
          method: 'get',
          params: this.$http.adornParams({ settlementId: row.settlementId })
        })
        if (request !== this.sequence) return
        if (!data || data.code !== 0) throw new Error((data && data.msg) || '无法读取系统预计应付明细')
        this.show(data.expectedPaymentBreakdown)
      } catch (error) {
        if (request === this.sequence) this.error = error.message || '无法读取系统预计应付明细'
      } finally {
        if (request === this.sequence) this.loading = false
      }
    }
  }
}
</script>

<style scoped>
.expected-payment-detail { min-height: 86px; }
.expected-payment-caption { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.expected-payment-caption span, .expected-payment-note { color: #606266; font-size: 12px; }
.expected-payment-total { margin-top: 12px; text-align: right; }
</style>
