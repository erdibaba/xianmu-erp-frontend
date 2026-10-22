const fs = require('fs')
const path = require('path')
const assert = require('assert')
const compiler = require('vue-template-compiler')

global.document = require('jsdom').jsdom('<html><body></body></html>')
global.window = document.defaultView
window.SVGElement = function () {}
global.HTMLElement = window.HTMLElement
global.Element = window.Element
const originalStyle = window.getComputedStyle.bind(window)
window.getComputedStyle = global.getComputedStyle = el => {
  const result = originalStyle(el)
  for (const name of ['transitionDelay', 'transitionDuration', 'animationDelay', 'animationDuration']) {
    if (!result[name]) result[name] = '0s'
  }
  return result
}
const Vue = require('vue/dist/vue.common.js')
require.cache[require.resolve('vue')].exports = Vue
Vue.config.productionTip = false
Vue.config.devtools = false
Vue.use(require('element-ui'))
const errors = []
Vue.config.errorHandler = e => errors.push(e.stack)
Vue.config.warnHandler = () => {}
const source = fs.readFileSync(process.env.REMAINING_DIALOG_SOURCE || path.join(__dirname, '../src/views/modules/erp/sale-order-adjust-dialog.vue'), 'utf8')
const parsed = compiler.parseComponent(source)
assert.deepStrictEqual(compiler.compile(parsed.template.content).errors, [])
const options = new Function('quoteCustomerPrices', parsed.script.content.replace(/^import .*$/gm, '').replace('export default', 'return'))(() => { throw new Error('No price request expected') })
options.template = parsed.template.content

function row (id, boxes, weight, minimumBoxes = 0, minimumWeight = 0) {
  return { saleOrderItemId: id, productCode: String(id), currentBoxes: boxes, currentWeightKg: weight,
    adjustedBoxes: boxes, adjustedWeightKg: weight, minimumBoxes, minimumWeightKg: minimumWeight,
    shippedBoxes: minimumBoxes, shippedWeightKg: minimumWeight, deleteRequested: false }
}
const originals = [row(8, '4.000', '74.280'), row(9, '2.000', '37.140'), row(10, '5.000', '98.040'),
  Object.assign(row(25, '12.000', '191.300', '12.000', '193.200'), { productCode: '27897', hasOutboundPlan: true }),
  row(26, '2.000', '20.000', '3.000', '21.000'), row(27, '0.000', '0.100', '0.000', '0.101'),
  row(28, '10.000', '200.000', '6.000', '120.000')]
const calls = []
let modalConfirmations = 0
Vue.prototype.$http = request => {
  if (request.method === 'get') return Promise.resolve({ data: { code: 0, list: JSON.parse(JSON.stringify(originals)),
    context: { version: 'fixture-v1', saleType: 'SPOT', autoPricing: false, secondaryPartnerId: 1 } } })
  calls.push(JSON.parse(JSON.stringify(request.data)))
  return Promise.resolve({ data: { code: 0 } })
}
Vue.prototype.$http.adornUrl = value => value
Vue.prototype.$http.adornData = value => value
Vue.prototype.$confirm = () => { modalConfirmations++; return Promise.resolve() }
Vue.prototype.$message = { success () {}, error (message) { errors.push(message) }, warning (message) { errors.push(message) } }
const flush = async () => { await Vue.nextTick(); await new Promise(resolve => setTimeout(resolve, 20)); await Vue.nextTick() }

async function run () {
  const min = options.methods.adjustmentInputMin
  for (const [current, floor, expected] of [[191.3, 193.2, 191.3], ['191.300', '193.200', 191.3], [2, 3, 2], [0, 1, 0],
    [0.1, 0.101, 0.1], [10, 6, 6], [200, 120, 120], [0, 0, 0], [null, null, 0], ['bad', 1, 0], [1, 'bad', 0], [-1, 2, 0]]) {
    assert.strictEqual(min(current, floor), expected)
  }
  const mount = document.createElement('div')
  document.body.appendChild(mount)
  const vm = new Vue(options).$mount(mount)
  try {
    for (let repeat = 0; repeat < 3; repeat++) {
      vm.init(1)
      await flush()
      originals.forEach((before, index) => {
        assert.strictEqual(Number(vm.itemList[index].adjustedBoxes), Number(before.currentBoxes), 'Opening must not raise boxes')
        assert.strictEqual(Number(vm.itemList[index].adjustedWeightKg), Number(before.currentWeightKg), 'Opening must not raise weight')
      })
      assert.strictEqual(vm.itemList[3].minimumWeightKg, '193.200', 'Keep genuine shipped minimum visible')
      vm.itemList.slice(0, 3).forEach(item => { vm.$set(item, 'deleteRequested', true) })
      await flush()
      vm.save()
      await flush()
      assert.strictEqual(calls.length, repeat + 1)
      const payload = calls[repeat]
      assert.deepStrictEqual(payload.itemList.filter(item => item.deleteRequested).map(item => item.saleOrderItemId), [8, 9, 10])
      assert.strictEqual(Number(payload.itemList[3].adjustedWeightKg), 191.3, 'Unrelated over-shipped row must remain original')
      assert.strictEqual(Number(payload.itemList[4].adjustedBoxes), 2, 'Over-shipped boxes must remain original too')
      assert.strictEqual(Number(payload.itemList[5].adjustedWeightKg), 0.1, 'Preserve milligram-scale historical differences')
      if (vm.version !== undefined) assert.strictEqual(payload.version, 'fixture-v1')
      assert.deepStrictEqual(payload.newItemList || [], [])
    }
    vm.init(1)
    await flush()
    vm.itemList[6].adjustedBoxes = 5
    vm.itemList[6].adjustedWeightKg = 119
    await flush()
    assert.strictEqual(vm.itemList[6].adjustedBoxes, 6, 'Normal planned minimum remains enforced')
    assert.strictEqual(vm.itemList[6].adjustedWeightKg, 120)
    assert.strictEqual(modalConfirmations, 3)
    assert.deepStrictEqual(errors, [])
    console.log('PASS: 12 quantity bounds, real Vue/Element dialog opened 4 times, three deletion payloads preserve all originals, normal minimum unchanged; template compiled')
  } finally { vm.$destroy(); if (vm.$el.parentNode) vm.$el.parentNode.removeChild(vm.$el) }
}
run().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
