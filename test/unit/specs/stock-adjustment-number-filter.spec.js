const loadedPage = require('@/views/modules/erp/stock-adjustment.vue')
const panel = (loadedPage.default || loadedPage).components.AdjustmentRecordPanel

function makeVm () {
  const http = jest.fn(() => Promise.resolve({ data: { code: 0, page: { list: [], totalCount: 0, currPage: 1, pageSize: 20 } } }))
  http.adornUrl = value => value
  http.adornParams = value => value
  const vm = Object.assign(panel.data(), { $http: http, $message: { error: jest.fn() } })
  Object.keys(panel.methods).forEach(key => { vm[key] = panel.methods[key].bind(vm) })
  return vm
}

describe('inventory adjustment record number filter', () => {
  it('provides a clearable input with enter-to-search', () => {
    const input = panel.template.match(/<el-input\b[^>]*v-model="query.adjustmentNo"[^>]*>/)[0]
    expect(input).toContain('placeholder="调整单号（模糊查询）"')
    expect(input).toContain('clearable')
    expect(input).toContain('@keyup.enter.native="searchHandle()"')
    expect(panel.data().query.adjustmentNo).toBe('')
  })

  it('trims partial numbers and combines the existing filters', async () => {
    const vm = makeVm()
    Object.assign(vm.query, { adjustmentNo: '  WHT20260831  ', keyword: '24522', warehouseName: '领升', factoryNo: 'ME52', dateRange: ['2026-08-01', '2026-08-31'] })
    vm.pageIndex = 4
    await vm.searchHandle()
    expect(vm.$http.mock.calls[0][0].params).toMatchObject({ adjustmentNo: 'WHT20260831', keyword: '24522', warehouseName: '领升', factoryNo: 'ME52', dateStart: '2026-08-01', dateEnd: '2026-08-31', page: 1 })
  })

  it('retains the number while changing page and page size', async () => {
    const vm = makeVm()
    vm.query.adjustmentNo = 'WHT2026'
    await vm.pageChange(2)
    expect(vm.$http.mock.calls[0][0].params).toMatchObject({ adjustmentNo: 'WHT2026', page: 2, limit: 20 })
    await vm.pageSizeChange(50)
    expect(vm.$http.mock.calls[1][0].params).toMatchObject({ adjustmentNo: 'WHT2026', page: 1, limit: 50 })
  })

  it('clears the number and other filters on reset', async () => {
    const vm = makeVm()
    vm.query.adjustmentNo = 'WHT20260831195259997'
    vm.query.keyword = '24522'
    vm.pageIndex = 3
    vm.resetQuery()
    await Promise.resolve()
    expect(vm.query.adjustmentNo).toBe('')
    expect(vm.$http.mock.calls[0][0].params).toMatchObject({ adjustmentNo: '', keyword: '', page: 1 })
  })

  it('exports using the same adjustment number without pagination', async () => {
    const vm = makeVm()
    vm.query.adjustmentNo = ' WHT20260831 '
    vm.$http.mockImplementation(() => Promise.resolve({ data: { type: 'application/json', text: () => Promise.resolve('{"msg":"测试响应"}') } }))
    await vm.exportRecords()
    const request = vm.$http.mock.calls[0][0]
    expect(request.url).toBe('/erp/inventory-adjustment/records/export')
    expect(request.params.adjustmentNo).toBe('WHT20260831')
    expect(request.params.page).toBeUndefined()
    expect(vm.exporting).toBe(false)
  })
})
