import Board from '@/views/modules/erp/confirm-shipment-board.vue'
import { saveOutboundBill } from '@/utils/outbound-bill-download'
jest.mock('@/utils/outbound-bill-download', () => ({ saveOutboundBill: jest.fn(() => Promise.resolve()) }))

const fixture = () => {
  const page = Object.assign(Board.data(), Board.methods, { $http: jest.fn(), $message: { error: jest.fn() } })
  page.$http.adornUrl = value => value
  page.$http.adornParams = value => value
  return page
}
describe('confirmation board export', () => {
  beforeEach(() => { saveOutboundBill.mockClear() })
  it('sends all current filters without the displayed card limit or collapsed state', async () => {
    const page = fixture()
    page.queryForm = { keyword: 'B231162', productCode: '27901', createdDateRange: ['2026-11-01', '2026-11-16'], nearExpiryDays: 30 }
    page.sections[0].collapsed = true
    page.$http.mockReturnValue(Promise.resolve({ data: new Blob(['PKdata']) }))
    await page.exportBoard()
    const request = page.$http.mock.calls[0][0]
    expect(request.url).toBe('/erp/confirm-shipment-board/export')
    expect(request.responseType).toBe('blob')
    expect(request.params).toEqual({ keyword: 'B231162', productCode: '27901', createdDateStart: '2026-11-01', createdDateEnd: '2026-11-16' })
    expect(saveOutboundBill).toHaveBeenCalledWith(expect.any(Object), '确认函看板.xlsx')
    expect(page.exportLoading).toBe(false)
  })
  it('prevents repeated clicks and captures the filters at the time of clicking', async () => {
    const page = fixture()
    let finish
    page.$http.mockImplementation(() => new Promise(resolve => { finish = resolve }))
    page.queryForm.keyword = 'A'
    const pending = page.exportBoard()
    page.queryForm.keyword = 'B'
    await page.exportBoard()
    expect(page.$http).toHaveBeenCalledTimes(1)
    expect(page.$http.mock.calls[0][0].params.keyword).toBe('A')
    finish({ data: new Blob(['PKdata']) })
    await pending
    expect(page.exportLoading).toBe(false)
  })
  it('surfaces export errors and re-enables the button', async () => {
    const page = fixture()
    page.$http.mockReturnValue(Promise.reject(new Error('导出失败')))
    await page.exportBoard()
    expect(page.$message.error).toHaveBeenCalledWith('导出失败')
    expect(page.exportLoading).toBe(false)
    expect(saveOutboundBill).not.toHaveBeenCalled()
  })
})
