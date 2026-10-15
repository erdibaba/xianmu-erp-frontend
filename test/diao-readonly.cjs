const fs = require('fs')
const path = require('path')
const assert = require('assert')
const compiler = require('vue-template-compiler')

function load (name) {
  const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/' + name + '.vue'), 'utf8')
  const parsed = compiler.parseComponent(source)
  const compiled = compiler.compile(parsed.template.content)
  assert.deepStrictEqual(compiled.errors, [], name + ' template')
  const bindings = Array.from(parsed.script.content.matchAll(/^import\s+(\w+)/gm), match => match[1])
  const script = parsed.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
  return { source, component: new Function(...bindings, script)(...bindings.map(() => ({}))) }
}
const fee = load('fee-reconciliation')
for (const workflowStatus of [0, 1, 2, 3]) {
  assert.strictEqual(fee.component.computed.reconciliationEditable.call({ dataScopeReadonly: true, form: { workflowStatus } }), false)
  assert.strictEqual(fee.component.methods.actionText.call({ dataScopeReadonly: true }, { workflowStatus }), '查看')
}
assert.strictEqual(fee.component.computed.reconciliationEditable.call({ dataScopeReadonly: false, form: { workflowStatus: 0 } }), true)
let writes = 0
fee.component.methods.recalculate.call({ reconciliationEditable: false, $http () { writes++ } })
assert.strictEqual(writes, 0)
assert.ok(fee.source.includes('!dataScopeReadonly && Number(form.workflowStatus) === 2'))
assert.ok(fee.source.includes('!dataScopeReadonly && Number(form.workflowStatus) === 1'))
const adjustment = load('stock-adjustment')
assert.strictEqual(adjustment.component.data.call({ isAuth: key => key === 'erp:data-scope:diao-readonly' }).activeTab, 'RECORDS')
assert.strictEqual(adjustment.component.data.call({ isAuth: () => false }).activeTab, 'WAREHOUSE_TRANSFER')
assert.ok(adjustment.source.includes('v-if="!dataScopeReadonly" label="转仓库"'))
assert.ok(adjustment.source.includes('dataScopeReadonly || isAuth'))
const cost = load('inventory-cost')
assert.ok(cost.source.includes('v-if="!dataScopeReadonly"\n          class="suggestion-upload"'))
assert.ok(cost.source.includes('v-if="!dataScopeReadonly" type="warning"'))
const returns = load('sale-return')
let readonly
const http = async () => ({ data: { code: 0, saleReturn: {} } })
http.adornUrl = x => x
const vm = { dataScopeReadonly: true, $http: http, loadBatches () {}, searchOwnership () {}, $message: { error () {} } }
returns.component.methods.openDetail.call(vm, 1, false)
readonly = vm.readonly
assert.strictEqual(readonly, true)
load('funder-loan')
load('inventory-cost-mobile')
load('inventory')
load('spot-financing')
load('sales-order')
const reports = load('reports')
assert.strictEqual(reports.component.computed.canExportReports.call({ isAuth: key => ['erp:reports:list', 'erp:reports:export'].includes(key) }), true)
assert.strictEqual(reports.component.computed.canExportReports.call({ isAuth: key => key === 'erp:reports:list' }), false)
assert.ok(reports.source.includes("isAuth('erp:data-scope:diao-readonly')"))
assert.ok(!reports.source.includes('<pending-sales-report'))
assert.ok(fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8').includes("isAuth('erp:data-scope:diao-readonly')"))
console.log('Diao readonly frontend regression passed; 10 menu templates compiled')
setImmediate(() => process.exit(0))
