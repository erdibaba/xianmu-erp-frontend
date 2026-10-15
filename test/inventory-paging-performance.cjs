const fs = require('fs')
const assert = require('assert')
const compiler = require('vue-template-compiler')
const parse = name => compiler.parseComponent(fs.readFileSync(`src/views/modules/erp/${name}.vue`, 'utf8'))
const stock = parse('stock-adjustment')
const record = new Function(stock.script.content.replace('export default', 'const main =') + '\nreturn AdjustmentRecordPanel')()
assert.deepStrictEqual(compiler.compile(record.template).errors, [])
const inventory = parse('inventory')
assert.deepStrictEqual(compiler.compile(inventory.template.content).errors, [])
const component = new Function('axios', 'PresaleInventory', inventory.script.content.replace(/^\s*import .*$/gm, '').replace('export default', 'return'))({}, {})
let calls = []
const http = config => new Promise(resolve => calls.push({ config, resolve }))
http.adornUrl = url => url
http.adornParams = params => params
const vm = Object.assign(record.data(), record.methods, { $http: http, $message: { error () {} } })
;(async () => {
  vm.pageIndex = 3
  let task = vm.getDataList()
  assert.strictEqual(calls[0].config.params.page, 3)
  calls[0].resolve({ data: { code: 0, page: { list: [{ itemId: 41 }], totalCount: 52, currPage: 3, pageSize: 20 } } })
  await task
  assert.strictEqual(vm.rowIndex(0), 41)
  assert.strictEqual(vm.total, 52)
  assert.strictEqual(vm.recordParams().page, undefined)
  task = vm.searchHandle()
  assert.strictEqual(calls[1].config.params.page, 1)
  calls[1].resolve({ data: { code: 0, page: { list: [], totalCount: 0, currPage: 1, pageSize: 20 } } })
  await task
  calls = []
  const page = Object.assign(component.data(), component.methods, { $http: http, $message: { error () {} } })
  task = page.getSpotList()
  assert.strictEqual(calls.length, 1)
  assert.strictEqual(calls[0].config.params.deferPrices, 1)
  const row = { productId: 1, ownershipName: 'OWNER', businessEntityName: '主体', availableWeightKg: 123.45 }
  calls[0].resolve({ data: { code: 0, list: [row], total: 30, page: 1, limit: 20 } })
  await task
  assert.strictEqual(page.spotLoading, false)
  assert.strictEqual(page.inventoryPriceText(page.spotList[0]), '计算中')
  assert.strictEqual(calls[1].config.params.priceProductIds, '1')
  const oldPrice = calls[1]
  task = page.getSpotList()
  calls[2].resolve({ data: { code: 0, list: [Object.assign({}, row, { productId: 2, availableWeightKg: 55 })], total: 30, page: 1, limit: 20 } })
  await task
  oldPrice.resolve({ data: { code: 0, list: [Object.assign({}, row, { suggestedSalePriceText: '999' })] } })
  await new Promise(resolve => setImmediate(resolve))
  assert.strictEqual(page.spotList[0].availableWeightKg, 55)
  assert.strictEqual(page.spotList[0]._priceStatus, 'LOADING')
  calls[3].resolve({ data: { code: 0, list: [Object.assign({}, row, { productId: 2, availableWeightKg: 0, suggestedSalePriceText: '88.5' })] } })
  await new Promise(resolve => setImmediate(resolve))
  assert.strictEqual(page.inventoryPriceText(page.spotList[0]), '88.5')
  assert.strictEqual(page.spotList[0].availableWeightKg, 55)
  console.log('Adjustment DB pagination UI, continuous row numbers, full export filters, non-blocking current-page prices and stale-response protection passed')
  process.exit(0)
})().catch(error => { console.error(error); process.exit(1) })
