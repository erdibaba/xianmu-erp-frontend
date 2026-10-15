const fs = require('fs')
const assert = require('assert')
const compiler = require('vue-template-compiler')
function load (name) {
  const source = fs.readFileSync(`src/views/modules/erp/${name}.vue`, 'utf8')
  const parsed = compiler.parseComponent(source)
  assert.deepStrictEqual(compiler.compile(parsed.template.content).errors, [])
  const imports = Array.from(parsed.script.content.matchAll(/^\s*import\s+(\w+)/gm), match => match[1])
  return { source, component: new Function(...imports, parsed.script.content.replace(/^\s*import .*$/gm, '').replace('export default', 'return'))(...imports.map(() => ({}))) }
}
const phone = load('inventory-cost-mobile')
const inventory = load('inventory')
const sales = load('sales-order')
assert.ok(inventory.source.includes('v-if="!dataScopeReadonly" label="预售单库存" name="presale" lazy'))
assert.ok(sales.source.includes("isAuth('erp:tradeorder:info')"))
assert.ok(sales.source.includes('@click="viewHandle(scope.row.id)">详情'))
let detailArgs
sales.component.methods.viewHandle.call({ $nextTick: fn => fn(), $refs: { dialog: { init: (...args) => { detailArgs = args } } } }, 7)
assert.deepStrictEqual(detailArgs, [7, true])
let pending = []
const http = config => new Promise(resolve => pending.push({ config, resolve }))
http.adornUrl = url => url
http.adornParams = params => params
const vm = Object.assign(phone.component.data(), phone.component.methods, { $http: http, $message: { error () {} }, $set: (o, k, v) => { o[k] = v } })
const base = { inventoryType: 'spot', productId: 1, contractNo: 'C1', confirmId: 1, ownershipName: 'O', factoryNo: 'F' }
;(async () => {
  const first = vm.getDataList()
  assert.strictEqual(pending.length, 1)
  assert.strictEqual(pending[0].config.params.deferPrices, 1)
  pending[0].resolve({ data: { code: 0, list: [base] } })
  await first
  assert.strictEqual(vm.dataListLoading, false)
  assert.strictEqual(vm.pricesLoading, true)
  assert.strictEqual(vm.costPriceText(vm.dataList[0]), '计算中')
  assert.strictEqual(pending.length, 2)
  const oldPrice = pending[1]
  const second = vm.getDataList()
  pending[2].resolve({ data: { code: 0, list: [Object.assign({}, base, { productId: 2 })] } })
  await second
  oldPrice.resolve({ data: { code: 0, list: [Object.assign({}, base, { costPriceKg: 999 })] } })
  await new Promise(resolve => setImmediate(resolve))
  assert.strictEqual(vm.dataList[0].costPriceKg, null)
  pending[3].resolve({ data: { code: 0, list: [Object.assign({}, base, { productId: 2, costPriceKg: 0, suggestedSalePriceKg: 100 })] } })
  await new Promise(resolve => setImmediate(resolve))
  assert.strictEqual(vm.costPriceText(vm.dataList[0]), '0.00 元/KG')
  assert.strictEqual(vm.suggestedPriceText(vm.dataList[0]), '100.0000 元/KG')
  assert.strictEqual(vm.costPriceText({ costPriceKg: null }), '待核算')
  let optionCalls = 0
  vm.loadOptions = () => { optionCalls++ }
  vm.remoteOptions('product', '2')
  vm.remoteOptions('product', '24')
  vm.remoteOptions('product', '245')
  await new Promise(resolve => setTimeout(resolve, 300))
  assert.strictEqual(optionCalls, 1)
  assert.ok(!phone.component.activated.toString().includes('primeOptions'))
  console.log('Mobile inventory: deferred pricing, stale response isolation, zero/missing display, debounce, lazy permissions and read-only sales detail passed')
  process.exit(0)
})().catch(error => { console.error(error); process.exit(1) })
