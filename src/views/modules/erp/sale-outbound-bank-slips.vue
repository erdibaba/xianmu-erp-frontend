<template>
  <section class="outbound-bank-slips">
    <div class="slip-total">{{ totalLabel }}：<strong>{{ total == null ? '待核对' : '¥' + money(total) }}</strong><span>按每份水单确认金额自动汇总，不可手工修改</span></div>
    <article v-for="(row, index) in rows" :key="row.fileId" class="slip-card">
      <div class="slip-heading">
        <strong>水单 {{ index + 1 }}：{{ row.file ? row.file.fileName : '历史水单' }}</strong>
        <div>
          <el-button v-if="row.file" type="text" size="mini" @click="$emit('preview', row.file)">预览</el-button>
          <el-button v-if="row.file" type="text" size="mini" @click="$emit('download', row.file)">下载</el-button>
          <el-button v-if="(canEdit || removeOnly) && row.file" type="text" size="mini" :disabled="busy" @click="$emit('remove', row.file)">删除</el-button>
        </div>
      </div>
      <div class="slip-fields">
        <el-form-item label="确认金额" :required="canEdit">
          <el-input :value="row.bankAmountModified" :disabled="!canEdit || busy" placeholder="必填，可粘贴155,794.12" @input="updateRow(index, 'bankAmountModified', $event)"></el-input>
        </el-form-item>
        <el-form-item label="水单银行" :required="canEdit">
          <voucher-bank-select v-if="canEdit" ref="banks" :value="row.bankCode" :bank-name="row.bankName" :disabled="busy" @input="changeBank(index, $event)"></voucher-bank-select>
          <el-input v-else :value="row.bankName || ''" disabled></el-input>
        </el-form-item>
        <el-form-item label="流水号" :required="canEdit">
          <el-input :value="row.bankSerialNoModified" :disabled="!canEdit || busy" maxlength="100" placeholder="必填，请核对或填写流水号" @input="updateRow(index, 'bankSerialNoModified', $event)"></el-input>
        </el-form-item>
        <el-form-item label="付款人">
          <el-input :value="row.bankPayerNameModified" :disabled="!canEdit || busy" maxlength="200" @input="updateRow(index, 'bankPayerNameModified', $event)"></el-input>
        </el-form-item>
        <el-form-item label="收款人">
          <el-input :value="row.bankPayeeNameModified" :disabled="!canEdit || busy" maxlength="200" @input="updateRow(index, 'bankPayeeNameModified', $event)"></el-input>
        </el-form-item>
      </div>
      <details class="slip-reference">
        <summary>识别参考（原始内容）</summary>
        <div>金额：{{ row.bankAmountRecognized == null ? '-' : row.bankAmountRecognized }}；流水号：{{ row.bankSerialNoRecognized || '-' }}</div>
        <div>付款人：{{ row.bankPayerNameRecognized || '-' }}；收款人：{{ row.bankPayeeNameRecognized || '-' }}</div>
        <div>识别日期：{{ row.bankPaymentDateRecognized || '-' }}；模板：{{ row.bankVoucherTemplate || '-' }}</div>
        <pre v-if="row.bankReceiptRawText">{{ row.bankReceiptRawText }}</pre>
      </details>
    </article>
  </section>
</template>

<script>
import VoucherBankSelect from '@/components/voucher-bank-select'

function slipAmount (value) {
  const text = String(value == null ? '' : value).replace(/,/g, '').trim()
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN
}

function bankSlipTotal (rows) {
  let cents = 0
  for (const row of rows || []) {
    const value = slipAmount(row.bankAmountModified)
    if (!Number.isFinite(value) || value < 0) return null
    // Round decimal text, not binary floating point (for example, 1.005).
    const parts = String(row.bankAmountModified).replace(/,/g, '').trim().split('.')
    const fraction = (parts[1] || '') + '00'
    cents += Number(parts[0] || 0) * 100 + Number(fraction.slice(0, 2)) + (Number(fraction[2] || 0) >= 5 ? 1 : 0)
    if (!Number.isSafeInteger(cents)) return null
  }
  return cents / 100
}

function normalizeBankSlipVouchers (batch) {
  if (!batch) return []
  // An explicit empty list is authoritative; only null/absent lists use legacy headers.
  const rows = Array.isArray(batch.bankSlipVoucherList) ? batch.bankSlipVoucherList
    : (batch.bankSlipFileId || batch.bankSlipFile ? [Object.assign({}, batch, { fileId: batch.bankSlipFileId || batch.bankSlipFile.id, file: batch.bankSlipFile })] : [])
  return rows.map(row => ({
    fileId: row.fileId || (row.file && row.file.id) || '',
    file: row.file || null,
    bankAmountRecognized: row.bankAmountRecognized == null ? '' : row.bankAmountRecognized,
    bankAmountModified: row.bankAmountModified == null ? '' : row.bankAmountModified,
    bankSerialNoRecognized: row.bankSerialNoRecognized || '',
    bankSerialNoModified: row.bankSerialNoModified || '',
    bankCode: row.bankCode || '',
    bankName: row.bankName || '',
    bankPayerNameRecognized: row.bankPayerNameRecognized || '',
    bankPayerNameModified: row.bankPayerNameModified || '',
    bankPayeeNameRecognized: row.bankPayeeNameRecognized || '',
    bankPayeeNameModified: row.bankPayeeNameModified || '',
    bankPaymentDateRecognized: row.bankPaymentDateRecognized || '',
    bankVoucherTemplate: row.bankVoucherTemplate || '',
    bankReceiptRawText: row.bankReceiptRawText || ''
  }))
}

function bankSlipValidationError (batch) {
  const rows = normalizeBankSlipVouchers(batch)
  if (!rows.length) return '请先上传水单'
  const ids = []
  for (let index = 0; index < rows.length; index++) {
    const row = rows[index]
    const label = `第${index + 1}份水单`
    if (!row.fileId || ids.includes(String(row.fileId))) return `${label}文件无效，请刷新后重试`
    ids.push(String(row.fileId))
    if (!String(row.bankSerialNoModified).trim()) return `请填写${label}流水号，并保存水单确认结果`
    if (!String(row.bankCode).trim()) return `请选择${label}银行，并保存水单确认结果`
    if (!String(row.bankAmountModified).trim() || !Number.isFinite(slipAmount(row.bankAmountModified)) || slipAmount(row.bankAmountModified) < 0) return `请填写${label}的有效确认金额（不小于0）`
  }
  if (bankSlipTotal(rows) == null) return '水单确认金额合计无效，请核对后重试'
  if (!String(batch.bankPaymentDateModified || '').trim()) return '请选择本批次付款日期，并保存水单确认结果'
  return ''
}

export default {
  bankSlipUtils: { normalizeBankSlipVouchers, bankSlipTotal, bankSlipValidationError, slipAmount },
  components: { VoucherBankSelect },
  props: { batch: { type: Object, required: true }, editable: Boolean, busy: Boolean, removeOnly: Boolean, totalLabel: { type: String, default: '本批次水单合计' } },
  computed: {
    rows () { return normalizeBankSlipVouchers(this.batch) },
    total () { return bankSlipTotal(this.rows) },
    canEdit () { return this.editable && ![3, 9].includes(Number(this.batch.status)) }
  },
  methods: {
    money (value) { return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    updateRow (index, field, value) {
      if (!this.canEdit || this.busy) return
      const rows = this.rows.map(row => Object.assign({}, row))
      rows[index][field] = value
      this.$emit('input', rows)
    },
    changeBank (index, code) {
      if (!this.canEdit || this.busy) return
      const select = (this.$refs.banks || [])[index]
      const bank = select && select.options.find(bank => bank.code === code)
      const rows = this.rows.map(row => Object.assign({}, row))
      rows[index].bankCode = code || ''
      rows[index].bankName = bank ? bank.name : ''
      this.$emit('input', rows)
    }
  }
}
</script>

<style scoped>
.slip-total { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px; margin-bottom: 12px; }
.slip-total strong { color: #409eff; font-size: 18px; }
.slip-total span, .slip-reference { color: #7b8794; font-size: 12px; }
.slip-card { border: 1px solid #dce6ef; border-radius: 4px; padding: 12px; margin-bottom: 12px; background: #fff; }
.slip-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.slip-heading strong { overflow-wrap: anywhere; }
.slip-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.slip-reference summary { cursor: pointer; }
.slip-reference pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 180px; overflow: auto; }
@media (max-width: 700px) { .slip-fields { grid-template-columns: minmax(0, 1fr); } }
</style>
