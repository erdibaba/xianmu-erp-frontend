<template>
  <div class="deposit-editor">
    <el-alert title="保证金是支付给资方的独立付款。本阶段仅登记，尚未参与赎回、对账抵扣，不减少融资本金。登记后不可修改或删除。" type="info" :closable="false"></el-alert>
    <div class="deposit-toolbar">
      <strong>按合同登记保证金</strong>
      <el-button size="small" type="primary" plain :disabled="disabled || busy || !contracts.length" @click="addPayment()">添加共用水单</el-button>
    </div>
    <el-table :data="contracts" border size="small" empty-text="请先选择融资合同">
      <el-table-column prop="confirmContractNo" label="确认函合同号" width="155" show-overflow-tooltip></el-table-column>
      <el-table-column label="本次登记保证金" width="145" align="right" show-overflow-tooltip><template slot-scope="scope">{{ money(contractTotal(scope.row.confirmId)) }}</template></el-table-column>
      <el-table-column label="分别上传" width="150"><template slot-scope="scope"><el-button type="text" :disabled="disabled || busy" @click="addPayment(scope.row)">为此合同添加水单</el-button></template></el-table-column>
    </el-table>
    <div v-for="(payment, index) in value" :key="payment._key" class="deposit-payment">
      <div class="deposit-toolbar"><strong>保证金付款 {{ index + 1 }}</strong><el-button type="text" :disabled="disabled || busy" @click="removePayment(index)">移除此笔付款</el-button></div>
      <div class="deposit-fields">
        <label>确认付款金额（元）<el-input-number v-model="payment.confirmedAmount" :min="0" :max="999999999999" :precision="2" :controls="false" :disabled="disabled || busy"></el-input-number></label>
        <label>付款日期<el-date-picker v-model="payment.paymentDate" type="date" value-format="yyyy-MM-dd" :disabled="disabled || busy" placeholder="必填"></el-date-picker></label>
        <label>付款主体<el-input v-model="payment.payerName" maxlength="255" :disabled="disabled || busy"></el-input></label>
        <label>收款主体<el-input v-model="payment.payeeName" maxlength="255" :disabled="disabled || busy"></el-input></label>
        <label>银行流水号<el-input v-model="payment.serialNo" maxlength="128" :disabled="disabled || busy"></el-input></label>
      </div>
      <el-upload action="#" multiple :show-file-list="false" :disabled="disabled || busy" :http-request="request => upload(payment, request)" accept=".jpg,.jpeg,.png,.jfif,.bmp,.pdf">
        <el-button size="small" :loading="payment._pending > 0" :disabled="disabled || busy">上传并识别保证金水单（可多附件）</el-button>
      </el-upload>
      <div class="deposit-tip">同一笔付款可上传多个附件，只取首个识别金额，不重复累加。识别后请核对金额、日期；共用水单请手工分摊，不自动平分。</div>
      <div v-for="(file, fileIndex) in payment.files" :key="file.filePath" class="deposit-file">{{ fileIndex + 1 }}. {{ file.fileName }} <el-button type="text" :disabled="disabled || busy" @click="payment.files.splice(fileIndex, 1)">移除</el-button></div>
      <el-table :data="payment.allocationList" border size="small" style="margin-top:10px">
        <el-table-column prop="confirmContractNo" label="分摊合同" min-width="180"></el-table-column>
        <el-table-column label="本张水单分摊金额（元）" width="240"><template slot-scope="scope"><el-input-number v-model="scope.row.amount" :min="0" :max="999999999999" :precision="2" :controls="false" :disabled="disabled || busy" placeholder="不分摊可留空"></el-input-number></template></el-table-column>
      </el-table>
      <div class="deposit-tip">分摊合计 {{ money(allocationTotal(payment)) }} 元，付款确认金额 {{ money(payment.confirmedAmount) }} 元。两者必须一致。</div>
    </div>
  </div>
</template>

<script>
export default {
  props: { value: { type: Array, default: () => [] }, contracts: { type: Array, default: () => [] }, disabled: Boolean },
  data () { return { pending: 0, nextKey: 0 } },
  computed: { busy () { return this.pending > 0 } },
  watch: {
    contracts () {
      this.value.forEach(payment => {
        const previous = payment.allocationList
        payment.allocationList = this.contracts.map(contract => previous.find(row => Number(row.confirmId) === Number(contract.confirmId)) || this.allocation(contract))
      })
    }
  },
  created () { this.alive = true; this.nextKey = Math.max(0, ...this.value.map(payment => Number(payment._key) || 0)) },
  beforeDestroy () { this.alive = false; this.$emit('busy', false) },
  methods: {
    allocation (contract) { return { confirmId: contract.confirmId, confirmContractNo: contract.confirmContractNo, amount: undefined } },
    addPayment (contract) {
      if (this.disabled || this.busy) return
      if (this.value.length >= 100) { this.$message.warning('一次最多登记100笔保证金付款'); return }
      this.$emit('input', this.value.concat([{ _key: ++this.nextKey, _pending: 0, _queue: Promise.resolve(), recognizedAmount: null, confirmedAmount: undefined, paymentDate: '', payerName: '', payeeName: '', serialNo: '', files: [], allocationList: (contract ? [contract] : this.contracts).map(this.allocation) }]))
    },
    removePayment (index) { if (!this.disabled && !this.busy) this.$emit('input', this.value.filter((p, i) => i !== index)) },
    cents (value) {
      const number = Number(value)
      if (value === '' || value === null || value === undefined || !Number.isFinite(number) || number < 0 || !Number.isSafeInteger(Math.round(number * 100)) || Math.abs(number * 100 - Math.round(number * 100)) > 0.00001) return null
      return Math.round(number * 100)
    },
    allocationTotal (payment) { return payment.allocationList.reduce((sum, row) => sum + (this.cents(row.amount) || 0), 0) / 100 },
    contractTotal (id) { return this.value.reduce((sum, payment) => sum + payment.allocationList.filter(row => Number(row.confirmId) === Number(id)).reduce((s, row) => s + (this.cents(row.amount) || 0), 0), 0) / 100 },
    validate (allRequired = true) {
      if (this.busy) return '请等待保证金附件上传完成'
      if (!this.value.length) return '请上传保证金水单并按合同登记'
      if (this.value.length > 100) return '一次最多登记100笔保证金付款'
      if (!this.contracts.length) return '请先选择融资合同'
      const paths = new Set(); const serials = new Set()
      for (const payment of this.value) {
        const total = this.cents(payment.confirmedAmount)
        if (!total || !payment.paymentDate || !payment.files.length) return '每笔保证金付款必须填写正数确认金额、付款日期并上传附件'
        if (payment.files.length > 20) return '每笔保证金付款最多20个附件'
        const serial = (payment.serialNo || '').trim()
        if (serial && serials.has(serial)) return '保证金银行流水号重复，不能重复计款'
        if (serial) serials.add(serial)
        for (const file of payment.files) {
          if (!file.filePath || paths.has(file.filePath)) return '保证金附件重复或无效；共用水单请上传一次后分摊'
          paths.add(file.filePath)
        }
        let sum = 0
        for (const row of payment.allocationList) {
          if (row.amount === null || row.amount === undefined || row.amount === '') continue
          const amount = this.cents(row.amount)
          if (amount === null || !this.contracts.some(contract => Number(contract.confirmId) === Number(row.confirmId))) return '请核对合同保证金分摊金额与合同关联'
          sum += amount
        }
        if (sum !== total) return '每张水单的合同分摊合计必须等于该水单确认金额'
      }
      if (allRequired && this.contracts.some(contract => this.contractTotal(contract.confirmId) <= 0)) return '需要保证金时，每个融资合同都必须登记保证金'
      return ''
    },
    payload () {
      return this.value.map(payment => ({ recognizedAmount: payment.recognizedAmount, confirmedAmount: payment.confirmedAmount, paymentDate: payment.paymentDate, payerName: payment.payerName, payeeName: payment.payeeName, serialNo: payment.serialNo, rawText: payment.rawText, files: payment.files.map(file => ({ filePath: file.filePath, fileName: file.fileName })), allocationList: payment.allocationList.filter(row => this.cents(row.amount) > 0).map(row => ({ confirmId: row.confirmId, amount: row.amount })) }))
    },
    upload (payment, request) {
      if (this.disabled || !this.alive || !this.value.includes(payment)) return
      if (payment.files.length + payment._pending >= 20) { this.$message.warning('每笔保证金付款最多20个附件'); return }
      if (request.file.size > 32 * 1024 * 1024) { this.$message.warning('单个保证金附件不能超过32MB'); return }
      this.pending++; payment._pending++; this.$emit('busy', true)
      payment._queue = payment._queue.catch(() => {}).then(() => {
        if (!this.alive || !this.value.includes(payment)) return
        const data = new FormData(); data.append('file', request.file)
        return this.$http({ url: this.$http.adornUrl('/erp/spot-financing/deposit/voucher/recognize'), method: 'post', data, timeout: 300000, headers: { 'Content-Type': 'multipart/form-data' } }).then(({ data }) => {
          if (!this.alive || !this.value.includes(payment)) return
          if (!data || data.code !== 0 || !(data.voucher || {}).filePath) { this.$message.error((data && data.msg) || '保证金水单上传失败'); return }
          const voucher = data.voucher
          const first = payment.files.length === 0
          payment.files.push({ filePath: voucher.filePath, fileName: voucher.fileName || request.file.name })
          if (!first) return
          payment.recognizedAmount = voucher.recognizedAmount == null ? null : Number(voucher.recognizedAmount)
          if (this.cents(payment.confirmedAmount) === null) payment.confirmedAmount = payment.recognizedAmount || undefined
          if (!payment.paymentDate) payment.paymentDate = voucher.paymentDate || ''
          if (!payment.payerName) payment.payerName = voucher.payerName || ''
          if (!payment.payeeName) payment.payeeName = voucher.payeeName || ''
          if (!payment.serialNo) payment.serialNo = voucher.transactionNo || voucher.voucherNo || ''
          payment.rawText = voucher.rawText || ''
          if (payment.allocationList.length === 1 && this.cents(payment.allocationList[0].amount) === null) payment.allocationList[0].amount = payment.confirmedAmount
        })
      }).catch(() => { if (this.alive) this.$message.error('保证金附件上传失败，请重试') }).finally(() => {
        if (!this.alive) return
        this.pending--; payment._pending--; this.$emit('busy', this.busy)
      })
    },
    money (value) { return Number(value || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }
  }
}
</script>

<style scoped>
.deposit-editor { margin:16px 0; }
.deposit-toolbar { display:flex; align-items:center; justify-content:space-between; margin:12px 0; color:#35576f; }
.deposit-payment { margin:14px 0; padding:0 16px 14px; border:1px solid #dce4ed; border-radius:4px; background:#f8fafc; }
.deposit-fields { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:12px 18px; margin-bottom:16px; }
.deposit-fields label { display:flex; flex-direction:column; gap:6px; font-size:12px; color:#566875; line-height:20px; }
.deposit-fields .el-input-number, .deposit-fields .el-date-editor { width:100%; }
.deposit-tip, .deposit-file { color:#667789; font-size:12px; line-height:22px; margin-top:6px; }
@media (max-width:760px) { .deposit-fields { grid-template-columns:1fr; } }
</style>
