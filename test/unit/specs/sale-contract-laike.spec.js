import Page from '@/views/modules/erp/sale-contract-page.vue'

const laike = { code: 'LAIKE_V1', label: '莱克', entityName: '天津莱克供应链管理有限公司', bankAccountName: '天津莱克供应链管理有限公司', bankName: '测试开户行', bankAccount: 'TEST-LAIKE' }
const original = { code: 'CHENGYUAN_V1', label: '程远', entityName: '程远进出口贸易（天津）有限公司', bankAccount: 'TEST-CHENGYUAN' }
const context = (extra = {}) => Object.assign({ saleOrderId: 20, orderNo: 'XH-TEST', sellingEntityName: '天津鲜牧食品科技有限公司', secondaryPartnerName: '原二批商', buyerName: '原二批商', remark: '原备注', options: [original, laike], templateCode: original.code, contractUrl: 'https://example.invalid/erp/saleorder/contract/test' }, extra)

function fixture (editable = true) {
  const v = Object.assign(Page.data(), { isAuth: () => editable, $http: jest.fn(), $message: { error: jest.fn(), success: jest.fn() } })
  v.$http.adornUrl = value => value
  v.$http.adornData = value => value
  Object.keys(Page.methods).forEach(key => { v[key] = Page.methods[key].bind(v) })
  Object.keys(Page.computed).forEach(key => { Object.defineProperty(v, key, { get: () => Page.computed[key].call(v) }) })
  return v
}

describe('Laike contract catalogue compatibility', () => {
  it('displays a newly returned template without changing the saved choice or financial subject', () => {
    const v = fixture()
    v.acceptContext(context())
    expect(v.options.map(option => option.code)).toContain('LAIKE_V1')
    expect(v.selectedCode).toBe(original.code)
    v.selectedCode = laike.code
    expect(v.selectedOption).toBe(laike)
    expect(v.crossSubject).toBe(true)
    expect(v.context.sellingEntityName).toBe('天津鲜牧食品科技有限公司')
    expect(v.dirty).toBe(true)
    expect(v.$http).not.toHaveBeenCalled()
  })

  it('saves Laike per order and retains it on reopening while allowing a later template change', async () => {
    const v = fixture()
    v.acceptContext(context()); v.selectedCode = laike.code
    const saved = context({ templateCode: laike.code })
    v.$http.mockReturnValue(Promise.resolve({ data: { code: 0, context: saved } }))
    await v.save()
    expect(v.$http.mock.calls[0][0].data).toEqual({ saleOrderId: 20, templateCode: laike.code, expectedTemplateCode: original.code, buyerName: '原二批商', expectedBuyerName: '原二批商', remark: '原备注', expectedRemark: '原备注' })
    expect(v.dirty).toBe(false)
    const reopened = fixture(); reopened.acceptContext(saved)
    expect(reopened.selectedCode).toBe(laike.code)
    expect(reopened.selectedOption.bankAccount).toBe('TEST-LAIKE')
    reopened.selectedCode = original.code
    expect(reopened.dirty).toBe(true)
    expect(reopened.context.templateCode).toBe(laike.code)
  })

  it('keeps PDF and Excel on the saved template and blocks exporting an unsaved selection', () => {
    const v = fixture()
    const open = jest.spyOn(window, 'open').mockImplementation(() => {})
    try {
      v.acceptContext(context()); v.selectedCode = laike.code
      v.previewPdf(); v.downloadPdf(); v.downloadExcel()
      expect(open).not.toHaveBeenCalled()
      v.acceptContext(context({ templateCode: laike.code }))
      v.previewPdf(); v.downloadPdf(); v.downloadExcel()
      expect(open.mock.calls.map(call => call[0])).toEqual([
        'https://example.invalid/erp/saleorder/contract/pdf/preview/test',
        'https://example.invalid/erp/saleorder/contract/pdf/test',
        'https://example.invalid/erp/saleorder/contract/excel/test'
      ])
    } finally { open.mockRestore() }
  })

  it('shows Laike bank maintenance errors without blocking another company template', async () => {
    const v = fixture(); const error = '请在往来单位维护天津莱克供应链管理有限公司的开户行和账号'
    v.acceptContext(context({ options: [original, Object.assign({}, laike, { configurationError: error, bankAccount: undefined })] }))
    v.selectedCode = laike.code
    await v.save()
    expect(v.$message.error).toHaveBeenCalledWith(error)
    expect(v.$http).not.toHaveBeenCalled()
    v.selectedCode = original.code
    expect(v.dirty).toBe(false)
  })

  it('uses the existing read-only permission instead of granting access for the new company', async () => {
    const v = fixture(false)
    v.acceptContext(context({ templateCode: laike.code }))
    expect(v.selectedCode).toBe(laike.code)
    expect(v.canEdit).toBe(false)
    v.selectedCode = original.code
    await v.save()
    expect(v.$http).not.toHaveBeenCalled()
  })
})
