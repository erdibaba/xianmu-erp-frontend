import Fee from '@/views/modules/erp/fee-reconciliation.vue'
import { statementFiles, setStatementFiles, appendStatementFile } from '@/utils/funder-statement-files'

const deferred = () => {
  let complete, fail
  const promise = new Promise((resolve, reject) => { complete = resolve; fail = reject })
  return { promise, resolve: complete, reject: fail }
}
const ready = (extra = {}) => Object.assign({
  id: 7,
  outboundBatchId: 40,
  workflowStatus: 1,
  reconciliationActionEnabled: true,
  settlementDate: '2026-11-16',
  statementAmount: 123.45,
  expectedPaymentAmount: 123.45,
  includeCodeScanFee: 0,
  statementFilePath: '/old.pdf',
  statementFileName: 'old.pdf',
  itemList: [{ productCode: 'A', shippedBoxes: 1, settlementBoxes: 1 }]
}, extra)
const fixture = () => {
  const vm = Object.assign(Fee.data(), Fee.methods, {
    dataScopeReadonly: false,
    $http: jest.fn(),
    $message: { error: jest.fn(), warning: jest.fn(), success: jest.fn() },
    $confirm: jest.fn(() => Promise.resolve()),
    $loading: jest.fn(() => ({ close: jest.fn() })),
    getDataList: jest.fn(),
    download: jest.fn()
  })
  vm.$http.adornUrl = value => value
  vm.$http.adornParams = value => value
  vm.$http.adornData = value => JSON.parse(JSON.stringify(value))
  Object.keys(Fee.computed).forEach(key => {
    if (typeof Fee.computed[key] === 'function') Object.defineProperty(vm, key, { get: () => Fee.computed[key].call(vm) })
  })
  return vm
}
const load = async (vm, value = ready()) => {
  vm.$http.mockImplementationOnce(() => Promise.resolve({ data: { code: 0, settlement: value } }))
  await vm.openReconciliation({ settlementId: value.id, outboundBatchId: value.outboundBatchId })
  vm.$http.mockClear()
}
const upload = (path, name = path) => ({ data: { code: 0, file: { filePath: path, fileName: name } } })
const request = name => ({ file: new File(['file'], name, { type: 'application/pdf' }) })
const tick = () => new Promise(resolve => setTimeout(resolve, 0))

describe('multiple funder statement attachments', () => {
  it('reads a legacy file and treats an explicit empty list as empty', () => {
    expect(statementFiles({ statementFilePath: '/old.pdf', statementFileName: 'old.pdf' })).toEqual([{ filePath: '/old.pdf', fileName: 'old.pdf' }])
    expect(statementFiles({ statementFilePath: '/old.pdf', statementFileList: [] })).toEqual([])
    expect(statementFiles(null)).toEqual([])
  })

  it('appends files without replacing existing ones or summing the total amount', () => {
    const form = ready()
    appendStatementFile(form, { filePath: '/new.pdf', fileName: 'new.pdf' })
    expect(statementFiles(form).map(file => file.fileName)).toEqual(['old.pdf', 'new.pdf'])
    expect(form.statementAmount).toBe(123.45)
    expect(appendStatementFile(form, { filePath: '/new.pdf' })).toBe(false)
    expect(() => appendStatementFile(form, {})).toThrow('缺少附件')
    setStatementFiles(form, [])
    expect(form.statementFilePath).toBe('')
  })

  it('serializes a multi-select upload in order and keeps save blocked until all finish', async () => {
    const vm = fixture(); await load(vm)
    const first = deferred(); const second = deferred()
    vm.$http.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const a = vm.uploadStatement(request('first.pdf')); const b = vm.uploadStatement(request('second.pdf'))
    await tick()
    expect(vm.$http).toHaveBeenCalledTimes(1)
    expect(vm.statementUploading).toBe(true)
    expect(vm.canSaveReconciliation).toBe(false)
    first.resolve(upload('/first.pdf')); await a; await tick()
    expect(vm.$http).toHaveBeenCalledTimes(2)
    expect(vm.statementUploading).toBe(true)
    second.resolve(upload('/second.pdf')); await b
    expect(vm.statementFiles.map(file => file.filePath)).toEqual(['/old.pdf', '/first.pdf', '/second.pdf'])
    expect(vm.statementUploading).toBe(false)
    expect(vm.statementUploadCount).toBe(0)
    expect(vm.form.statementAmount).toBe(123.45)
    expect(vm.statementFileDirty).toBe(true)
    expect(vm.canConfirmReconciliation).toBe(false)
  })

  it('keeps earlier attachments and continues after one upload fails', async () => {
    const vm = fixture(); await load(vm)
    vm.$http.mockReturnValueOnce(Promise.reject(new Error('上传失败'))).mockReturnValueOnce(Promise.resolve(upload('/second.pdf')))
    await Promise.all([vm.uploadStatement(request('fail.pdf')), vm.uploadStatement(request('second.pdf'))])
    expect(vm.statementFiles.map(file => file.filePath)).toEqual(['/old.pdf', '/second.pdf'])
    expect(vm.$message.error).toHaveBeenCalledTimes(1)
    expect(vm.statementUploading).toBe(false)
  })

  it('ignores a completed upload after switching batches and skips its queued files', async () => {
    const vm = fixture(); await load(vm)
    const pending = deferred(); vm.$http.mockReturnValueOnce(pending.promise)
    const first = vm.uploadStatement(request('first.pdf')); const queued = vm.uploadStatement(request('queued.pdf'))
    await tick()
    await load(vm, ready({ id: 8, outboundBatchId: 41, statementFilePath: '/other.pdf', statementFileName: 'other.pdf' }))
    pending.resolve(upload('/stale.pdf')); await Promise.all([first, queued])
    expect(vm.statementFiles.map(file => file.filePath)).toEqual(['/other.pdf'])
    expect(vm.form.outboundBatchId).toBe(41)
    expect(vm.statementUploading).toBe(false)
    expect(vm.statementFileDirty).toBe(false)
  })

  it('ignores the upload response after closing the dialog', async () => {
    const vm = fixture(); await load(vm)
    const pending = deferred(); vm.$http.mockReturnValueOnce(pending.promise)
    const action = vm.uploadStatement(request('late.pdf')); await tick()
    vm.dialogVisible = false; vm.closeStatementUploads()
    pending.resolve(upload('/late.pdf')); await action
    expect(vm.statementFiles).toHaveLength(1)
    expect(vm.statementFileDirty).toBe(false)
  })

  it('permits draft removal but requires at least one file to save', async () => {
    const vm = fixture(); await load(vm)
    vm.removeStatement(0)
    expect(vm.statementFiles).toEqual([])
    expect(vm.form.statementFilePath).toBe('')
    await vm.saveReconciliation()
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.$message.error).toHaveBeenCalledWith('请先上传资方计算单据（至少一份）')
    await vm.confirmReconciliation()
    expect(vm.$message.warning).toHaveBeenCalledWith('附件有变更，请先保存对账资料')
  })

  it('requires saving an attachment change before confirmation and preserves the total', async () => {
    const vm = fixture(); await load(vm)
    appendStatementFile(vm.form, { filePath: '/second.pdf', fileName: 'second.pdf' }); vm.statementFileDirty = true
    vm.$http.mockImplementationOnce(() => Promise.resolve({ data: { code: 0, settlement: Object.assign({}, vm.form) } }))
    await vm.saveReconciliation()
    expect(vm.$http.mock.calls[0][0].data.statementFileList).toHaveLength(2)
    expect(vm.$http.mock.calls[0][0].data.statementAmount).toBe(123.45)
    expect(vm.statementFileDirty).toBe(false)
    expect(vm.canConfirmReconciliation).toBe(true)
  })

  it('keeps unsaved attachments and a manual total through fee recalculation', async () => {
    const vm = fixture(); await load(vm)
    appendStatementFile(vm.form, { filePath: '/second.pdf', fileName: 'second.pdf' }); vm.statementFileDirty = true
    vm.$http.mockReturnValueOnce(Promise.resolve({ data: { code: 0, settlement: ready({ expectedPaymentAmount: 999 }) } }))
    await vm.recalculate()
    expect(vm.statementFiles).toHaveLength(2)
    expect(vm.statementFileDirty).toBe(true)
    expect(vm.form.statementAmount).toBe(123.45)
  })

  it('does not start a recalculation that could overwrite an in-flight upload', async () => {
    const vm = fixture(); await load(vm); vm.statementUploading = true
    await vm.recalculate()
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.$message.warning).toHaveBeenCalledWith('请等待资方计算单上传完成后再重新计算')
  })

  it('does not put an old save response into a different batch dialog', async () => {
    const vm = fixture(); await load(vm)
    const pending = deferred(); vm.$http.mockReturnValueOnce(pending.promise)
    const action = vm.saveReconciliation(); await tick()
    await load(vm, ready({ id: 8, outboundBatchId: 41, statementFilePath: '/other.pdf' }))
    pending.resolve({ data: { code: 0, settlement: ready() } }); await action
    expect(vm.form.id).toBe(8)
    expect(vm.form.outboundBatchId).toBe(41)
    expect(vm.form.statementFilePath).toBe('/other.pdf')
  })

  it('does not permit uploads or removal after confirmation or for read-only users', async () => {
    for (const state of [{ workflowStatus: 2 }, { workflowStatus: null }]) {
      const vm = fixture(); await load(vm, ready(state))
      vm.removeStatement(0); await vm.uploadStatement(request('no.pdf'))
      expect(vm.statementFiles).toHaveLength(1)
      expect(vm.$http).not.toHaveBeenCalled()
    }
    const vm = fixture(); await load(vm); vm.dataScopeReadonly = true
    vm.removeStatement(0); await vm.uploadStatement(request('no.pdf'))
    expect(vm.statementFiles).toHaveLength(1)
    expect(vm.$http).not.toHaveBeenCalled()
  })

  it('downloads by stable file key, not a changed list index or user-supplied path', async () => {
    const vm = fixture(); await load(vm, ready({ statementFileList: [
      { filePath: '/one.pdf', fileName: 'one.pdf', fileKey: 'key-one' },
      { filePath: '/two.pdf', fileName: 'two.pdf', fileKey: 'key-two' }
    ] }))
    vm.removeStatement(0); vm.downloadStatement(vm.statementFiles[0])
    expect(vm.download).toHaveBeenCalledWith('/erp/funder-finance/fee-reconciliation/statement/download/7?fileKey=key-two', 'two.pdf')
    appendStatementFile(vm.form, { filePath: '/unsaved.pdf', fileName: 'unsaved.pdf' }); vm.downloadStatement(vm.statementFiles[1])
    expect(vm.download).toHaveBeenCalledTimes(1)
    expect(vm.$message.warning).toHaveBeenCalledWith('请先保存对账资料后再下载该附件')
  })
})
