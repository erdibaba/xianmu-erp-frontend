const fs = require('fs')
const path = require('path')
const assert = require('assert')
const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/sale-order-dialog.vue'), 'utf8')
const parsed = compiler.parseComponent(source)
assert.deepStrictEqual(compiler.compile(parsed.template.content).errors, [])
const script = parsed.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
const component = new Function('quoteCustomerPrices', 'SaleOutboundBatchDialog', script)(() => {}, {})
const message = '请填写二批来款水单流水号，并保存水单确认结果'

function fixture (serial) {
  const calls = [], errors = []
  let receiptSaves = 0
  const vm = {
    currentOutboundBatch: { id: 10, bankSerialNoModified: serial },
    dataForm: { id: 20, outboundReceipt: null, outboundBatchList: [] },
    bankSlipSaving: false,
    isInternalSettlementMode: false,
    $message: { error: text => errors.push(text), success () {} },
    $http (request) { calls.push(request); return Promise.resolve({ data: { code: 500, msg: '保存失败' } }) },
    withGlobalLoading: promise => promise,
    saveOutboundReceipt () { receiptSaves++; return Promise.resolve(true) }
  }
  vm.$http.adornUrl = value => value
  vm.$http.adornData = value => value
  vm.parseAmountValue = component.methods.parseAmountValue.bind(vm)
  vm.saveOutboundBatchBankSlip = component.methods.saveOutboundBatchBankSlip.bind(vm)
  vm.confirmOutboundBatch = component.methods.confirmOutboundBatch.bind(vm)
  return { vm, calls, errors, receiptSaves: () => receiptSaves }
}
const flush = () => new Promise(resolve => setImmediate(resolve))
async function run () {
  assert.ok(source.includes('<el-form-item label="流水号" :required="currentOutboundBatchEditable">'))
  assert.ok(source.includes('v-model.trim="currentOutboundBatch.bankSerialNoModified"'))
  for (const serial of [null, undefined, '', ' ', '\t\r\n']) {
    const f = fixture(serial)
    f.vm.saveOutboundBatchBankSlip()
    assert.deepStrictEqual(f.errors, [message]); assert.strictEqual(f.calls.length, 0)
    assert.strictEqual(f.vm.bankSlipSaving, false)
    f.vm.confirmOutboundBatch()
    assert.strictEqual(f.calls.length, 0); assert.strictEqual(f.receiptSaves(), 0)
  }
  for (const serial of ['0000123456', 'ABC-20261015-001']) {
    const f = fixture('  ' + serial + '\t')
    f.vm.saveOutboundBatchBankSlip(); f.vm.saveOutboundBatchBankSlip()
    assert.strictEqual(f.calls.length, 1)
    assert.strictEqual(f.calls[0].data.bankSerialNoModified, serial)
    assert.strictEqual(f.calls[0].url, '/erp/saleorder/outbound/batch/bank-slip/save')
    await flush(); assert.strictEqual(f.vm.bankSlipSaving, false)
    assert.deepStrictEqual(f.errors, ['保存失败'])
  }
  const internal = fixture(null)
  internal.vm.isInternalSettlementMode = true
  internal.vm.confirmOutboundBatch(); await flush()
  assert.strictEqual(internal.calls[0].url, '/erp/saleorder/outbound/batch/confirm')
  assert.ok(!internal.errors.includes(message))
  const recognized = fixture('OCR-001')
  recognized.vm.confirmOutboundBatch(); await flush()
  assert.strictEqual(recognized.calls.length, 1)
  console.log('PASS: required serial label, blank blocking, trim and leading zeros, duplicate save guard, retry unlock, confirmation and internal settlement')
}
run().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
