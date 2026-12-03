function weightCents (value) {
  if (value == null || String(value).trim() === '') return null
  const amount = Number(value)
  return Number.isFinite(amount) && amount >= 0
    ? Math.round((amount + Number.EPSILON * Math.max(1, amount)) * 100)
    : null
}

export function formatPackingBatchWeight (value) {
  const cents = weightCents(value)
  return cents === null ? '—' : (cents / 100).toFixed(2)
}

export function packingBatchWeightWarning (item) {
  const batches = item.batchList || []
  const productCents = weightCents(item.totalWeight)
  if (productCents === null || !batches.length) return ''
  let batchCents = 0
  for (const batch of batches) {
    const cents = weightCents(batch.weight)
    // A positive-box row without weight still uses the existing server-side allocation.
    if (Number(batch.boxCount) > 0 && (cents === null || (cents === 0 && productCents > 0))) return ''
    batchCents += cents || 0
  }
  if (productCents === batchCents) return ''
  const code = item.productCode || '未选产品'
  const factory = item.factoryNo ? ' / ' + item.factoryNo : ''
  return `${code}${factory}：产品总重 ${(productCents / 100).toFixed(2)} KG，分效期合计 ${(batchCents / 100).toFixed(2)} KG，相差 ${(Math.abs(productCents - batchCents) / 100).toFixed(2)} KG`
}
