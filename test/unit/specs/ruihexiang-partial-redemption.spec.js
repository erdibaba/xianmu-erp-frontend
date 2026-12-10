import { partialCalculationRows, partialCalculationRules } from '@/utils/partial-calculation'

describe('瑞和祥部分赎回计算明细', () => {
  it('区分含税采购价与二融单价，系统还本不再显示旧比例', () => {
    const item = {
      lineNo: 1,
      productCode: '38023',
      feeWeight: 20,
      unitPriceInclTax: 75,
      systemPrincipalAmount: 1152,
      billingBasisJson: JSON.stringify({
        kind: 'RUIHEXIANG_FINANCING',
        version: 2,
        principalBasis: 'REFINANCING_PRODUCT_PRICE',
        refinancingUnitPrice: 57.60,
        financingProductWeight: 1960,
        financingProductPrincipal: 112896
      })
    }
    const original = { itemList: [Object.assign({}, item, { expectedPaymentAmount: 1152 })] }
    const rows = partialCalculationRows({ ruleType: 'RUIHEXIANG', items: [item] }, original, false)
    const purchase = rows.find(row => row.name === '采购单价')
    const refinancing = rows.find(row => row.name === '产品二融单价')
    const principal = rows.find(row => row.name === '系统还本')
    expect(purchase.amount).toBe(75)
    expect(purchase.formula).toContain('不参与本次还本计算')
    expect(refinancing.amount).toBe(57.60)
    expect(principal.amount).toBe(1152)
    expect(principal.formula).toContain('20KG × 本产品二融单价57.6元/KG')
    expect(principal.formula).not.toContain('比例')
    expect(partialCalculationRules('RUIHEXIANG')[1].formula).toContain('实际赎回重量')
  })

  it('历史资料没有保存二融价时，不用现价重写历史本金', () => {
    const item = { lineNo: 1, unitPriceInclTax: 75, systemPrincipalAmount: 314.30 }
    const rows = partialCalculationRows({ ruleType: 'RUIHEXIANG', items: [item] }, { itemList: [item] }, true)
    expect(rows.find(row => row.name === '产品二融单价')).toBeUndefined()
    const principal = rows.find(row => row.name === '系统还本')
    expect(principal.amount).toBe(314.30)
    expect(principal.formula).toContain('保留历史系统还本')
  })
})
