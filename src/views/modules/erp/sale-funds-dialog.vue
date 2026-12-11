<template>
  <el-dialog :visible.sync="visible" :title="'销售单资金' + (orderNo ? ' · ' + orderNo : '')"
    width="min(1120px, 94vw)" append-to-body @close="invalidate">
    <div v-loading="loading" class="funds-body">
      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon></el-alert>
      <template v-if="funds">
        <div class="funds-summary">
          <div><span>销售总金额（元）</span><strong class="erp-sale-amount">{{ money(funds.saleAmount, '待定价') }}</strong></div>
          <div><span>已确认定金（元）</span><strong>{{ money(funds.depositAmount, '无已确认金额') }}</strong></div>
          <div><span>定金付清状态</span><strong>{{ depositLabel }}</strong></div>
        </div>
        <section>
          <h4>定金水单</h4>
          <el-table :data="funds.depositVouchers" size="mini" border empty-text="没有定金水单">
            <el-table-column prop="fileName" label="附件" min-width="190" show-overflow-tooltip></el-table-column>
            <el-table-column label="打款日期" width="118"><template slot-scope="scope">{{ date(scope.row.paymentDate) }}</template></el-table-column>
            <el-table-column label="登记金额（元）" width="130" align="right"><template slot-scope="scope">{{ money(scope.row.amount) }}</template></el-table-column>
            <el-table-column label="操作" width="108"><template slot-scope="scope">
              <el-button type="text" size="mini" @click="fileAction(scope.row, true)">预览</el-button>
              <el-button type="text" size="mini" @click="fileAction(scope.row, false)">下载</el-button>
            </template></el-table-column>
          </el-table>
        </section>
        <section v-if="funds.fullPayment" class="full-payment">
          <strong>全款水单</strong><span>{{ money(funds.fullPayment.amount, '未确认金额') }}</span>
          <span>{{ date(funds.fullPayment.paymentDate) }}</span>
          <el-button type="text" size="mini" @click="fileAction(funds.fullPayment, true)">预览</el-button>
          <el-button type="text" size="mini" @click="fileAction(funds.fullPayment, false)">下载</el-button>
        </section>
        <section>
          <h4>出库批次收款（元）</h4>
          <p class="funds-note">预计：尚无有效回单，按出库计划计货款；实收只显示已确认的来款。</p>
          <el-table :data="funds.batches" size="mini" border empty-text="没有出库批次">
            <el-table-column prop="batchNo" label="出库批次" min-width="137" show-overflow-tooltip></el-table-column>
            <el-table-column label="批次货款" width="122" align="right"><template slot-scope="scope">
              {{ money(scope.row.goodsAmount) }}<small v-if="scope.row.estimated && scope.row.goodsAmount != null" class="funds-estimated">预计</small>
            </template></el-table-column>
            <el-table-column label="定金抵扣" width="100" align="right"><template slot-scope="scope">{{ money(scope.row.depositDeduction) }}</template></el-table-column>
            <el-table-column label="应收" width="111" align="right"><template slot-scope="scope">{{ money(scope.row.receivable) }}</template></el-table-column>
            <el-table-column label="实收" width="111" align="right"><template slot-scope="scope">{{ money(scope.row.received) }}</template></el-table-column>
            <el-table-column label="来款状态" width="112"><template slot-scope="scope">
              {{ scope.row.paymentStatus }}<small v-if="scope.row.paymentDate" class="funds-note funds-date">{{ date(scope.row.paymentDate) }}</small>
            </template></el-table-column>
            <el-table-column label="来款水单" min-width="181"><template slot-scope="scope">
              <div v-for="(voucher, index) in scope.row.vouchers" :key="voucher.id" :title="voucher.fileName" class="funds-voucher">
                <span>水单 {{ index + 1 }}<template v-if="voucher.amount != null"> {{ money(voucher.amount) }}</template></span>
                <el-button type="text" size="mini" @click="fileAction(voucher, true)">预览</el-button>
                <el-button type="text" size="mini" @click="fileAction(voucher, false)">下载</el-button>
              </div>
              <span v-if="!scope.row.vouchers.length">-</span>
            </template></el-table-column>
          </el-table>
        </section>
      </template>
    </div>
    <span slot="footer"><el-button @click="visible = false">关闭</el-button></span>
  </el-dialog>
</template>

<script>
import { depositLabels } from './sale-deposit-status'

export default {
  data () {
    return { visible: false, loading: false, error: '', orderId: null, orderNo: '', funds: null, request: 0 }
  },
  computed: {
    depositLabel () {
      return this.funds ? depositLabels[this.funds.depositStatus] || '-' : '-'
    }
  },
  methods: {
    invalidate () { this.request += 1 },
    async open (order) {
      const id = ++this.request
      this.orderId = order.id
      this.orderNo = order.orderNo
      this.funds = null
      this.error = ''
      this.loading = true
      this.visible = true
      try {
        const { data } = await this.$http({ url: this.$http.adornUrl(`/erp/saleorder/info/${order.id}/funds`), method: 'get' })
        if (id !== this.request) return
        if (!data || data.code !== 0 || !data.funds) throw new Error((data && data.msg) || '查询资金信息失败')
        this.funds = data.funds
      } catch (e) {
        if (id === this.request) this.error = e.message || '查询资金信息失败'
      } finally {
        if (id === this.request) this.loading = false
      }
    },
    money (value, empty = '-') {
      if (value == null || value === '') return empty
      return Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    date (value) { return value ? String(value).slice(0, 10) : '-' },
    async fileAction (file, preview) {
      const popup = preview ? window.open('about:blank', '_blank') : null
      if (preview && !popup) return this.$message.warning('浏览器阻止打开预览窗口，请允许弹窗后重试')
      if (popup) popup.opener = null
      try {
        const { data, headers } = await this.$http({
          url: this.$http.adornUrl(`/erp/saleorder/info/${this.orderId}/funds/voucher/${file.id}`),
          method: 'get',
          responseType: 'blob',
          params: { preview: preview ? 1 : 0 }
        })
        const type = String((headers && headers['content-type']) || (data && data.type) || '').split(';')[0].toLowerCase()
        if (!data || !data.size || type === 'application/json' || type === 'text/html') throw new Error('无法读取水单附件')
        if (preview && !['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'].includes(type)) {
          throw new Error('该附件格式不支持在线预览，请下载查看')
        }
        const url = URL.createObjectURL(data)
        if (popup) popup.location.href = url
        else {
          const link = document.createElement('a')
          link.href = url
          link.download = file.fileName || '水单'
          document.body.appendChild(link)
          link.click()
          link.remove()
        }
        setTimeout(() => URL.revokeObjectURL(url), 120000)
      } catch (e) {
        if (popup && !popup.closed) popup.close()
        this.$message.error(e.message || '无法读取水单附件')
      }
    }
  }
}
</script>

<style scoped>
.funds-body { min-height: 110px; max-height: 66vh; overflow-y: auto; }
.funds-summary { display: flex; flex-wrap: wrap; gap: 16px; }
.funds-summary div { flex: 1; min-width: 170px; padding: 12px; background: #f5f7fa; }
.funds-summary strong { display: block; margin-top: 6px; font-size: 18px; }
.funds-body h4 { margin: 16px 0 8px; }
.funds-note { margin: 4px 0 8px; color: #636b77; }
.funds-estimated { color: #9a6700; display: block; }
.funds-date { display: block; }
.full-payment, .funds-voucher { display: flex; align-items: baseline; flex-wrap: wrap; gap: 6px; }
.full-payment { margin-top: 12px; }
.funds-voucher .el-button + .el-button { margin-left: 0; }
</style>
