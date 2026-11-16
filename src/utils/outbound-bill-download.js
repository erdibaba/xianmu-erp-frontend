const downloadError = '下载账单失败，请稍后重试'

function header (response, name) {
  const headers = response.headers || {}
  const key = Object.keys(headers).find(key => key.toLowerCase() === name)
  return key ? String(headers[key]) : ''
}

function readText (blob) {
  if (blob.text) return blob.text()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error(downloadError))
    reader.readAsText(blob, 'utf-8')
  })
}

export async function outboundBillErrorMessage (response) {
  try {
    const data = response.data
    const error = data && typeof data === 'object' && !(data instanceof Blob) && !(data instanceof ArrayBuffer)
      ? data
      : JSON.parse(await readText(data instanceof Blob ? data : new Blob([data])))
    return (error && typeof error.msg === 'string' && error.msg) || downloadError
  } catch (error) {
    return downloadError
  }
}

function safeFilename (name) {
  // Keep server-provided filenames local and force the non-macro workbook extension.
  // eslint-disable-next-line no-control-regex
  const basename = String(name || '').split(/[\\/]/).pop().replace(/[<>:"|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
  let stem = basename.replace(/\.xlsx$/i, '').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 160)
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) stem = '_' + stem
  return stem ? stem + '.xlsx' : ''
}

function responseFilename (response, fallbackName) {
  const disposition = header(response, 'content-disposition')
  const extended = disposition.match(/(?:^|;)\s*filename\*\s*=\s*(?:"([^"]*)"|([^;]*))/i)
  const regular = disposition.match(/(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i)
  const encoded = extended && (extended[1] || extended[2] || '').trim().match(/^UTF-8'[^']*'(.*)$/i)
  const candidates = [encoded && encoded[1], regular && (regular[1] || regular[2] || '').trim()]
  for (const candidate of candidates) {
    if (!candidate) continue
    try {
      const filename = safeFilename(decodeURIComponent(candidate))
      if (filename) return filename
    } catch (error) {}
  }
  return safeFilename(fallbackName) || '出库批次账单.xlsx'
}

export async function saveOutboundBill (response, fallbackName) {
  const blob = response.data instanceof Blob ? response.data : new Blob([response.data])
  const contentType = header(response, 'content-type') || blob.type || ''
  // XLSX is ZIP-based; catch JSON/login pages even when the proxy drops the MIME type.
  if (/json|text\/|(?:\/|\+)xml(?:;|$)/i.test(contentType) || await readText(blob.slice(0, 2)) !== 'PK') {
    throw new Error(await outboundBillErrorMessage(response))
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = responseFilename(response, fallbackName)
    document.body.appendChild(link)
    link.click()
  } finally {
    if (link.parentNode) link.parentNode.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
