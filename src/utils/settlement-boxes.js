export const averageBilling = row => !!(row && (row.averageWeightBilling === true || row.settlementBoxes != null))
export const validSettlementBoxes = value => value !== null && value !== undefined && String(value).trim() !== '' && /^\d{1,15}$/.test(String(value).trim())

export function prepareSettlementBoxes (row, actualField) {
  const result = Object.assign({}, row)
  if (!averageBilling(result)) return result
  if (result.settlementBoxes == null) {
    const actual = Number(result[actualField])
    result.settlementBoxes = actual > 0 && Number.isInteger(actual) && !result.settlementBoxesRequired ? String(actual) : ''
  }
  return result
}

export function settlementBoxesError (rows) {
  const invalid = (rows || []).find(row => averageBilling(row) && !validSettlementBoxes(row.settlementBoxes))
  return invalid ? `产品${invalid.productCode || ''}请填写结算箱数，只允许0或正整数，不能自动取整` : ''
}

export function zeroBoxPayment (rows, expected, otherFee) {
  return (rows || []).length > 0 && Number(expected || 0) === 0 && Number(otherFee || 0) === 0 && rows.every(row =>
    averageBilling(row) && validSettlementBoxes(row.settlementBoxes) && Number(row.settlementBoxes) === 0 &&
    Number(row.confirmedPrincipalAmount || 0) === 0 && Number(row.systemPrincipalAmount || 0) === 0)
}
