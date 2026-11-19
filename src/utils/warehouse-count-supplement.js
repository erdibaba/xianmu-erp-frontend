export function needsCountSupplementGross (row) {
  const count = Number(row.itemCount)
  return (row.grossBands || []).some(band => count >= Number(band.start) && (band.end == null || count <= Number(band.end)))
}

export function buildCountSupplementInputs (rows) {
  if (!rows.length || rows.length > 100) throw new Error('请填写要补录的品数，每次最多保存100条')
  return rows.map(row => {
    if (!/^[1-9]\d*$/.test(row.itemCount) || Number(row.itemCount) > 2147483647) {
      throw new Error(`柜号${row.containerNo}的计费品数必须为正整数`)
    }
    const input = { sourceId: row.sourceId, warehouseId: row.warehouseId, containerNo: row.containerNo, itemCount: Number(row.itemCount) }
    if (needsCountSupplementGross(row)) {
      const gross = row.grossWeightKg
      if (!/^\d+(\.\d{1,6})?$/.test(gross) || Number(gross) <= 0 || Number(gross) >= 100000000000000) {
        throw new Error(`请填写柜号${row.containerNo}的计费毛重（KG），大于0且最多6位小数`)
      }
      input.grossWeightKg = gross
    }
    return input
  })
}
