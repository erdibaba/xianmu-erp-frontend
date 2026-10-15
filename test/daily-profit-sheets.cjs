const fs = require('fs')
const path = require('path')
const assert = require('assert')
const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/reports.vue'), 'utf8')
const parsed = compiler.parseComponent(source)
assert.deepStrictEqual(compiler.compile(parsed.template.content).errors, [])
const component = new Function(parsed.script.content.replace('export default', 'return'))()
const submitted = []
const http = async req => { submitted.push(req); return { data: { code: 0, job: { id: 'j1', status: 'QUEUED' } } } }
http.adornUrl = x => x
http.adornData = x => x
const messages = []
const vm = Object.assign(component.data(), component.methods, {
  canExportReports: true,
  $http: http,
  $message: { warning: value => messages.push(value), success () {}, error: value => { throw new Error(value) } },
  scheduleExportPoll () {}, async loadExportJobs () {}
})
async function main () {
  vm.exportReport()
  assert.strictEqual(vm.sheetDialog, true)
  assert.deepStrictEqual(vm.selectedSheets, ['detail', 'summary'])
  assert.strictEqual(submitted.length, 0)
  vm.selectedSheets = []
  await vm.confirmExport()
  assert.strictEqual(submitted.length, 0)
  assert.strictEqual(messages.length, 1)
  vm.selectedSheets = ['sales']
  await vm.confirmExport()
  assert.deepStrictEqual(submitted[0].data.sheets, ['sales'])
  assert.strictEqual(vm.sheetDialog, false)
  const original = { sheets: ['detail', 'sales'], customerName: 'original', createdDateStart: '2026-10-01' }
  vm.form.customerName = 'changed'
  await vm.submitExportJob(original)
  assert.deepStrictEqual(submitted[1].data, original)
  vm.loading = true
  await vm.submitExportJob()
  assert.strictEqual(submitted.length, 2)
  vm.loading = false
  vm.canExportReports = false
  await vm.submitExportJob(original)
  assert.strictEqual(submitted.length, 2)
  console.log('Daily profit sheet selector, defaults, empty selection, retry params, duplicate and permission guards passed')
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1) })
