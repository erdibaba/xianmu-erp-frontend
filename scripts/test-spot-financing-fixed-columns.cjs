const assert = require('assert')
const fs = require('fs')
const path = require('path')

global.document = require('jsdom').jsdom('<html><body></body></html>')
global.window = document.defaultView
window.SVGElement = function () {}
global.HTMLElement = window.HTMLElement
global.Element = window.Element
require('vue')
const Vue = require('vue/dist/vue.common.js')
require.cache[require.resolve('vue')].exports = Vue
Vue.config.productionTip = false
Vue.config.devtools = false
Vue.use(require('element-ui'))

async function main () {
  const errors = []
  Vue.config.errorHandler = error => errors.push(error.message)
  const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/spot-financing.vue'), 'utf8')
  const options = new Function(source.match(/<script>([\s\S]*?)<\/script>/)[1].replace('export default', 'return'))()
  const start = source.indexOf('<el-table ref="candidateTable"')
  assert(start >= 0)
  options.template = source.slice(start, source.indexOf('</el-table>', start) + '</el-table>'.length)
  options.activated = undefined
  const mount = document.createElement('div')
  document.body.appendChild(mount)
  const root = new Vue(options).$mount(mount)
  try {
    const item = {
      sourceKey: 'TEST-LOT', confirmId: 1, confirmContractNo: 'TEST-CONTRACT', productId: 2,
      productCode: 'TEST-PRODUCT', marketCirculationName: 'TEST-NAME', factoryNo: 'F', temperatureZone: 'FROZEN',
      availableBoxes: 10, availableWeightKg: 100, financingBoxes: 2, financingWeightKg: 20,
      purchaseUnitPrice: 60, refinancingPurchasePrice: 61
    }
    root.candidateList = [item]
    await Vue.nextTick()
    const table = root.$refs.candidateTable
    table.toggleRowSelection(item, true)
    await Vue.nextTick()
    assert.deepStrictEqual(table.store.states.fixedColumns.map(column => column.property || column.type), [
      'selection', 'confirmContractNo', 'productCode', 'marketCirculationName'
    ])
    assert(table.columns.slice(4).every(column => !column.fixed), 'only the left identity columns should be fixed')
    assert.strictEqual(table.height, '330')
    const fixed = table.$el.querySelector('.el-table__fixed')
    assert(fixed, 'Element UI must actually render a fixed column panel')
    for (const value of ['TEST-CONTRACT', 'TEST-PRODUCT', 'TEST-NAME']) assert(fixed.textContent.includes(value))
    const body = table.$el.querySelector('.el-table__body-wrapper')
    body.scrollLeft = 1500
    body.dispatchEvent(new window.Event('scroll'))
    item.refinancingPurchasePrice = 65
    await Vue.nextTick()
    assert(fixed.textContent.includes('TEST-CONTRACT'))
    assert(Array.from(body.querySelectorAll('input')).some(input => input.value === '65.000000'), 'right-hand price stays editable')
    assert.strictEqual(root.selectedRows.length, 1)
    assert.strictEqual(root.selectedRows[0].financingBoxes, 2)
    assert.strictEqual(root.selectedRows[0].financingWeightKg, 20)
    table.toggleRowSelection(item, false)
    await Vue.nextTick()
    assert.strictEqual(root.selectedRows.length, 0)
    assert.deepStrictEqual(errors, [])
  } finally {
    root.$destroy()
    root.$el.remove()
  }
  console.log('PASS: fixed identity columns render; scroll, price editing and selection remain available')
}

main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
