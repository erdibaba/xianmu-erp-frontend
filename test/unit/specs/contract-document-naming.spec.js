import fs from 'fs'
import path from 'path'
import Page from '@/views/modules/erp/contract-documents.vue'
import SalesPage from '@/views/modules/erp/sales-order.vue'
import { saveContractDocumentsZip } from '@/utils/contract-document-download'

jest.mock('@/views/modules/erp/sale-order-dialog', () => ({}))
jest.mock('@/views/modules/erp/sale-futures-allocation-dialog', () => ({}))
jest.mock('@/views/modules/erp/sale-futures-to-spot-dialog', () => ({}))
jest.mock('@/views/modules/erp/sale-order-adjust-dialog', () => ({}))
jest.mock('@/views/modules/erp/sale-price-adjust-dialog', () => ({}))
jest.mock('@/views/modules/erp/sales-export-tasks', () => ({}))
jest.mock('@/views/modules/erp/sale-storage-reminder-tag', () => ({}))

const normal = 'B234652-1-MCRU2049282-关单检疫.zip'
const response = name => ({
  data: new Blob(['PK\u0003\u0004originals']),
  headers: name ? { 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } : {}
})

function httpMock () {
  const fn = jest.fn()
  fn.adornUrl = value => value
  fn.adornParams = value => value
  return fn
}

function context (component) {
  const vm = Object.assign(component.data(), {
    isAuth: jest.fn(() => true),
    $http: httpMock(),
    $message: { error: jest.fn(), warning: jest.fn(), success: jest.fn() },
    $set: (object, key, value) => { object[key] = value },
    $delete: (object, key) => { delete object[key] }
  })
  Object.keys(component.methods).forEach(key => { vm[key] = component.methods[key].bind(vm) })
  return vm
}

describe('contract document download naming', () => {
  let click
  let downloads
  beforeEach(() => {
    downloads = []
    URL.createObjectURL = jest.fn(() => 'blob:documents')
    URL.revokeObjectURL = jest.fn()
    click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { downloads.push(this.download) })
  })
  afterEach(() => click.mockRestore())

  it('keeps server-generated contract and cabinet names and Chinese multi-contract delimiters', async () => {
    const multiple = 'B234652-1-MCRU2049282、B234687-1-SUDU1195328-关单检疫.zip'
    for (const name of [normal, multiple, '完整信息看txt.zip']) await saveContractDocumentsZip(response(name))
    expect(downloads).toEqual([normal, multiple, '完整信息看txt.zip'])
  })

  it('does not silently slice valid names longer than the previous 160-character limit', async () => {
    const name = 'A'.repeat(165) + '.zip'
    await saveContractDocumentsZip(response(name))
    expect(downloads).toEqual([name])
  })

  it('rejects invalid long headers instead of inventing a TXT filename for a ZIP without a manifest', async () => {
    for (const name of ['A'.repeat(181) + '.zip', '合'.repeat(81) + '.zip']) {
      let caught
      try { await saveContractDocumentsZip(response(name)) } catch (error) { caught = error }
      expect(caught).toBeInstanceOf(Error)
      expect(caught.message).toBe('未获取到合同证件文件名，请刷新后重试')
    }
    expect(downloads).toEqual([])
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('uses the server preflight name if a proxy removes the disposition header', async () => {
    const vm = context(Page)
    const info = { downloadable: true, missingTypes: [], archiveFilename: normal }
    vm.$http.mockImplementationOnce(() => Promise.resolve({ data: { code: 0, info } }))
      .mockImplementationOnce(() => Promise.resolve(response()))
    await vm.downloadHandle({ id: 1, contractNo: 'B234652/1' })
    expect(downloads).toEqual([normal])
    expect(vm.$message.error).not.toHaveBeenCalled()
  })

  it('does not manufacture a name from the contract number when both server names are absent', async () => {
    const vm = context(Page)
    const info = { downloadable: true, missingTypes: [] }
    vm.$http.mockImplementationOnce(() => Promise.resolve({ data: { code: 0, info } }))
      .mockImplementationOnce(() => Promise.resolve(response()))
    await vm.downloadHandle({ id: 1, contractNo: 'B234652/1' })
    expect(downloads).toEqual([])
    expect(vm.$message.error).toHaveBeenCalledWith('未获取到合同证件文件名，请刷新后重试')
    expect(vm.downloading).toEqual({})
  })

  it('sales entry honors archive names and never substitutes a sale number or database ID', async () => {
    const vm = context(SalesPage)
    vm.$http.mockImplementation(() => Promise.resolve(response(normal)))
    await vm.downloadSaleOrderDocuments({ id: 77, orderNo: 'XH20261116000001' })
    expect(downloads).toEqual([normal])
    expect(vm.$http.mock.calls[0][0].url).toBe('/erp/saleorder/contract-documents/77/download')
    expect(vm.documentDownloadId).toBe(0)
  })

  it('sales entry keeps the literal short ZIP name and reports missing documents as before', async () => {
    const vm = context(SalesPage)
    const data = response('完整信息看txt.zip')
    data.headers['x-document-missing'] = 'CUSTOMS'
    vm.$http.mockImplementation(() => Promise.resolve(data))
    await vm.downloadSaleOrderDocuments({ id: 77, orderNo: 'XH20261116000001' })
    expect(downloads).toEqual(['完整信息看txt.zip'])
    expect(vm.$message.warning).toHaveBeenCalledWith('已下载已有证件，缺少：报关单')
  })

  it('sales entry fails clearly and releases the busy state when no name was returned', async () => {
    const vm = context(SalesPage)
    vm.$http.mockImplementation(() => Promise.resolve(response()))
    await vm.downloadSaleOrderDocuments({ id: 77, orderNo: 'XH20261116000001' })
    expect(downloads).toEqual([])
    expect(vm.$message.error).toHaveBeenCalledWith('未获取到合同证件文件名，请刷新后重试')
    expect(vm.documentDownloadId).toBe(0)
  })

  it('still blocks duplicate sales downloads and never creates a fake ZIP from JSON errors', async () => {
    const vm = context(SalesPage)
    let finish
    vm.$http.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const first = vm.downloadSaleOrderDocuments({ id: 77 })
    await vm.downloadSaleOrderDocuments({ id: 77 })
    expect(vm.$http).toHaveBeenCalledTimes(1)
    finish({ data: new Blob(['{"msg":"没有权限"}']), headers: {} })
    await first
    expect(downloads).toEqual([])
    expect(vm.$message.error).toHaveBeenCalledWith('没有权限')
    expect(vm.documentDownloadId).toBe(0)
  })

  it('keeps both entry points free of the old generated archive prefixes', () => {
    for (const file of ['contract-documents.vue', 'sales-order.vue']) {
      const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp', file), 'utf8')
      expect(source).not.toMatch(/saveContractDocumentsZip\([^\n]*(合同证件_|销售单证件_)/)
    }
  })
})
