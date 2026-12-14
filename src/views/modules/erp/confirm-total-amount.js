export function normalizeConfirmTotalAmount (value) {
  const text = String(value == null ? '' : value).trim().replace(/\uFF0C/g, ',')
  const match = /^([+-]?)(?:(\d+|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?|\.(\d{1,2}))$/.exec(text)
  if (!match) return null
  const whole = (match[2] || '0').replace(/,/g, '').replace(/^0+(?=\d)/, '')
  if (whole.length > 16) return null
  const fraction = ((match[3] || match[4] || '') + '00').slice(0, 2)
  const sign = match[1] === '-' && (whole !== '0' || fraction !== '00') ? '-' : ''
  return `${sign}${whole}.${fraction}`
}

export function confirmTotalAmountError (value) {
  if (value == null || String(value).trim() === '') return '请输入总金额'
  return normalizeConfirmTotalAmount(value) === null
    ? '请输入有效总金额，例如 1234.56 或 1,234.56，最多16位整数和2位小数'
    : ''
}
