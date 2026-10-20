const fs = require('fs')
const assert = require('assert')
const path = require('path')
const compiler = require('vue-template-compiler')
// Load Vue options and ES module helpers without mounting the application.
/* eslint-disable no-new-func */
const loadApi = file => new Function(fs.readFileSync(path.join(__dirname, '../src/utils/' + file + '.js'), 'utf8').replace(/export /g, '') + '\nreturn { averageBilling, validSettlementBoxes, prepareSettlementBoxes, settlementBoxesError, zeroBoxPayment }')()
const api = loadApi('settlement-boxes')
function loadPage (name) {
  const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/' + name + '.vue'), 'utf8')
  const parsed = compiler.parseComponent(source)
  assert.deepStrictEqual(compiler.compile(parsed.template.content).errors, [])
  const script = parsed.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
  return new Function(...Object.keys(api), 'PartialCalculationDialog', script)(...Object.values(api), {})
}
/* eslint-enable no-new-func */
const row = (actual, settlement) => ({ averageWeightBilling: true, shippedBoxes: actual, redeemBoxes: actual, settlementBoxes: settlement, productCode: '27899' })
async function main () {
  for (const value of [0, '0', 1, '12', '999999999999999']) assert(api.validSettlementBoxes(value))
  for (const value of [null, undefined, '', ' ', -1, 0.5, '1.1', '1e3', '1000000000000000']) assert(!api.validSettlementBoxes(value), String(value))
  assert.strictEqual(api.prepareSettlementBoxes(row(0, null), 'shippedBoxes').settlementBoxes, '')
  assert.strictEqual(api.prepareSettlementBoxes(row(0.125, null), 'shippedBoxes').settlementBoxes, '')
  assert.strictEqual(api.prepareSettlementBoxes(row(1, null), 'shippedBoxes').settlementBoxes, '1')
  assert.strictEqual(api.prepareSettlementBoxes(row(1, 0), 'shippedBoxes').settlementBoxes, 0)
  assert(api.settlementBoxesError([row(0, '')]).includes('27899'))
  assert.strictEqual(api.settlementBoxesError([row(0, '1'), row(1, '0')]), '')
  assert.strictEqual(api.settlementBoxesError([{ redeemBoxes: 0.5 }]), '')
  assert(api.zeroBoxPayment([row(1, '0')], 0, 0))
  assert(!api.zeroBoxPayment([row(1, '')], 0, 0))
  assert(!api.zeroBoxPayment([row(1, '0')], 1, 0))
  assert(!api.zeroBoxPayment([row(1, '0')], 0, 1))
  assert(!api.zeroBoxPayment([Object.assign(row(1, '0'), { confirmedPrincipalAmount: 1 })], 0, 0))
  const fee = loadPage('fee-reconciliation')
  const loan = loadPage('funder-loan')
  const original = [row(0, ''), row(1, '1')]
  assert.strictEqual(fee.computed.displayItemList.call({ averageBoxBilling: true, form: { itemList: original } }), original)
  let error
  fee.methods.saveReconciliation.call({ form: { itemList: [row(0, '')] }, $message: { error: message => { error = message } } })
  assert(error.includes('结算箱数'))
  error = null
  loan.methods.confirmBatchSettlement.call({ batchSettlementForm: { itemList: [row(0.5, '0.5')] }, $message: { error: message => { error = message } } })
  assert(error.includes('正整数'))
  const fractional = row(0.5, '1')
  loan.methods.partialBoxesChanged.call({}, fractional)
  assert.strictEqual(fractional.settlementBoxes, '')
  const physical = row(1, 0)
  assert.strictEqual(physical.redeemBoxes, 1)
  const vm = {
    partialSelectedItems: [row(0, '')],
    partialHistoryOnly: false,
    partialRedemptionForm: { settlementDate: '2026-10-19' },
    $message: { error: message => { error = message } }
  }
  assert.strictEqual(loan.methods.validatePartialRedemption.call(vm, false), false)
  vm.partialSelectedItems[0].redeemWeightKg = 1.21
  vm.partialSelectedItems[0].settlementBoxes = '0'
  assert.strictEqual(loan.methods.validatePartialRedemption.call(vm, false), true)
  vm.partialRedemptionForm = { settlementDate: '2026-10-19', targetWarehouseId: 1, targetOwnershipEntityId: 1, ruleType: 'YUEXIU', expectedPaymentAmount: 0, voucherList: [] }
  assert.strictEqual(loan.methods.validatePartialRedemption.call(vm, true), true)
  vm.partialSelectedItems[0].settlementBoxes = '1'
  vm.partialRedemptionForm.expectedPaymentAmount = 1
  assert.strictEqual(loan.methods.validatePartialRedemption.call(vm, true), false)
  let resolveRequest
  const http = () => new Promise(resolve => { resolveRequest = resolve })
  http.adornUrl = value => value
  http.adornData = value => value
  const asyncVm = {
    calculationSequence: 0,
    reconciliationEditable: true,
    statementAmountAutoSync: false,
    form: { outboundBatchId: 1, settlementDate: '2026-10-19', itemList: [row(1, '1')] },
    $http: http,
    $message: { warning: () => {} }
  }
  fee.methods.recalculate.call(asyncVm)
  asyncVm.form.itemList[0].settlementBoxes = '0.5'
  fee.methods.recalculate.call(asyncVm)
  resolveRequest({ data: { code: 0, settlement: { expectedPaymentAmount: 999 } } })
  await new Promise(resolve => setImmediate(resolve))
  assert.strictEqual(asyncVm.form.itemList[0].settlementBoxes, '0.5')
  assert.strictEqual(asyncVm.dialogLoading, false)
  for (const name of ['fee-reconciliation', 'funder-loan']) {
    const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/' + name + '.vue'), 'utf8')
    assert(source.includes('label="结算箱数"'))
    assert(source.includes('placeholder="必填：0或正整数"'))
  }
  console.log('PASS: settlement integer/zero validation, source-row editing, zero-payment rules, draft inputs, stale responses and both Vue templates')
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
