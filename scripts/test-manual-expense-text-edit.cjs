const fs = require('fs')
const assert = require('assert')
const compiler = require('vue-template-compiler')
const source = fs.readFileSync('src/views/modules/erp/manual-expense.vue', 'utf8')
const parsed = compiler.parseComponent(source)
assert.deepEqual(compiler.compile(parsed.template.content).errors, [])
const options = new Function(parsed.script.content.replace('export default', 'return'))()
const flush = () => new Promise(resolve => setImmediate(resolve))
function fixture () {
  const ctx = { ...options.data(), notices: [], refreshes: 0, isAuth: () => true, $nextTick: fn => fn(), $refs: { textEditForm: { clearValidate () {}, validate: fn => fn(true) } } }
  ctx.$message = { error: text => ctx.notices.push(text), success: text => ctx.notices.push(text) }
  for (const [name, method] of Object.entries(options.methods)) ctx[name] = method.bind(ctx)
  ctx.getDataList = () => ctx.refreshes++
  return ctx
}
async function methodTests () {
  const ctx = fixture(); const pending = []
  ctx.$http = config => new Promise(resolve => pending.push({ config, resolve }))
  ctx.$http.adornUrl = x => x; ctx.$http.adornData = x => JSON.stringify(x)
  ctx.isAuth = () => false
  ctx.openTextEdit({ id: 1 })
  assert.equal(pending.length, 0)
  ctx.isAuth = p => p === 'erp:manual-expense:edit'
  const first = ctx.openTextEdit({ id: 1, expenseNo: 'ME-1' })
  assert.equal(pending[0].config.url, '/erp/manual-expense/edit-text/1')
  const second = ctx.openTextEdit({ id: 2, expenseNo: 'ME-2' })
  pending[1].resolve({ data: { code: 0, expense: { id: 2, expenseName: '第二笔', remark: '备注2', amount: 99999 } } }); await second
  pending[0].resolve({ data: { code: 0, expense: { id: 1, expenseName: '第一笔', remark: '旧备注' } } }); await first
  assert.equal(ctx.textEditForm.id, 2)
  assert.equal(ctx.textEditForm.expenseName, '第二笔')
  assert(!('amount' in ctx.textEditForm))
  ctx.textEditForm.expenseName = ' 修改名称 '; ctx.textEditForm.remark = ' '
  ctx.submitTextEdit(); ctx.submitTextEdit()
  assert.equal(pending.length, 3)
  assert.equal(pending[2].config.url, '/erp/manual-expense/edit-text')
  assert.deepEqual(JSON.parse(pending[2].config.data), { id: 2, expenseName: '修改名称', remark: '' })
  pending[2].resolve({ data: { code: 0 } }); await flush()
  assert.equal(ctx.refreshes, 1); assert(!ctx.textEditVisible); assert(!ctx.textEditSaving)

  const late = ctx.openTextEdit({ id: 3, expenseNo: 'ME-3' })
  ctx.textEditVisible = false; ctx.closeTextEdit()
  pending[3].resolve({ data: { code: 0, expense: { id: 3, expenseName: '已关闭' } } }); await late
  assert.equal(ctx.textEditForm.id, 0)
  ctx.textEditVisible = true; ctx.textEditForm = { id: 4, expenseName: '未加载', remark: '' }; ctx.textEditLoading = true
  ctx.submitTextEdit(); assert.equal(pending.length, 4)
  ctx.textEditLoading = false; ctx.isAuth = () => false
  ctx.submitTextEdit(); assert.equal(pending.length, 4)
}
async function renderedTests () {
  global.document = require('jsdom').jsdom('<html><body></body></html>')
  global.window = document.defaultView; window.SVGElement = function () {}
  global.HTMLElement = window.HTMLElement; global.Element = window.Element
  const computedStyle = window.getComputedStyle.bind(window)
  window.getComputedStyle = global.getComputedStyle = element => {
    const style = computedStyle(element)
    for (const p of ['transitionDelay', 'transitionDuration', 'animationDelay', 'animationDuration']) if (!style[p]) style[p] = '0s'
    return style
  }
  const Vue = require('vue/dist/vue.common.js'); require.cache[require.resolve('vue')].exports = Vue
  Vue.config.productionTip = false; Vue.config.devtools = false; Vue.config.warnHandler = () => {}
  Vue.use(require('element-ui'))
  const errors = []; Vue.config.errorHandler = error => errors.push(error.message)
  for (const allowed of [false, true]) {
    const opt = new Function(parsed.script.content.replace('export default', 'return'))()
    opt.template = parsed.template.content; opt.activated = undefined; opt.methods.isAuth = p => allowed && p === 'erp:manual-expense:edit'
    const requests = []
    const http = config => {
      requests.push(config)
      if (config.method === 'get' && config.url.endsWith('/edit-text/7')) return Promise.resolve({ data: { code: 0, expense: { id: 7, expenseName: '仓储杂费', remark: '原备注' } } })
      return Promise.resolve({ data: { code: 0, page: { list: [], totalCount: 0 } } })
    }
    http.adornUrl = x => x; http.adornData = x => JSON.stringify(x); http.adornParams = x => x
    Vue.prototype.$http = http
    const mount = document.createElement('div'); document.body.appendChild(mount)
    const root = new Vue(opt).$mount(mount)
    try {
      root.dataList = [{ id: 7, expenseNo: 'ME-7', expenseName: '仓储杂费', amount: 1000, fileList: [] }]
      await Vue.nextTick()
      assert.equal(Array.from(root.$el.querySelectorAll('button')).some(b => b.textContent.trim() === '修改'), allowed)
      if (!allowed) continue
      await root.openTextEdit(root.dataList[0]); await Vue.nextTick()
      const form = root.$refs.textEditForm
      assert(form.$el.querySelector('input:not([disabled])'))
      assert(form.$el.querySelector('textarea:not([disabled])'))
      assert.equal(form.$el.querySelectorAll('input').length, 1)
      assert.equal(form.$el.querySelectorAll('textarea').length, 1)
      root.textEditForm.expenseName = ''
      root.submitTextEdit(); await flush()
      assert.equal(requests.filter(r => r.method === 'post').length, 0)
      root.textEditForm.expenseName = '修正费用'; root.textEditForm.remark = ''
      root.submitTextEdit(); root.submitTextEdit(); await flush(); await Vue.nextTick()
      const posts = requests.filter(r => r.method === 'post')
      assert.equal(posts.length, 1)
      assert.deepEqual(JSON.parse(posts[0].data), { id: 7, expenseName: '修正费用', remark: '' })
      assert.equal(requests.some(r => /\/info\//.test(r.url)), false)
      assert.equal(requests.some(r => /\/upload/.test(r.url)), false)
    } finally { root.$destroy(); root.$el.remove() }
  }
  assert.deepEqual(errors, [])
}
methodTests().then(renderedTests).then(() => {
  console.log('PASS: independent edit permission, actual Vue/Element button visibility and text-only form, validation, whitelist payload, repeat-submit guard, stale/closed requests and unchanged attachment flow')
  process.exit(0)
}).catch(error => { console.error(error); process.exit(1) })
