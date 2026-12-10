export function ruihexiangBasis (row) {
  try {
    const value = row && row.billingBasisJson ? JSON.parse(row.billingBasisJson) : null
    return value && value.kind === 'RUIHEXIANG_FINANCING' && (value.version === 1 || (value.version === 2 && value.principalBasis === 'REFINANCING_PRODUCT_PRICE')) ? value : null
  } catch (_) { return null }
}

export function ruihexiangPrincipalFormula (row, amount) {
  const basis = ruihexiangBasis(row)
  if (!basis) return ''
  if (basis.version === 2) return `本次计费重量${row.feeWeight == null ? '' : row.feeWeight}KG × 本产品二融单价${basis.refinancingUnitPrice}元/KG = ${amount(row.systemPrincipalAmount)}（按产品汇总舍入，不超过剩余本金，不补尾；本产品原融资重量${basis.financingProductWeight}KG，融资金额${amount(basis.financingProductPrincipal)}）`
  return `本次采购货值${amount(row.principalBasisAmount)} × 本笔融资合同本金${amount(basis.loanAmount)} ÷ 本笔融资合同货值${amount(basis.financingReferenceValue)} = ${amount(row.systemPrincipalAmount)}（按贷款汇总舍入，不超过剩余本金，不补尾）`
}

export function ruihexiangExpectedFormula (row, amount) {
  return `确认还本${amount(row.confirmedPrincipalAmount)} + 利息${amount(row.interestAmount)} + 仓储费${amount(row.storageFeeAmount)} + 扫码费${amount(row.codeScanFeeAmount)} + 印花税${amount(row.stampTaxAmount)} - 保证金${amount(row.depositAmount)} + 补税点${amount(row.taxAdjustAmount)} + 毛重费${amount(row.grossWeightFeeAmount)} + 其他费用${amount(row.otherFeeAmount)} = ${amount(row.expectedPaymentAmount)}`
}
