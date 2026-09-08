const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-return.vue'), 'utf8')
const component = compiler.parseComponent(source)
const page = new Function(component.script.content.replace('export default', 'return'))()
function context () {
  const http = jest.fn(() => Promise.resolve({ data: { code: 0, saleReturn: { itemList: [{ returnBoxes: 0.125, returnWeightKg: 2.5 }] } } }))
  http.adornUrl = v => v
  http.adornData = v => v
  return { revoking: false, $prompt: jest.fn(() => Promise.resolve({ value: '录错了' })), $confirm: jest.fn(() => Promise.resolve()), $http: http, $message: { success: jest.fn(), error: jest.fn() }, search: jest.fn() }
}
describe('revoke and permanently delete a return', () => {
  it('uses separate role permission and only exposes confirmed returns', () => {
    expect(compiler.compile(component.template.content).errors).toEqual([])
    expect(source).toContain("Number(s.row.status) === 1 && isAuth('erp:sale-return:revoke-delete')")
  })
  it('requires two confirmations, sends reason, and refreshes', async () => {
    const vm = context()
    await page.methods.revokeDelete.call(vm, { id: 54, returnNo: 'TH-TEST' })
    expect(vm.$confirm).toHaveBeenCalled()
    expect(vm.$http.mock.calls[1][0].data).toEqual({ reason: '录错了', confirmed: true })
    expect(vm.$confirm.mock.calls[0][0]).toContain('0.125箱 / 2.500000KG')
    expect(vm.search).toHaveBeenCalled()
    expect(vm.revoking).toBe(false)
  })
  it('cancelling second confirmation sends no mutation', async () => {
    const vm = context()
    vm.$confirm = () => Promise.reject('cancel')
    await page.methods.revokeDelete.call(vm, { id: 54 })
    expect(vm.$http.mock.calls.some(call => call[0].method === 'post')).toBe(false)
    expect(vm.$message.error).not.toHaveBeenCalled()
    expect(vm.revoking).toBe(false)
  })
  it('shows dependency rejection without pretending success', async () => {
    const vm = context()
    vm.$http.mockImplementation(() => Promise.resolve({ data: { code: 500, msg: '已关联销售' } }))
    await page.methods.revokeDelete.call(vm, { id: 54 })
    expect(vm.$message.error).toHaveBeenCalledWith('已关联销售')
    expect(vm.search).not.toHaveBeenCalled()
  })
})
