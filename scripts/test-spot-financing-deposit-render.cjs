const fs = require('fs')
const assert = require('assert')
const compiler = require('vue-template-compiler')
global.document = require('jsdom').jsdom('<html><body></body></html>')
global.window = document.defaultView
window.SVGElement = function () {}
global.HTMLElement = window.HTMLElement; global.Element = window.Element
const computedStyle = window.getComputedStyle.bind(window)
window.getComputedStyle = global.getComputedStyle = element => {
  const style = computedStyle(element)
  for (const property of ['transitionDelay', 'transitionDuration', 'animationDelay', 'animationDuration']) if (!style[property]) style[property] = '0s'
  return style
}
const Vue = require('vue/dist/vue.common.js')
require.cache[require.resolve('vue')].exports = Vue
Vue.config.productionTip = false; Vue.config.devtools = false; Vue.config.warnHandler = () => {}
Vue.use(require('element-ui'))
const errors = []
Vue.config.errorHandler = error => errors.push(error.stack)
const load = name => {
  const parsed = compiler.parseComponent(fs.readFileSync(`src/views/modules/erp/${name}.vue`, 'utf8'))
  return { ...new Function(parsed.script.content.replace('export default', 'return'))(), template: parsed.template.content }
}
async function main () {
  const options = load('spot-financing')
  options.components.SpotFinancingDepositEditor = load('spot-financing-deposit-editor')
  options.activated = undefined
  options.methods.isAuth = () => true
  const fixture = { id: 9, financingNo: 'TEST-9', depositRequired: 1, depositMissingCount: 1, depositTotal: 100,
    contractList: [{ confirmId: 1, confirmContractNo: 'B1/1', depositAmount: 100 }, { confirmId: 2, confirmContractNo: 'B2/1', depositAmount: null }], itemList: [], voucherFiles: [] }
  const requests = []
  Vue.prototype.$http = config => { requests.push(config); return Promise.resolve({ data: { code: 0, financing: JSON.parse(JSON.stringify(fixture)), page: { list: [], totalCount: 0 } } }) }
  Vue.prototype.$http.adornUrl = x => x
  Vue.prototype.$http.adornParams = x => x
  const mount = document.createElement('div'); document.body.appendChild(mount)
  const page = new Vue(options).$mount(mount)
  try {
    for (let i = 0; i < 3; i++) {
      page.openDeposit(9); await new Promise(resolve => setTimeout(resolve, 50))
      const editor = page.$refs.supplementDeposit
      assert(editor)
      assert.equal(editor.contracts.length, 1)
      assert.equal(editor.contracts[0].confirmId, 2)
      editor.addPayment(editor.contracts[0]); await Vue.nextTick()
      assert(editor.$el.textContent.includes('B2/1'))
      assert(!editor.$el.textContent.includes('B1/1'))
      const payment = editor.value[0]
      payment.confirmedAmount = 123.45; payment.paymentDate = '2026-10-16'; payment.files.push({ filePath: 'test.pdf', fileName: 'test.pdf' }); payment.allocationList[0].amount = 123.45
      await Vue.nextTick()
      assert.equal(editor.validate(false), '')
      assert(editor.$el.textContent.includes('123.45'))
      page.depositVisible = false; page.closeDeposit(); await Vue.nextTick()
      assert(!page.$refs.supplementDeposit)
    }
    page.createVisible = true; page.financeForm.depositRequired = 1
    page.contractAllocations = [{ confirmId: 1, confirmContractNo: 'B1/1' }, { confirmId: 2, confirmContractNo: 'B2/1' }]
    await Vue.nextTick()
    let editor = page.$refs.newDeposit
    assert(editor)
    editor.addPayment(); await Vue.nextTick()
    assert.equal(editor.value[0].allocationList.length, 2)
    page.financeForm.depositRequired = 0; await Vue.nextTick()
    assert(!page.$refs.newDeposit)
    page.financeForm.depositRequired = 1; await Vue.nextTick()
    editor = page.$refs.newDeposit; editor.addPayment(); await Vue.nextTick()
    assert.notEqual(editor.value[0]._key, editor.value[1]._key)
    assert.deepEqual(errors, [])
    assert(requests.every(config => config.method === 'get'))
    console.log('PASS: actual Vue/Element tables, supplement excludes registered contracts, three reopen cycles, shared allocation, radio remount keys, no render errors or writes')
  } finally { page.$destroy(); page.$el.remove() }
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
