let draftKey = 0

export function outboundReceiptRowKey (row) {
  if (Number(row.id) > 0) return `saved-${row.id}`
  if (!row._receiptRowKey) row._receiptRowKey = `receipt-draft-${++draftKey}`
  return row._receiptRowKey
}

export function outboundReceiptPlanError (plans, batchId) {
  if (!Array.isArray(plans) || !plans.length) return '当前批次没有出库计划，未修改现有明细'
  const ids = new Set()
  for (let index = 0; index < plans.length; index++) {
    const plan = plans[index]
    if (!plan || !Number.isFinite(Number(plan.id)) || Number(plan.id) <= 0 ||
        !Number.isFinite(Number(plan.productId)) || Number(plan.productId) <= 0 || ids.has(String(plan.id)) ||
        (plan.batchId != null && String(plan.batchId) !== String(batchId))) {
      return `第${index + 1}行出库计划的产品或对应关系无效，请刷新核对后重试`
    }
    ids.add(String(plan.id))
    for (const field of ['plannedBoxes', 'plannedWeight']) {
      const value = plan[field]
      if (value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0) {
        return `第${index + 1}行出库计划的箱数或重量无效，未修改现有明细`
      }
    }
  }
  return ''
}
