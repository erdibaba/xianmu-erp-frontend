export const statementFileLimit = 100

export function statementFiles (form) {
  if (!form) return []
  const source = Array.isArray(form.statementFileList) ? form.statementFileList
    : form.statementFilePath ? [{ filePath: form.statementFilePath, fileName: form.statementFileName }] : []
  return source.map(file => Object.assign({}, file))
}

export function setStatementFiles (form, files) {
  form.statementFileList = files.map(file => Object.assign({}, file))
  form.statementFilePath = files.length ? files[0].filePath : ''
  form.statementFileName = files.length ? files[0].fileName : ''
}

export function appendStatementFile (form, file) {
  if (!file || !file.filePath) throw new Error('上传结果缺少附件，请重新上传')
  const files = statementFiles(form)
  if (files.some(item => item.filePath === file.filePath)) return false
  if (files.length >= statementFileLimit) throw new Error('资方计算单最多支持100份附件')
  setStatementFiles(form, files.concat([file]))
  return true
}
