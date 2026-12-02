const assert = require('assert')
const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')

const file = path.resolve(__dirname, '../src/views/modules/erp/fee-reconciliation.vue')
const component = compiler.parseComponent(fs.readFileSync(file, 'utf8'))
const compiled = compiler.compile(component.template.content)
assert.deepStrictEqual(compiled.errors, [])
assert(compiled.render.includes('带入系统试算'))
assert(compiled.render.includes('账单应付合计'))

const script = component.script.content
const imports = [...script.matchAll(/^import (\w+) from /gm)].map(match => match[1])
for (const match of script.matchAll(/^import \{([^}]+)\} from /gm)) {
  imports.push(...match[1].split(',').map(name => name.trim().split(/\s+as\s+/).pop()))
}
const scanFeeError = items => items.some(row => row.missingScanChoice) ? 'missing scan choice' : ''
const page = new Function(...imports, script.replace(/^import .*$/gm, '').replace('export default', 'return'))(
  ...imports.map(name => name === 'scanFeeRowsError' ? scanFeeError : () => {}))

function createVm (form, settings) {
  const warnings = []
  const instance = Object.assign({
    form: Object.assign({ ruleType: 'YUEXIU', includeCodeScanFee: 0 }, form),
    canSaveReconciliation: true,
    reconciliationActionEnabled: true,
    chaoyueReconciliation: false,
    secondaryReconciliation: false,
    reconciliationDirty: false,
    $message: { warning: value => warnings.push(value) },
    warnings
  }, settings)
  for (const name of ['statementTrialVisible', 'canApplyStatementTrial', 'statementContractPaymentTotals', 'statementContractsError']) {
    Object.defineProperty(instance, name, { get: () => page.computed[name].call(instance) })
  }
  return instance
}

function applyTrial (instance) { page.methods.applyStatementTrial.call(instance) }
const bill = (loanId, confirmId, paymentAmount, principalAmount) => ({ loanId, confirmId, paymentAmount, principalAmount })
const item = (loanId, confirmId, expectedPaymentAmount, systemPrincipalAmount) => ({ loanId, confirmId, expectedPaymentAmount, systemPrincipalAmount })

const examples = [
  ['CK-5557-01', 124419.91, 0, [[379, 1, 54173.18, 53955.86], [382, 2, 55516.59, 55355.14], [385, 3, 14730.14, 14687.30]]],
  ['CK-5540-01', 18361.18, -1, [[381, 1, 8690.19, 8655.33], [382, 2, 8360.21, 8335.90], [388, 3, 1310.77, 1306.96]]],
  ['CK-5548-01', 80578.60, 0, [[381, 1, 21188.29, 21103.29], [382, 2, 41827.99, 41706.34], [388, 3, 17562.32, 17511.25]]],
  ['CK-5555-01', 45290.90, 0, [[382, 2, 19705.24, 19647.93], [384, 1, 25585.66, 25511.25]]]
]
for (const [batch, statementAmount, difference, rows] of examples) {
  const vm = createVm({
    statementAmount,
    statementContracts: rows.map(([loan, contract]) => bill(loan, contract)),
    itemList: rows.map(row => item(...row))
  })
  assert.strictEqual(vm.statementContractPaymentTotals, null, batch)
  assert.strictEqual(vm.canApplyStatementTrial, true, batch)
  applyTrial(vm)
  assert.deepStrictEqual(vm.form.statementContracts, rows.map(row => bill(...row)), batch)
  assert.strictEqual(vm.statementContractPaymentTotals.difference, difference, batch)
  assert.strictEqual(vm.form.statementAmount, statementAmount, batch)
  assert.strictEqual(vm.canApplyStatementTrial, false, batch)
  assert.strictEqual(vm.reconciliationDirty, true, batch)
  assert.strictEqual(Boolean(vm.statementContractsError), difference !== 0, batch)
  if (difference) {
    vm.form.statementContracts[2].paymentAmount = 1310.78
    assert.strictEqual(vm.statementContractPaymentTotals.difference, 0, batch)
    assert.strictEqual(vm.statementContractsError, '', batch)
    assert.strictEqual(vm.form.statementContracts[2].principalAmount, 1306.96)
  }
}

const mixed = createVm({
  statementAmount: 30.09,
  statementContracts: [bill(11, 4, '', 4.20), bill(12, 4, '20.00'), bill(13, 5, 0, 0), bill(14, 9)],
  itemList: [item(11, 4, '10.03', '9.94'), item(11, 4, '-0.01', 0), item(11, 4, '0.07', '0.02'),
    item(12, 4, '21.00', '20.04'), item(13, 5, 30, 15), item(14, 9, null, 4), item(14, 9, 1, null)]
})
applyTrial(mixed)
assert.deepStrictEqual(mixed.form.statementContracts, [bill(11, 4, 10.09, 4.20), bill(12, 4, '20.00', 20.04), bill(13, 5, 0, 0), bill(14, 9)])
assert.strictEqual(mixed.warnings.length, 1)
assert.strictEqual(mixed.statementContractPaymentTotals, null)
assert.strictEqual(mixed.form.statementAmount, 30.09)

for (const [form, settings] of [
  [{}, { canSaveReconciliation: false }],
  [{}, { reconciliationActionEnabled: false }],
  [{ ruleType: 'CHAOYUE' }, {}],
  [{}, { secondaryReconciliation: true }],
  [{ includeCodeScanFee: null }, {}],
  [{ scanFeeByItem: true, itemList: [{ missingScanChoice: true }] }, {}]
]) {
  const vm = createVm(Object.assign({ statementContracts: [bill(1, 2), bill(2, 3)], itemList: [item(1, 2, 100, 80)] }, form), settings)
  assert.strictEqual(vm.canApplyStatementTrial, false)
  applyTrial(vm)
  assert.strictEqual(vm.reconciliationDirty, false)
  assert.strictEqual(vm.form.statementContracts[0].paymentAmount, undefined)
}

fs.writeSync(1, 'PASS: four reconciliation samples, one-cent payable difference, draft guards and manual override protection\n')
process.exit(0)
