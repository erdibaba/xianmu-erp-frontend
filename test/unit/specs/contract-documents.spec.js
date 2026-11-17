import fs from 'fs'
import path from 'path'
import Page from '@/views/modules/erp/contract-documents.vue'
import { contractDocumentErrorMessage, missingDocumentNames, saveContractDocumentsZip } from '@/utils/contract-document-download'

const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/contract-documents.vue'), 'utf8')
const compiler = require('vue-template-compiler')
const row = { id: 12, contractNo: 'B227758/9' }
const namedArchive = 'B227758-9-MCRU0000001-关单检疫.zip'
const archive = (headers = {}) => ({ data: new Blob(['PK\u0003\u0004originals']), headers })
const info = (changes = {}) => ({ data: { code: 0, info: Object.assign({ downloadable: true, customsCount: 1, quarantineCount: 1, missingTypes: [], archiveFilename: namedArchive }, changes) } })

function asyncMock () {
  const mock = jest.fn()
  mock.mockResolvedValue = value => mock.mockImplementation(() => Promise.resolve(value))
  mock.mockResolvedValueOnce = value => mock.mockImplementationOnce(() => Promise.resolve(value))
  mock.mockRejectedValue = value => mock.mockImplementation(() => Promise.reject(value))
  mock.mockRejectedValueOnce = value => mock.mockImplementationOnce(() => Promise.reject(value))
  return mock
}

function context () {
  const vm = Object.assign(Page.data(), {
    isAuth: jest.fn(() => true),
    $http: asyncMock(),
    $message: { error: jest.fn(), warning: jest.fn(), success: jest.fn() },
    $confirm: asyncMock().mockResolvedValue(),
    $set: (target, key, value) => { target[key] = value },
    $delete: (target, key) => { delete target[key] }
  })
  vm.$http.adornUrl = value => value
  vm.$http.adornParams = value => value
  Object.keys(Page.methods).forEach(name => { vm[name] = Page.methods[name].bind(vm) })
  return vm
}

describe('contract documents readonly page', () => {
  let click
  let downloads
  beforeEach(() => {
    downloads = []
    URL.createObjectURL = jest.fn(() => 'blob:documents')
    URL.revokeObjectURL = jest.fn()
    click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { downloads.push(this.download) })
  })
  afterEach(() => { click.mockRestore() })

  it('only displays the two agreed table columns and query/download controls', () => {
    const template = compiler.parseComponent(source).template.content
    expect(compiler.compile(template).errors).toEqual([])
    expect((template.match(/<el-table-column\b/g) || []).length).toBe(2)
    expect(template).toContain('label="确认函合同号"')
    expect(template).toContain('label="下载"')
    expect(template).not.toMatch(/上传|新增|修改|删除|批量下载/)
    expect(template).toContain("isAuth('erp:contract-documents:download')")
    expect(template).toContain(':disabled="!!downloading[scope.row.id]"')
  })

  it('uses plain CSS so the legacy Vue deep selectors never pass through Dart Sass', () => {
    const styles = compiler.parseComponent(source).styles
    expect(styles.length).toBe(1)
    expect(styles[0].lang).toBeUndefined()
    expect(styles[0].scoped).toBe(true)
  })

  it('compiles desktop and mobile deep selectors with the actual Vue loader scoped CSS plugin', async () => {
    const postcss = require('postcss')
    const scopeId = require('vue-loader/lib/style-compiler/plugins/scope-id')
    const css = compiler.parseComponent(source).styles[0].content
    const result = await postcss([scopeId({ id: 'data-v-documents-test' })]).process(css, { from: undefined })
    expect(result.css).not.toContain('/deep/')
    expect(result.css).toContain('.mod-erp-contract-documents[data-v-documents-test] .el-table .cell')
    expect(result.css).toContain('.mod-erp-contract-documents[data-v-documents-test] .query-form .el-form-item__content')
    expect(result.css).toContain('@media (max-width: 600px)')
    expect(result.css).toContain('.el-input[data-v-documents-test] { width: 100%; }')
  })

  it('queries confirmation contracts with trimmed text and explicit pagination', async () => {
    const vm = context()
    vm.queryForm.contractNo = ' B227758/9 '
    vm.pageIndex = 2
    vm.$http.mockResolvedValue({ data: { code: 0, page: { list: [row], totalCount: 25 } } })
    await vm.getDataList()
    expect(vm.$http).toHaveBeenCalledWith({ url: '/erp/contract-documents/list', method: 'get', params: { contractNo: 'B227758/9', page: 2, limit: 20 } })
    expect(vm.dataList).toEqual([row])
    expect(vm.totalCount).toBe(25)
    expect(vm.dataListLoading).toBe(false)
  })

  it('search and page-size changes reset page but page navigation preserves it', async () => {
    const vm = context()
    vm.getDataList = jest.fn(() => Promise.resolve())
    vm.pageIndex = 5
    await vm.searchHandle()
    expect(vm.pageIndex).toBe(1)
    vm.pageIndex = 5
    await vm.sizeChangeHandle(50)
    expect(vm.pageIndex).toBe(1)
    expect(vm.pageSize).toBe(50)
    await vm.currentChangeHandle(3)
    expect(vm.pageIndex).toBe(3)
  })

  it('discards older query results arriving after a new search', async () => {
    const vm = context()
    let finish
    vm.$http.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const previous = vm.getDataList()
    vm.$http.mockResolvedValueOnce({ data: { code: 0, page: { list: [row], totalCount: 1 } } })
    await vm.getDataList()
    finish({ data: { code: 0, page: { list: [{ id: 99 }], totalCount: 99 } } })
    await previous
    expect(vm.dataList).toEqual([row])
    expect(vm.totalCount).toBe(1)
  })

  it('does not query without the new list permission and clears stale data on business failure', async () => {
    const vm = context()
    vm.isAuth.mockReturnValue(false)
    await vm.getDataList()
    expect(vm.$http).not.toHaveBeenCalled()
    vm.isAuth.mockReturnValue(true)
    vm.dataList = [row]
    vm.$http.mockResolvedValue({ data: { code: 500, msg: '没有权限' } })
    await vm.getDataList()
    expect(vm.dataList).toEqual([])
    expect(vm.$message.error).toHaveBeenCalledWith('没有权限')
    expect(vm.dataListLoading).toBe(false)
  })

  it('checks existing documents then downloads just the selected confirmation as ZIP', async () => {
    const vm = context()
    const name = namedArchive
    vm.$http.mockResolvedValueOnce(info()).mockResolvedValueOnce(archive({ 'content-type': 'application/zip', 'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}` }))
    const snapshot = JSON.stringify(row)
    await vm.downloadHandle(row)
    expect(vm.$http.mock.calls.map(call => call[0])).toEqual([
      { url: '/erp/contract-documents/info/12', method: 'get' },
      { url: '/erp/contract-documents/download/12', method: 'get', responseType: 'blob' }
    ])
    expect(downloads).toEqual([name])
    expect(JSON.stringify(row)).toBe(snapshot)
    expect(vm.$confirm).not.toHaveBeenCalled()
    expect(vm.downloading).toEqual({})
  })

  it('asks before downloading partial documents and reports the missing type', async () => {
    const vm = context()
    vm.$http.mockResolvedValueOnce(info({ missingTypes: ['CUSTOMS'], customsCount: 0 })).mockResolvedValueOnce(archive({ 'x-document-missing': 'CUSTOMS' }))
    await vm.downloadHandle(row)
    expect(vm.$confirm.mock.calls[0][0]).toContain('缺少报关单')
    expect(vm.$message.warning).toHaveBeenCalledWith('已下载已有证件，缺少：报关单')
    expect(downloads).toEqual([namedArchive])
  })

  it('cancelling the partial-document prompt never requests a ZIP', async () => {
    const vm = context()
    vm.$http.mockResolvedValueOnce(info({ missingTypes: ['QUARANTINE'] }))
    vm.$confirm.mockRejectedValue('cancel')
    await vm.downloadHandle(row)
    expect(vm.$http).toHaveBeenCalledTimes(1)
    expect(vm.$message.error).not.toHaveBeenCalled()
    expect(vm.downloading).toEqual({})
  })

  it('no documents and malformed availability do not generate empty archives', async () => {
    for (const downloadable of [false, undefined, null, 'true']) {
      const vm = context()
      vm.$http.mockResolvedValue(info({ downloadable }))
      await vm.downloadHandle(row)
      expect(vm.$http).toHaveBeenCalledTimes(1)
      expect(vm.$message.warning).toHaveBeenCalledWith('该合同暂无报关单和检疫证，未生成压缩包')
    }
    expect(downloads).toEqual([])
  })

  it('rejects absent IDs and callers without the distinct download permission', async () => {
    const vm = context()
    for (const value of [null, {}, { id: 0 }, { id: '../12' }, { id: '12?x=1' }]) await vm.downloadHandle(value)
    vm.isAuth.mockReturnValue(false)
    await vm.downloadHandle(row)
    expect(vm.$http).not.toHaveBeenCalled()
  })

  it('guards duplicate requests including string ID aliases until completion', async () => {
    const vm = context()
    let finish
    vm.$http.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const first = vm.downloadHandle(row)
    await vm.downloadHandle(Object.assign({}, row, { id: '12' }))
    expect(vm.$http).toHaveBeenCalledTimes(1)
    vm.$http.mockResolvedValueOnce(archive())
    finish(info())
    await first
    expect(downloads.length).toBe(1)
    expect(vm.downloading).toEqual({})
  })

  it('shows preflight errors and binary server errors instead of downloading a fake ZIP', async () => {
    const vm = context()
    vm.$http.mockResolvedValueOnce({ data: { code: 500, msg: '检疫证原件不可读取' } })
    await vm.downloadHandle(row)
    expect(vm.$message.error).toHaveBeenCalledWith('检疫证原件不可读取')
    vm.$http.mockResolvedValueOnce(info()).mockResolvedValueOnce({ data: new Blob(['{"code":500,"msg":"不在可查看范围内"}']), headers: {} })
    await vm.downloadHandle(row)
    expect(vm.$message.error).toHaveBeenCalledWith('不在可查看范围内')
    expect(downloads).toEqual([])
  })

  it('extracts rejected HTTP binary errors and releases the busy state', async () => {
    const vm = context()
    vm.$http.mockResolvedValueOnce(info()).mockRejectedValueOnce({ response: { data: new Blob(['{"msg":"登录已失效"}']), headers: {} } })
    await vm.downloadHandle(row)
    expect(vm.$message.error).toHaveBeenCalledWith('登录已失效')
    expect(vm.downloading).toEqual({})
  })

  it('maps only known missing types and does not interpret arbitrary server values as markup', () => {
    expect(missingDocumentNames(['CUSTOMS', 'OTHER', 'QUARANTINE'])).toEqual(['报关单', '检疫证'])
    expect(missingDocumentNames(null)).toEqual([])
  })

  it('uses safe UTF-8 and fallback ZIP names, even with rewritten response headers', async () => {
    for (const [disposition, expected] of [
      ['', '合同证件_B227758_9.zip'],
      ['attachment; filename="legacy.zip"', 'legacy.zip'],
      ["attachment; filename*=UTF-8''%E0%A4%A; filename=\"fallback.zip\"", 'fallback.zip'],
      ["attachment; filename*=UTF-8''..%2F..%2Fevil.exe", 'evil.exe.zip'],
      ['attachment; filename="CON.zip"', '_CON.zip']
    ]) {
      await saveContractDocumentsZip(archive({ 'Content-Disposition': disposition }), '合同证件_B227758_9.zip')
      expect(downloads[downloads.length - 1]).toBe(expected)
    }
    expect(document.querySelector('a[download]')).toBeNull()
  })

  it('rejects HTML, JSON and empty ZIP signatures rather than saving login or error pages', async () => {
    for (const response of [
      { data: new Blob(['<html>login</html>']), headers: { 'content-type': 'text/html' } },
      { data: new Blob(['{"msg":"无权下载"}']), headers: { 'content-type': 'application/json' } },
      { data: new Blob(['PK\u0005\u0006']), headers: { 'content-type': 'application/zip' } }
    ]) {
      await expect(saveContractDocumentsZip(response, '合同.zip')).rejects.toBeInstanceOf(Error)
    }
    expect(downloads).toEqual([])
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('supports JSON objects and malformed binary errors without exposing raw HTML', async () => {
    expect(await contractDocumentErrorMessage({ data: { msg: '原件缺失' } })).toBe('原件缺失')
    expect(await contractDocumentErrorMessage({ data: new Blob(['<html>login</html>']) })).toBe('合同证件下载失败，请稍后重试')
  })
})
