const assert = require('assert')
const fs = require('fs')
const path = require('path')
const axios = require('axios')

function loadModule (source, bindings) {
  const script = source.replace(/^import .*$/gm, '').replace('export default', 'return')
  return new Function(...Object.keys(bindings), script)(...Object.values(bindings))
}

function read (relativePath) {
  return fs.readFileSync(path.join(__dirname, '..', relativePath), 'utf8')
}

const http = loadModule(read('src/utils/httpRequest.js'), {
  Vue: { cookie: { get: name => name === 'token' ? 'test-token' : null } },
  axios,
  router: {},
  merge: require('lodash/merge'),
  configureInventoryQuery: config => config
})
http.adornUrl = url => url
const requests = []
http.defaults.adapter = config => {
  requests.push(config)
  return Promise.resolve({ data: { code: 0, page: { list: [{ outboundBatchId: 12 }], totalCount: 1 } } })
}

const bulkScript = read('src/views/modules/erp/fee-reconciliation-bulk.vue').match(/<script>([\s\S]*?)<\/script>/)[1]
const component = loadModule(bulkScript, {
  VoucherBankSelect: {}
})
const errors = []
const vm = Object.assign(component.data(), {
  $http: http,
  $message: { error: message => errors.push(message) }
}, component.methods)
const root = '/erp/funder-finance/fee-reconciliation'

async function run () {
  vm.funder = vm.wind
  vm.search()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepStrictEqual(errors, [])
  assert.strictEqual(vm.total, 1)
  assert.deepStrictEqual(vm.rows, [{ outboundBatchId: 12 }])
  const [list] = requests
  assert.strictEqual(list.url, root + '/list')
  assert.strictEqual(list.method, 'get')
  assert.strictEqual(list.params.reconciliationFunder, vm.wind)
  assert.strictEqual(list.params.page, 1)

  await vm.request(root + '/bulk/confirm', 'post', null, [12])
  assert.strictEqual(requests[1].headers['Content-Type'], 'application/json; charset=utf-8')
  assert.deepStrictEqual(JSON.parse(requests[1].data), [12])

  const payload = new FormData()
  payload.append('excel', new Blob(['test']), 'sample.xlsx')
  await vm.request(root + '/bulk/preview', 'post', null, payload)
  assert.strictEqual(requests[2].headers['Content-Type'], 'multipart/form-data')
  assert.strictEqual(requests[2].data, payload)

  assert.deepStrictEqual(requests.map(request => request.headers.token), Array(3).fill('test-token'))
  console.log('PASS: funder search, JSON confirmation and multipart preview preserve authentication')
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
