const assert = require('assert')
const fs = require('fs')
const path = require('path')
const Big = require('big.js')
const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/confirm-sku-invoice.vue'), 'utf8')
const script = source.match(/<script>([\s\S]*?)<\/script>/)[1]
const component = new Function('Big', 'ConfirmSkuInvoiceDetail',
  script.replace(/^import .*$/gm, '').replace('export default', 'return'))(Big, {})

async function check () {
  const vm = Object.assign(component.data(), component.methods, {
    canRegister: true,
    $delete: (values, key) => { delete values[key] },
    $message: { warning: assert.fail, success: () => {} },
    load: () => {}
  })
  for (const key of ['chosen', 'remaining']) {
    Object.defineProperty(vm, key, { get: () => component.computed[key].call(vm) })
  }
  const chosen = { confirmId: '5', productCode: 'TEST-A', funderId: '1', funderName: 'A' }
  const direct = { confirmId: '7', productCode: 'TEST-B', funderId: '2', funderName: 'B' }
  vm.selected[vm.rowKey(chosen)] = chosen
  vm.openEditor(direct)
  assert.strictEqual(vm.editor.funderName, 'B')
  assert.deepStrictEqual(vm.editor.allocations.map(row => row.productCode), ['TEST-B'])
  vm.editor.invoiceNo = 'test'
  vm.editor.grossAmount = '32.87'
  vm.editor.files = [new Blob(['test-only'])]
  vm.request = async (_path, _params, data) => {
    assert.deepStrictEqual(JSON.parse(data.get('payload')).allocations,
      [{ confirmId: '7', productCode: 'TEST-B', grossAmount: '32.87' }])
  }
  let pending
  vm.run = work => { pending = work() }
  vm.save()
  await pending
  assert.deepStrictEqual(Object.values(vm.selected), [chosen])
  vm.openEditor()
  assert.deepStrictEqual(vm.editor.allocations.map(row => row.productCode), ['TEST-A'])
  vm.editorVisible = false
  vm.openEditor({ ...direct, invoiceId: 123 })
  assert.strictEqual(vm.editorVisible, false)
  vm.canRegister = false
  vm.openEditor(direct)
  assert.strictEqual(vm.editorVisible, false)
  console.log('PASS: single-row entry, amount allocation, unrelated selection, and permissions')
}

check().catch(error => { console.error(error); process.exitCode = 1 })
