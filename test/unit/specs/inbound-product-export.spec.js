const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/inbound-manage.vue'), 'utf8')
const component = compiler.parseComponent(source)
// eslint-disable-next-line no-new-func
const page = new Function('InboundOrderDialog', 'InboundUploadDialog', component.script.content.replace(/^import .*$/gm, '').replace('export default', 'return'))({}, {})

function context (response) {
  const vm = {
    exportLoading: false,
    queryForm: { keyword: 'B226783/3' },
    pageIndex: 3,
    pageSize: 10,
    isAuth: jest.fn(() => true),
    $message: { error: jest.fn() },
    $http: jest.fn(() => Promise.resolve(response))
  }
  vm.$http.adornUrl = value => value
  vm.$http.adornParams = value => value
  return vm
}

describe('inbound product detail export', () => {
  it('exports all matches using the current keyword, without sending pagination', async () => {
    jest.useFakeTimers()
    URL.createObjectURL = jest.fn(() => 'blob:inbound')
    URL.revokeObjectURL = jest.fn()
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const vm = context({ data: new Blob(['xlsx']), headers: { 'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } })
    await page.methods.exportProducts.call(vm)
    const request = vm.$http.mock.calls[0][0]
    expect(request.url).toBe('/erp/inbound/export/products')
    expect(request.params).toEqual({ keyword: 'B226783/3' })
    expect(request.responseType).toBe('blob')
    expect(click).toHaveBeenCalledTimes(1)
    expect(vm.exportLoading).toBe(false)
    jest.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:inbound')
    click.mockRestore()
    jest.useRealTimers()
  })

  it('blocks repeated clicks while generating', () => {
    const vm = context()
    vm.exportLoading = true
    page.methods.exportProducts.call(vm)
    expect(vm.$http).not.toHaveBeenCalled()
  })

  it('does not request an export without the independent permission', () => {
    const vm = context()
    vm.isAuth.mockReturnValue(false)
    page.methods.exportProducts.call(vm)
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.exportLoading).toBe(false)
  })

  it('displays permission or backend errors instead of downloading JSON as Excel', async () => {
    const vm = context({ data: new Blob([JSON.stringify({ msg: '没有导出权限' })], { type: 'application/json' }), headers: {} })
    await page.methods.exportProducts.call(vm)
    expect(vm.$message.error).toHaveBeenCalledWith('没有导出权限')
    expect(vm.exportLoading).toBe(false)
  })

  it('restores the button after a network failure', async () => {
    const vm = context()
    vm.$http.mockImplementation(() => Promise.reject(new Error('network failed')))
    await page.methods.exportProducts.call(vm)
    expect(vm.$message.error).toHaveBeenCalledWith('network failed')
    expect(vm.exportLoading).toBe(false)
  })

  it('puts a permission-controlled button on the inbound page with valid markup', () => {
    expect(component.template.content).toContain("isAuth('erp:tradeorder:export')")
    expect(component.template.content).toContain('@click="exportProducts"')
    expect(component.template.content).toContain(':loading="exportLoading"')
    expect(compiler.compile(component.template.content).errors).toEqual([])
    expect(page.data().exportLoading).toBe(false)
  })
})
