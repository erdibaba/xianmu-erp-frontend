import Upload from '@/views/modules/erp/presale-upload-dialog.vue'

function dialog (uploadType, response) {
  const files = ['first.pdf', 'second.pdf'].map(name => new File(['file'], name, { type: 'application/pdf' }))
  const instance = Object.assign(Upload.data(), {
    uploadType,
    orderId: 91,
    confirmId: 92,
    replaceMode: true,
    visible: true,
    $http: jest.fn(response),
    $message: { error: jest.fn(), success: jest.fn(), warning: jest.fn() },
    $emit: jest.fn()
  })
  instance.$http.adornUrl = path => path
  Object.keys(Upload.methods).forEach(key => { instance[key] = Upload.methods[key].bind(instance) })
  Object.keys(Upload.computed).forEach(key => Object.defineProperty(instance, key, {
    get: Upload.computed[key].bind(instance)
  }))
  instance.handleChange(null, files.map(raw => ({ raw })))
  return instance
}

describe('presale attachment batch', () => {
  it('shows both customs files, keeps their total and saves in one request', async () => {
    const vm = dialog('customs', ({ url, data }) => {
      const attachment = data.get('file')
      if (url.includes('recognize-customs')) {
        const recognizedGrossWeight = attachment.name === 'first.pdf' ? 5.123 : 3.456
        return Promise.resolve({ data: { code: 0, attachment: { recognizedGrossWeight } } })
      }
      expect(data.get('confirmedGrossWeight')).toBe('8.579')
      expect(data.get('overwriteExisting')).toBe('true')
      expect(data.getAll('files').map(file => file.name)).toEqual(['first.pdf', 'second.pdf'])
      return Promise.resolve({ data: { code: 0, attachments: [{ id: 1 }, { id: 2 }] } })
    })
    await vm.submitUpload()
    expect(vm.archiveRows.map(row => row.fileName)).toEqual(['first.pdf', 'second.pdf'])
    expect(vm.archiveRows.map(row => row.recognizedGrossWeight)).toEqual([5.123, 3.456])
    await vm.confirmArchiveUpload()
    expect(vm.$http.mock.calls.map(([request]) => request.url)).toEqual([
      '/erp/presale/recognize-customs', '/erp/presale/recognize-customs', '/erp/presale/upload-attachment/batch'
    ])
    expect(vm.$emit).toHaveBeenCalledWith('uploaded', [{ id: 1 }, { id: 2 }])
  })

  it('keeps each quarantine date and requires a date for each file', async () => {
    const vm = dialog('quarantine', ({ url, data }) => {
      if (url.includes('recognize-quarantine')) {
        const date = data.get('file').name === 'first.pdf' ? '2026-10-01' : null
        return Promise.resolve({ data: { code: 0, attachment: { confirmedQuarantineDate: date } } })
      }
      expect(data.getAll('confirmedQuarantineDates')).toEqual(['2026-10-01', '2026-10-03'])
      return Promise.resolve({ data: { code: 0, attachments: [{ id: 1 }, { id: 2 }] } })
    })
    await vm.submitUpload()
    await vm.confirmArchiveUpload()
    expect(vm.$http).toHaveBeenCalledTimes(2)
    expect(vm.$message.error).toHaveBeenCalledWith('请逐份确认检疫证日期')
    vm.archiveRows[1].confirmedQuarantineDate = '2026-10-03'
    await vm.confirmArchiveUpload()
    expect(vm.$emit).toHaveBeenCalledWith('uploaded', [{ id: 1 }, { id: 2 }])
  })
})
