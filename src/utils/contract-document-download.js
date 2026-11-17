const failure = '合同证件下载失败，请稍后重试'
const documentNames = { CUSTOMS: '报关单', QUARANTINE: '检疫证' }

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
    reader.onerror = () => reject(new Error(failure))
    reader.readAsText(blob, 'utf-8')
  })
}

export function missingDocumentNames (types) {
  return (Array.isArray(types) ? types : []).filter(type => documentNames[type]).map(type => documentNames[type])
}

export async function contractDocumentErrorMessage (response) {
  try {
    const data = response.data
    const error = data && typeof data === 'object' && !(data instanceof Blob) && !(data instanceof ArrayBuffer)
      ? data : JSON.parse(await readText(data instanceof Blob ? data : new Blob([data])))
    return (error && typeof error.msg === 'string' && error.msg) || failure
  } catch (error) {
    return failure
  }
}

function safeFilename (name) {
  // Server names must stay local, including when a proxy rewrites the download headers.
  // eslint-disable-next-line no-control-regex
  const basename = String(name || '').split(/[\\/]/).pop().replace(/[<>:"|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '_')
  let stem = basename.replace(/\.zip$/i, '').replace(/^[.\s]+|[.\s]+$/g, '')
  if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) stem = '_' + stem
  const filename = stem ? stem + '.zip' : ''
  return filename.length <= 180 && new Blob([filename]).size <= 240 ? filename : ''
}

function filename (response, fallback) {
  const disposition = header(response, 'content-disposition')
  const extended = disposition.match(/(?:^|;)\s*filename\*\s*=\s*(?:"([^"]*)"|([^;]*))/i)
  const regular = disposition.match(/(?:^|;)\s*filename\s*=\s*(?:"([^"]*)"|([^;]*))/i)
  const encoded = extended && (extended[1] || extended[2] || '').trim().match(/^UTF-8'[^']*'(.*)$/i)
  for (const candidate of [encoded && encoded[1], regular && (regular[1] || regular[2] || '').trim()]) {
    if (!candidate) continue
    try {
      const name = safeFilename(decodeURIComponent(candidate))
      if (name) return name
    } catch (error) {}
  }
  const fallbackName = safeFilename(fallback)
  if (fallbackName) return fallbackName
  throw new Error('未获取到合同证件文件名，请刷新后重试')
}

export async function saveContractDocumentsZip (response, fallback) {
  const blob = response.data instanceof Blob ? response.data : new Blob([response.data])
  const type = header(response, 'content-type') || blob.type || ''
  if (/json|text\/|(?:\/|\+)xml(?:;|$)/i.test(type) || await readText(blob.slice(0, 4)) !== 'PK\u0003\u0004') {
    throw new Error(await contractDocumentErrorMessage(response))
  }
  const downloadName = filename(response, fallback)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  try {
    link.href = url
    link.download = downloadName
    document.body.appendChild(link)
    link.click()
  } finally {
    if (link.parentNode) link.parentNode.removeChild(link)
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return missingDocumentNames(header(response, 'x-document-missing').split(',').filter(Boolean))
}
