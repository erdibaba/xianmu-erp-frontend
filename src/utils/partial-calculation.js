import { billingFormula } from './original-line-billing'
import { chaoyueBasis, chaoyueRows } from './chaoyue-billing'
import { ruihexiangBasis, ruihexiangPrincipalFormula } from './ruihexiang-billing'
const text = value => value == null || value === '' ? '未保存' : String(value)
const amount = value => value == null ? '未保存' : Number(value).toFixed(2)
export function primaryDepositPercent (item) {
  if (!item || !item.primaryDepositRatioJson) return '20%'
  try {
    const ratio = Number(JSON.parse(item.primaryDepositRatioJson).ratio)
    return ratio === 0.2 || ratio === 0.3 ? `${Math.round(ratio * 100)}%` : '比例异常'
  } catch (error) { return '比例异常' }
}
export function partialExpectedRule (rule) {
  if (rule === 'WANXIANG') return '货值金额＋额外仓储费＋扫码费＋印花税－保证金＋税差＋毛重费＋其他费用；整单汇总后保留2位，利息及基础装卸费已含在结算价中，不重复增加。'
  if (rule === 'YUEXIU') return '确认还本＋利息/资金成本＋适用的仓储费＋其他费用；保证金已在还本中抵扣，不重复减去。'
  return '按本次人工还本及凭证确认规则确定应付；有凭证确认金额时采用凭证合计，否则采用还本金额。费用说明不额外计入。'
}
export function partialCalculationRules (rule) {
  const ruihexiang = rule === 'RUIHEXIANG'
  return [
    { name: '预计应付', formula: partialExpectedRule(rule) },
    { name: '计费重量', formula: ruihexiang ? '取本次实际赎回重量；历史按原保存依据展示。' : '新记录按本次结算箱数×来源装箱均重，不补尾、不抵扣历史累计重量；0箱或小数箱必须人工确认0或正整数。历史只展示原已保存计费重量，缺失时按原实际重量参考测算。' },
    { name: '系统还本', formula: rule === 'YUEXIU' ? '采购货值－保证金；越秀20%，广州风行取产品已确认的20%或30%，按分组舍入并受剩余本金限制。' : ruihexiang ? '已维护产品二融单价时，按本次计费重量×二融单价，按产品汇总舍入，不超过剩余本金；未维护二融单价沿用原口径。历史不重算。' : '采购货值×贷款金额/确认函金额，受剩余本金及分摊尾差限制；历史参考不调整原已还本金。' },
    { name: '结算单价', formula: rule === 'WANXIANG' ? '采购单价＋基础加价＋延期日费率×延期天数＋超期日费率×超期天数；基础加价包含基础仓储、装卸及资金成本。' : '采购单价；非万翔不套用万翔加价规则。' },
    { name: '利息', formula: '确认还本×年利率÷年基准天数×计息天数；按当前资方规则处理计息天数及分组尾差。' },
    { name: '仓储费', formula: '计费重量/1000×仓储费率×额外仓储天数；缺少历史额外天数时参考暂按0，并提示核实。' },
    { name: '保证金', formula: rule === 'YUEXIU' ? '采购金额×产品比例，越秀20%，广州风行取快照20%或30%；历史未维护20%，保留2位。' : '万翔按装箱总重量×基础结算价计算整品货值，再计算25%保证金，按本次箱数/装箱总箱数分摊并处理舍入；无装箱基数时参考采用计费重量×基础价×25%。' },
    { name: '印花税及扫码', formula: '万翔印花税=计费重量×采购单价×0.0006，分组处理尾差；扫码费按仓库计费方式、费率及本次开关计算。' },
    { name: '税差及毛重费', formula: '万翔税差按销售与采购含资金成本的计税差额及1.082152/1.048552系数计算；毛重差分摊后按费率/天数计算，再作税点换算。其他资方不套用。' }
  ]
}
export function partialCalculationRows (calculation, original, reference) {
  const saved = original.itemList || []
  const items = calculation ? calculation.items || [] : saved
  const rule = calculation ? calculation.ruleType : original.ruleType
  const rows = []
  items.forEach(item => {
    const old = saved.find(row => row.lineNo === item.lineNo) || {}
    if (chaoyueBasis(item)) {
      chaoyueRows(item, amount).forEach(row => rows.push(Object.assign({}, row, {
        lineNo: item.lineNo,
        confirmContractNo: item.confirmContractNo,
        productCode: item.productCode,
        productName: item.productName,
        originalAmount: old[row.key]
      })))
      return
    }
    const add = (name, key, formula) => rows.push({ lineNo: item.lineNo, confirmContractNo: item.confirmContractNo, productCode: item.productCode, productName: item.productName, name, amount: calculation ? item[key] : null, originalAmount: old[key], formula: calculation ? formula : '历史计算参数未保存，仅展示原金额' })
    const w = text(item.feeWeight)
    const settlementBoxes = item.settlementBoxes == null ? item.shippedBoxes : item.settlementBoxes
    const p = text(item.unitPriceInclTax)
    const ruihexiang = rule === 'RUIHEXIANG' ? ruihexiangBasis(item) : null
    const priced = ruihexiang && ruihexiang.version === 2
    const base = text(item.baseSettlementUnitPrice)
    const settlementPrice = rule === 'WANXIANG' ? item.settlementUnitPrice : item.unitPriceInclTax
    add('采购单价', 'unitPriceInclTax', priced ? `含税采购价=${p}元/KG，只作采购参考，不参与本次还本计算` : `采购单价=${p}元/KG；历史参考保留原单价，不自动纠正错价`)
    if (priced) {
      const originalBasis = ruihexiangBasis(old)
      rows.push({ lineNo: item.lineNo, confirmContractNo: item.confirmContractNo, productCode: item.productCode, productName: item.productName, name: '产品二融单价', amount: ruihexiang.refinancingUnitPrice, originalAmount: originalBasis && originalBasis.refinancingUnitPrice, formula: '取本笔融资单原产品明细维护的二融单价（元/KG）' })
    }
    add('计费重量', 'feeWeight', billingFormula(item) || (item.settlementBoxes == null ? `历史已保存计费重量${w}KG；历史结算箱数未记录，不按新规则重算` : `结算${text(settlementBoxes)}箱 ×（装箱${text(item.packingTotalWeight)}KG ÷ ${text(item.packingTotalBoxes)}箱）= ${w}KG；不补尾`))
    add('结算销售单价', 'settlementUnitPrice', rule === 'WANXIANG' ? `采购价${p}＋基础加价[装卸${text(item.handlingFeeRate)}/1000＋仓储${text(item.storageFeeRate)}/1000×${text(item.baseChargeDays)}天＋${text(item.capitalUnitRate)}/360×${text(item.baseChargeDays)}天×${p}×75%]向上取2位，得到基础价${base}；再＋延期${text(item.extensionPickupFeeRate)}×${text(item.extensionPickupDays)}天＋超期${text(item.overduePickupFeeRate)}×${text(item.overduePickupDays)}天` : `取采购价${p}`)
    add('货值金额', 'costAmount', `${w}KG × ${text(settlementPrice)}元/KG = ${amount(item.costAmount)}`)
    add('系统还本', 'systemPrincipalAmount', reference ? '保留历史系统还本，不按当前剩余本金重算' : priced ? ruihexiangPrincipalFormula(item, amount) : `还本基数${text(item.principalBasisAmount)} × 比例${text(item.loanAllocationRatio)}；经剩余本金上限及分组尾差处理 = ${amount(item.systemPrincipalAmount)}`)
    add('利息/资金成本', 'interestAmount', `${text(item.confirmedPrincipalAmount)} × 年利率（小数）${text(item.annualInterestRate)} ÷ ${text(item.interestDaysBase)} × ${text(item.loanDays)}天 = ${amount(item.interestAmount)}（含分组舍入）`)
    add(item.warehouseStorageEvidenceJson ? '资方仓储费' : '额外仓储费', 'storageFeeAmount', item.warehouseStorageEvidenceJson
      ? '按资方货权期间分段取价，详见仓储费分段明细。'
      : `${w} ÷ 1000 × ${text(item.storageFeeRate)} × ${text(item.extraStorageDays)}天 = ${amount(item.storageFeeAmount)}`)
    add('装卸费（说明）', 'handlingFeeAmount', `${w} ÷ 1000 × ${text(item.handlingFeeRate)} = ${amount(item.handlingFeeAmount)}；万翔基础结算价已含，不重复增加`)
    add('扫码费', 'codeScanFeeAmount', Number((calculation && calculation.includeCodeScanFee) || 0) === 1 ? `费率${text(item.scanFeeRate)}，单位${text(item.scanFeeUnit)}；BOX按来源合并结算箱数${text(settlementBoxes)}×费率，否则按计费重量${w}/1000×费率；仓库未启用/不适用规则为0，结果${amount(item.codeScanFeeAmount)}` : '本次未勾选扫码费，不计算')
    add('印花税', 'stampTaxAmount', `${w} × ${p} × 0.0006 = ${amount(item.stampTaxAmount)}（万翔适用，分组分摊尾差）`)
    add('保证金/预付款', 'depositAmount', rule === 'YUEXIU' ? `采购基数${text(item.principalBasisAmount)} ×${primaryDepositPercent(item)} = ${amount(item.depositAmount)}` : `装箱${text(item.packingTotalWeight)}KG × 基础价${base}，货值舍入后×25%再舍入，×结算${text(settlementBoxes)}箱/${text(item.packingTotalBoxes)}箱；基数缺失时采用${w}×${base}×25%；结果${text(item.depositAmount)}`)
    add('补税点费用', 'taxAdjustAmount', `万翔适用：计费重量${w}×结算价${text(item.settlementUnitPrice)}＋仓储${amount(item.storageFeeAmount)}＋扫码${amount(item.codeScanFeeAmount)}－${w}×[采购价${p}＋资金单价(${text(item.capitalUnitRate)}/360×${text(item.taxChargeDays)}天×${p}×75%)]；计税差额${text(item.taxableDiff)}，正差额×(1.082152/1.048552－1)，再分摊汇总尾差。结果${amount(item.taxAdjustAmount)}`)
    add('毛重费用', 'grossWeightFeeAmount', `万翔适用：[分摊毛重差${text(item.grossDiffWeight)}KG/1000×仓储费率${text(item.storageFeeRate)}×${text(item.grossFeeDays)}天＋毛重差/1000×装卸费率${text(item.handlingFeeRate)}]×1.082152/1.048552；舍入后${amount(item.grossWeightFeeAmount)}`)
    add('其他费用', 'otherFeeAmount', `保存的其他费用${amount(item.otherFeeAmount)}`)
    const expected = rule === 'WANXIANG'
      ? `${amount(item.costAmount)}＋${amount(item.storageFeeAmount)}＋${amount(item.codeScanFeeAmount)}＋${amount(item.stampTaxAmount)}－${text(item.depositAmount)}＋${text(item.taxAdjustAmount)}＋${text(item.grossWeightFeeAmount)}＋${amount(item.otherFeeAmount)}`
      : `${amount(item.confirmedPrincipalAmount)}＋${amount(item.interestAmount)}＋${amount(item.storageFeeAmount)}＋${amount(item.otherFeeAmount)}`
    add('本行预计应付', 'expectedPaymentAmount', `${expected}，按整单分摊尾差后${amount(item.expectedPaymentAmount)}；` + partialExpectedRule(rule))
  })
  return items.some(chaoyueBasis) || rule === 'WANXIANG' || rule === 'YUEXIU' ? rows : rows.filter(row => ['采购单价', '产品二融单价', '系统还本'].includes(row.name)).concat(saved.map(item => ({ lineNo: item.lineNo, productCode: item.productCode, productName: item.productName, confirmContractNo: item.confirmContractNo, name: '本行预计应付', originalAmount: item.expectedPaymentAmount, amount: item.expectedPaymentAmount, formula: '按保存的本行确认还本展示；整单应付按凭证/人工还本确认，不将本行理论货值作为整单应付' })))
}
