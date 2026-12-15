<template>
  <section class="sale-outbound-difference">
    <div v-if="legacy || !completed" class="difference-head">
      <slot></slot>
      <el-button v-if="legacy && editable" type="text" size="mini" :disabled="busy" @click="enableLegacy">启用本单差价结算</el-button>
    </div>
    <div v-else class="outbound-adjustment-summary difference-head">
      <span>整单多退少补汇总：</span>
      <strong v-if="view.amount != null" :class="amount > 0 ? 'refund' : 'supplement'">{{ amount === 0 ? '无需退补' : (amount > 0 ? '应退款' : '应补款') + ' ¥' + money(Math.abs(amount)) }}</strong>
      <span v-else>{{ busy ? '正在核算' : (view.message || '暂无差价结果') }}</span>
      <el-tag v-if="view.status === 'SETTLED'" size="mini" type="success">差价已结清</el-tag>
      <el-tag v-if="view.status === 'PENDING'" size="mini" type="warning">差价待结清</el-tag>
      <el-tag v-if="view.status === 'CHANGED'" size="mini" type="danger">已结清，计算依据待复核</el-tag>
      <el-button v-if="view.status" type="text" size="mini" @click="open">{{ view.status === 'PENDING' && editable ? '登记差价水单' : '查看差价明细' }}</el-button>
      <el-button v-if="loadError" type="text" size="mini" @click="load">重新加载</el-button>
    </div>
    <el-dialog title="整单多退少补及差价水单" :visible.sync="dialog" append-to-body width="min(1100px, 95vw)" :close-on-click-modal="false">
      <section v-loading="busy">
        <div v-if="view.contractAmount != null" class="difference-tip">
          原销售合同金额 ¥{{ money(view.contractAmount) }} − 已完成批次实际货款 ¥{{ money(view.actualGoodsAmount) }}。
          批次货款不扣定金，不含利息和库费；合同已含抄码加重，不再重复加重。
        </div>
        <p v-else-if="view.lines && view.lines.length" class="difference-tip">历史结清口径：按抄码后的应出重量与实际出库重量之差验算。</p>
        <el-alert v-if="view.receivedDifference != null && Number(view.receivedDifference) !== 0"
          :title="'已登记收款 ¥' + money(view.receivedGoodsAmount) + ' 与合同金额差 ¥' + money(view.receivedDifference) + '，请单独核对，不计入本次退补。'"
          type="warning" :closable="false" show-icon></el-alert>
        <el-alert v-if="view.message" :title="view.message" type="warning" :closable="false" show-icon></el-alert>
        <el-table v-if="view.lines && view.lines.length" :data="view.lines" border size="mini" max-height="570">
          <el-table-column prop="productCode" label="产品编码" min-width="85"></el-table-column>
          <el-table-column prop="productName" label="品名" min-width="120" show-overflow-tooltip></el-table-column>
          <el-table-column label="抄码" width="62"><template slot-scope="s">{{ s.row.scan ? '是' : '否' }}</template></el-table-column>
          <el-table-column label="应出重量(KG)" min-width="100" align="right"><template slot-scope="s">{{ kg(s.row.expected) }}</template></el-table-column>
          <el-table-column label="计价应出(KG)" min-width="100" align="right"><template slot-scope="s">{{ kg(s.row.settlementWeight) }}</template></el-table-column>
          <el-table-column label="实际出库(KG)" min-width="100" align="right"><template slot-scope="s">{{ kg(s.row.actual) }}</template></el-table-column>
          <el-table-column label="单价" width="84" align="right"><template slot-scope="s">{{ s.row.salePrice }}</template></el-table-column>
          <el-table-column v-if="view.contractAmount == null" label="应退/应补(元)" min-width="110" align="right"><template slot-scope="s">{{ money(s.row.amount) }}</template></el-table-column>
        </el-table>
        <p v-if="view.amount != null" class="difference-tip">{{ amount === 0 ? '整单无需退补' : (amount > 0 ? '整单应退 ' : '整单应补 ') + money(Math.abs(amount)) + ' 元' }}。正数为应退，负数为应补。</p>
        <p v-if="view.confirmedDifference != null" class="difference-tip">已确认结清金额：{{ money(Math.abs(view.confirmedDifference)) }} 元</p>
        <div v-if="canUpload" class="difference-tip">
          <input ref="files" type="file" accept=".pdf,.png,.jpg,.jpeg,.bmp,.tif,.tiff,.webp" multiple hidden @change="upload">
          <el-button type="primary" size="small" :disabled="busy" @click="$refs.files.click()">上传并识别{{ amount > 0 ? '退款' : '补款' }}水单</el-button>
          <span>{{ amount > 0 ? '请上传我方退款凭证' : '请上传客户补款凭证' }}，不计入原货款水单。</span>
        </div>
        <el-form v-if="vouchers.length || canUpload || view.paymentDate" label-width="104px" size="small">
          <sale-outbound-bank-slips v-if="vouchers.length" :batch="bankSlipForm" :editable="canUpload" :remove-only="editable && view.status === 'DRAFT_CHANGED'" :busy="busy" total-label="差价水单合计" @input="vouchers = $event" @preview="$emit('preview', $event)" @download="$emit('download', $event)" @remove="remove"></sale-outbound-bank-slips>
          <el-form-item v-if="canUpload || view.paymentDate" label="差价付款日期" :required="canUpload">
            <el-date-picker v-model="paymentDate" type="date" value-format="yyyy-MM-dd" :disabled="!canUpload || busy"></el-date-picker>
          </el-form-item>
        </el-form>
      </section>
      <span slot="footer">
        <el-button :disabled="busy" @click="dialog = false">关闭</el-button>
        <el-button v-if="canUpload" :disabled="busy || !vouchers.length" @click="confirm(false)">保存水单核对</el-button>
        <el-button v-if="canUpload" type="primary" :disabled="busy || !vouchers.length" @click="confirm(true)">确认差价结清</el-button>
      </span>
    </el-dialog>
  </section>
</template>

<script>
import SaleOutboundBankSlips from './sale-outbound-bank-slips'

const { bankSlipTotal, bankSlipValidationError } = SaleOutboundBankSlips.bankSlipUtils

export default {
  components: { SaleOutboundBankSlips },
  props: { saleId: [String, Number], completed: Boolean, editable: Boolean },
  data () { return { view: {}, vouchers: [], paymentDate: '', dialog: false, busy: false, loadError: false } },
  computed: {
    legacy () { return this.view.status === 'LEGACY' },
    amount () { return Number(this.view.amount || 0) },
    canUpload () { return this.editable && this.view.status === 'PENDING' },
    bankSlipForm () { return { bankSlipVoucherList: this.vouchers, bankPaymentDateModified: this.paymentDate } }
  },
  mounted () { if (this.completed) this.load() },
  watch: { completed (value) { if (value) this.load() } },
  methods: {
    kg (value) { return Number(value).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 5 }) },
    money (value) { return Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    open () { this.dialog = true },
    async request (suffix, options, keepEdits = false) {
      if (this.busy || !this.saleId) return false
      this.busy = true
      try {
        const { data } = await this.$http(Object.assign({ url: this.$http.adornUrl(`/erp/saleorder/outbound/difference/${this.saleId}${suffix}`) }, options))
        if (!data || data.code !== 0 || !data.difference) throw new Error((data && data.msg) || '处理差价失败')
        const edited = keepEdits ? this.vouchers : []
        this.view = data.difference
        const files = this.view.files || []
        this.vouchers = (this.view.bankSlipVoucherList || []).map(row => Object.assign({}, row,
          edited.find(old => String(old.fileId) === String(row.fileId)), { file: files.find(file => String(file.id) === String(row.fileId)) }))
        const recognizedDate = String((this.vouchers.find(row => row.bankPaymentDateRecognized) || {}).bankPaymentDateRecognized || '').match(/^\d{4}-\d{2}-\d{2}/)
        this.paymentDate = (this.view.paymentDate ? String(this.view.paymentDate).slice(0, 10) : '') ||
          (keepEdits ? this.paymentDate : '') || (recognizedDate ? recognizedDate[0] : '')
        this.loadError = false
        this.$emit('show-legacy', this.legacy)
        return true
      } catch (e) {
        if (!suffix) this.loadError = true
        this.$message.error(e.message || '处理差价失败')
        return false
      } finally { this.busy = false }
    },
    load () { return this.request('', { method: 'get', params: this.$http.adornParams({}) }) },
    enableLegacy () {
      return this.$confirm('仅用于已核实尚未线下退补的历史单。确认启用后，按原销售合同金额减实际批次货款重新核算。', '启用本单差价结算', { type: 'warning' })
        .then(async () => {
          if (await this.request('/enable?unpaidConfirmed=true', { method: 'post' })) this.open()
        }, () => {})
    },
    upload (event) {
      const files = Array.from(event.target.files || [])
      event.target.value = ''
      if (!this.canUpload || !files.length) return
      const payload = new FormData()
      files.forEach(file => payload.append('files', file))
      return this.request('/upload', { method: 'post', data: payload, headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300000 }, true)
    },
    remove (file) {
      return this.$confirm('删除这张未结清的差价水单？', '删除差价水单', { type: 'warning' })
        .then(() => this.request(`/file/${file.id}/delete`, { method: 'post' }, true), () => {})
    },
    confirm (settle = true) {
      const problem = bankSlipValidationError(this.bankSlipForm)
      if (problem) return this.$message.error(problem.replace('本批次付款日期', '差价付款日期'))
      if (settle && bankSlipTotal(this.vouchers) !== Math.abs(this.amount)) return this.$message.error('确认金额合计必须等于整单应退或应补金额')
      const vouchers = this.vouchers.map(({ fileId, bankAmountModified, bankCode, bankSerialNoModified, bankPayerNameModified, bankPayeeNameModified }) => ({
        fileId, bankAmountModified: String(bankAmountModified).replace(/,/g, ''), bankCode, bankSerialNoModified, bankPayerNameModified, bankPayeeNameModified
      }))
      const save = async () => {
        if (await this.request(settle ? '/confirm' : '/save', { method: 'post', data: this.$http.adornData({ signature: this.view.signature, paymentDate: this.paymentDate, vouchers }) })) {
          this.$message.success(settle ? '差价已结清' : '已保存水单核对，差价未结清')
        }
      }
      return settle ? this.$confirm('确认水单方向、付款日期和金额无误？此操作只确认差价结清，不改变出库。', '确认差价结清', { type: 'warning' }).then(save, () => {}) : save()
    }
  }
}
</script>

<style scoped>
.difference-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.difference-head .refund { color: #e46b42; }
.difference-head .supplement { color: #2b77be; }
.difference-tip { margin: 10px 0; color: #596677; }
.difference-tip > span { margin-left: 8px; }
</style>
