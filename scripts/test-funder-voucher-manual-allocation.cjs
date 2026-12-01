const assert = require('assert')
const fs = require('fs')
const compiler = require('vue-template-compiler')

const component = compiler.parseComponent(fs.readFileSync('src/views/modules/erp/fee-reconciliation.vue', 'utf8'))
const template = compiler.compile(component.template.content)
assert.deepStrictEqual(template.errors, [])
assert(template.render.includes('statementContracts'))

const names = [...component.script.content.matchAll(/^import (\w+) from /gm)].map(match => match[1])
for (const match of component.script.content.matchAll(/^import \{([^}]+)\} from /gm)) {
  names.push(...match[1].split(',').map(name => name.trim().split(/\s+as\s+/).pop()))
}
const script = component.script.content.replace(/^import .*$/gm, '').replace('export default {', 'return { normalizeForTest: reconciliationForm,')
const page = new Function(...names, script)(...names.map(() => () => {}))
const rows = page.normalizeForTest({ statementContracts: [{ paymentAmount: null, principalAmount: null }, { paymentAmount: 0, principalAmount: 0 }] }).statementContracts
assert.deepStrictEqual(rows.map(row => [row.paymentAmount, row.principalAmount]), [[undefined, undefined], [0, 0]])
let selected = []
const row = () => ({ paymentAmount: 0, principalAmount: 0, feeAmount: 0, remainingPaymentAmount: 9000, remainingSettlementPrincipal: 8000, remainingPrincipal: 9500 })
const vm = {
  paymentVoucherForm: { confirmedAmount: 8900 },
  paymentAllocationRows: [row(), row()],
  $nextTick: fn => fn(),
  $refs: {
    paymentAllocationTable: {
      clearSelection: () => { selected = [] },
      toggleRowSelection: row => selected.push(row)
    }
  }
}
page.methods.suggestPaymentAllocations.call(vm)
assert.deepStrictEqual(vm.paymentAllocationRows.map(row => row.paymentAmount), [0, 0])
assert.strictEqual(selected.length, 0)
vm.paymentAllocationRows[1].paymentAmount = 123
page.methods.suggestPaymentAllocations.call(vm)
assert.strictEqual(vm.paymentAllocationRows[1].paymentAmount, 123)

vm.paymentAllocationRows = [row()]
page.methods.suggestPaymentAllocations.call(vm)
assert.deepStrictEqual([selected[0].paymentAmount, selected[0].principalAmount, selected[0].feeAmount], [8900, 8000, 900])

vm.form = { statementAmount: 232515.81, statementContracts: [
  { paymentAmount: 90008.42, principalAmount: 87900.75 },
  { paymentAmount: 142507.39, principalAmount: 140767.68 }
] }
assert.strictEqual(page.computed.statementContractsError.call(vm), '')
vm.form.statementContracts[1].principalAmount = null
assert(page.computed.statementContractsError.call(vm))
vm.form.statementContracts[1].principalAmount = 140767.68
vm.form.statementContracts[1].paymentAmount = 142507.38
assert(page.computed.statementContractsError.call(vm))
console.log('PASS: multi-contract vouchers remain unassigned; single-contract defaults and cents validation are preserved')
