const fs = require('fs')
const path = require('path')
const assert = require('assert')
const compiler = require('vue-template-compiler')

function load (name, bindings) {
  const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/' + name + '.vue'), 'utf8')
  const parsed = compiler.parseComponent(source)
  const compiled = compiler.compile(parsed.template.content)
  assert.deepStrictEqual(compiled.errors, [])
  const script = parsed.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
  return { ast: compiled.ast, component: new Function(...bindings, script)(...bindings.map(() => ({}))) }
}
function nodes (root) {
  const seen = new Set()
  const visit = node => {
    if (!node || node.type !== 1 || seen.has(node)) return
    seen.add(node)
    ;(node.children || []).forEach(visit)
    ;(node.ifConditions || []).forEach(condition => visit(condition.block))
    Object.values(node.scopedSlots || {}).forEach(visit)
  }
  visit(root)
  return Array.from(seen)
}
async function main () {
  const page = load('customer-confirm', ['PresaleOrderDialog', 'PresaleUploadDialog'])
  const blocked = ['exportHandle', 'newConfirmHandle', 'uploadConfirmHandle', 'uploadPackingHandle',
    'uploadCustomsHandle', 'uploadQuarantineHandle', 'arrivalNoticeHandle', 'deleteConfirmHandle']
  if (page.component.methods.exportPacking) blocked.push('exportPacking')
  const buttons = nodes(page.ast).filter(node => node.tag === 'el-button')
  for (const action of blocked.concat('editHandle')) {
    const button = buttons.find(node => (node.attrsMap['@click'] || '').startsWith(action + '('))
    assert(button && button.if && button.if.includes('!dataScopeReadonly'), action + ' must be hidden')
    assert.strictEqual(new Function('dataScopeReadonly', 'isAuth', 'return ' + button.if)(true, () => true), false)
  }
  for (const action of blocked) await page.component.methods[action].call({ dataScopeReadonly: true })
  let viewed
  page.component.methods.editHandle.call({ dataScopeReadonly: true, viewHandle: row => { viewed = row } }, { id: 101 })
  assert.strictEqual(viewed.id, 101)
  let args
  page.component.methods.viewHandle.call({ $nextTick: callback => callback(), $refs: { dialog: { init: (...values) => { args = values } } } }, { id: 101, presaleOrderId: 10 })
  assert.deepStrictEqual(args, [10, true, 'confirm', 101])

  const dialog = load('presale-order-dialog', ['packingReviewMismatch', 'packingReviewTotals', 'PresaleUploadDialog'])
  const vm = { dataScopeReadonly: true, onlyEstimate: false, loadBaseOptions: callback => callback(), fetchOrderDetail: (...values) => { args = values } }
  dialog.component.methods.init.call(vm, 10, false, 'estimate', 101)
  assert.strictEqual(vm.requestedReadonly, true)
  assert.strictEqual(vm.readonly, true)
  assert.strictEqual(vm.activeTab, 'confirm')
  assert.deepStrictEqual(args, [10, null, 101])
  vm.requestedReadonly = false
  dialog.component.methods.applyActiveSectionReadonly.call(vm)
  assert.strictEqual(vm.readonly, true)
  vm.dataScopeReadonly = false
  dialog.component.methods.applyActiveSectionReadonly.call(vm)
  assert.strictEqual(vm.readonly, false)
  for (const action of ['submitHandle', 'saveQuarantineDate', 'editQuarantineDate', 'reuploadAttachment'])
    dialog.component.methods[action].call({ dataScopeReadonly: true })
  const estimate = nodes(dialog.ast).find(node => node.tag === 'el-tab-pane' && node.attrsMap.name === 'estimate')
  assert.strictEqual(estimate.if, '!dataScopeReadonly')
  console.log('PASS: scoped confirmation detail, forced read-only mode, hidden writes/exports, no sibling presale tab; both Vue templates compile')
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
