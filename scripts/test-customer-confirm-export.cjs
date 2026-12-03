const assert = require('assert')
const fs = require('fs')
const path = require('path')
const vm = require('vm')
const { parseComponent, compile } = require('vue-template-compiler')

function readComponent (file) {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/views/modules/erp', file), 'utf8')
  const parsed = parseComponent(source)
  assert.deepStrictEqual(compile(parsed.template.content).errors, [], file)
  const context = { module: {}, PresaleOrderDialog: {}, PresaleUploadDialog: {}, ConfirmArrivalDateDialog: {}, SalesExportTasks: {} }
  const script = parsed.script.content.replace(/^import .*$/gm, '').replace('export default', 'module.exports =')
  vm.runInNewContext(script, context, { filename: file })
  return { options: context.module.exports, template: parsed.template.content }
}

async function run () {
  const page = readComponent('customer-confirm.vue')
  const tasks = readComponent('sales-export-tasks.vue')
  assert.strictEqual((page.template.match(/>导出Excel<\/el-button>/g) || []).length, 1)
  assert(!page.template.includes('导出确认函产品明细'))
  const endpoint = '/erp/presale/confirm-export/jobs'
  assert(page.template.includes(`endpoint="${endpoint}"`))
  assert.strictEqual(tasks.options.props.endpoint.default, '/erp/saleorder/export/jobs')

  let submitted
  page.options.methods.exportHandle.call({
    canExportConfirm: true,
    queryForm: { keyword: 'B235443/1' },
    $refs: { confirmExportTasks: { submit: p => { submitted = p } } }
  })
  assert.strictEqual(submitted.keyword, 'B235443/1')
  const list = 'erp:tradeorder:list'
  const permission = 'erp:presale:confirm:export'
  const canExport = (perms, dataScopeReadonly = false) =>
    page.options.computed.canExportConfirm.call({ dataScopeReadonly, isAuth: key => perms.includes(key) })
  assert.strictEqual(canExport([list]), false)
  assert.strictEqual(canExport([permission]), false)
  assert.strictEqual(canExport([list, permission], true), false)
  assert.strictEqual(canExport([list, permission]), true)

  const requests = []
  const http = async config => {
    requests.push(config)
    return { data: { code: 0, job: { id: '1', status: 'QUEUED' }, jobs: [{ id: '1', status: 'DONE' }] } }
  }
  http.adornUrl = url => url
  http.adornData = value => value
  http.adornParams = () => ({})
  const instance = Object.assign(tasks.options.data(), tasks.options.methods, {
    endpoint, $http: http, $emit: () => {}, poll: () => {}, $message: { success: () => {} }
  })
  await instance.submit(submitted)
  await instance.loadJobs()
  assert.strictEqual(requests[0].url, endpoint)
  assert.strictEqual(requests[0].method, 'post')
  assert.strictEqual(requests[0].data.keyword, 'B235443/1')
  assert.strictEqual(requests[1].method, 'get')
  assert.strictEqual(instance.jobs[0].status, 'DONE')
}

run().then(() => {
  fs.writeSync(1, 'PASS: combined confirm export sends the current filter to the background task drawer\n')
  process.exit(0)
}, error => {
  fs.writeSync(2, `${error.stack || error}\n`)
  process.exit(1)
})
