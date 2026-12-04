const fs = require('fs')
const path = require('path')
const assert = require('assert')
const compiler = require('vue-template-compiler')
global.Blob = global.Blob || require('buffer').Blob
const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/pending-sales-report.vue'), 'utf8')
const component = new Function(compiler.parseComponent(source).script.content.replace('export default', 'return'))()
function fixture (response) {
  const calls = [], errors = [], downloads = []
  const vm = { ...component.data(), canExport: true, $message: { error: x => errors.push(x) }, $http: async x => { calls.push(x); return response } }
  vm.$http.adornUrl = x => x; vm.$http.adornParams = x => x
  Object.keys(component.methods).forEach(key => { vm[key] = component.methods[key].bind(vm) })
  global.URL = { createObjectURL: () => 'blob:test', revokeObjectURL () {} }
  global.document = { body: { appendChild () {} }, createElement: () => ({ click () { downloads.push(this.download) }, remove () {} }) }
  return { vm, calls, errors, downloads }
}
async function run () {
  assert.deepStrictEqual(compiler.compile(compiler.parseComponent(source).template.content).errors, [])
  const parent = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/reports.vue'), 'utf8')
  assert.deepStrictEqual(compiler.compile(compiler.parseComponent(parent).template.content).errors, [])
  assert.ok(!parent.includes('<pending-sales-report'))
  assert.ok(!parent.includes("import PendingSalesReport"))
  const daily = new Function(compiler.parseComponent(parent).script.content.replace('export default', 'return'))()
  const permission = 'erp:reports:pending-sales:export'
  const generalPermissions = ['erp:reports:list', 'erp:reports:export']
  const allowed = p => generalPermissions.includes(p) || p === permission
  assert.strictEqual(component.computed.canExport.call({ isAuth: p => generalPermissions.includes(p) }), false)
  assert.strictEqual(component.computed.canExport.call({ isAuth: allowed }), true)
  const submitted = [], warnings = []
  const dailyVm = {
    ...daily.data(),
    canExportReports: true,
    canExportPending: daily.computed.canExportPending.call({ isAuth: p => generalPermissions.includes(p) }),
    $http: async request => { submitted.push(request.data); return { data: { code: 0 } } },
    $message: { success () {}, warning: message => warnings.push(message) },
    loadExportJobs: async () => {}
  }
  dailyVm.$http.adornUrl = x => x; dailyVm.$http.adornData = x => x
  const keys = () => daily.computed.availableSheetOptions.call(dailyVm).map(option => option.key)
  const retry = { sheets: ['detail', 'pending'], pendingKeyword: 'XH1' }
  assert.deepStrictEqual(keys(), ['detail', 'summary', 'sales'])
  await daily.methods.submitExportJob.call(dailyVm, retry)
  assert.deepStrictEqual(submitted[0], { sheets: ['detail'] })
  await daily.methods.submitExportJob.call(dailyVm, { sheets: ['pending'] })
  assert.strictEqual(warnings.length, 1)
  assert.strictEqual(submitted.length, 1)
  dailyVm.canExportPending = daily.computed.canExportPending.call({ isAuth: allowed })
  assert.deepStrictEqual(keys(), ['detail', 'summary', 'sales', 'pending'])
  await daily.methods.submitExportJob.call(dailyVm, retry)
  assert.deepStrictEqual(submitted[1], retry)
  const good = fixture({ data: new Blob(['PKmockxlsx']) })
  assert.deepStrictEqual(good.vm.buildParams(), { keyword: '', customerName: '', createdDateStart: '', createdDateEnd: '' })
  assert.strictEqual(component.computed.canExport.call({ isAuth: p => p === 'erp:reports:list' }), false)
  good.vm.form = { keyword: 'XH1', customerName: '客户', created: ['2026-10-01', '2026-10-14'] }
  await good.vm.exportReport()
  assert.strictEqual(good.calls.length, 1)
  assert.strictEqual(good.calls[0].url, '/erp/reports/pending-sales/export')
  assert.strictEqual(good.calls[0].params.createdDateEnd, '2026-10-14')
  assert.strictEqual(good.calls[0].params.outboundDateStart, undefined)
  assert.strictEqual(good.downloads[0], '销售单未出库货物明细.xlsx')
  assert.strictEqual(good.vm.exporting, false)
  good.vm.reset(); assert.deepStrictEqual(good.vm.form.created, [])
  const error = fixture({ data: new Blob([JSON.stringify({ code: 500, msg: '关联明细有误' })], { type: 'application/json' }) })
  await error.vm.exportReport(); assert.deepStrictEqual(error.errors, ['关联明细有误']); assert.strictEqual(error.downloads.length, 0); assert.strictEqual(error.vm.exporting, false)
  const denied = fixture({ data: new Blob(['PKmock']) }); denied.vm.canExport = false; await denied.vm.exportReport(); assert.strictEqual(denied.calls.length, 0)
  const double = fixture({ data: new Blob(['PKmock']) }); const first = double.vm.exportReport(); await double.vm.exportReport(); await first; assert.strictEqual(double.calls.length, 1)
  console.log('PASS: pending sales whole-order export, independent filters, permissions, duplicate guard, blob error handling and two Vue templates')
}
run().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
