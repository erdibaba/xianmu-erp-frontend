export function shoufaPriceHasValue (value) {
  return value !== null && value !== undefined && String(value).trim() !== ''
}

export function prepareShoufaPrice (row) {
  const result = Object.assign({}, row)
  const hasPrice = shoufaPriceHasValue(result.actualShoufaPrice)
  // Keep old positive manual requests compatible, while treating null/zero defaults as automatic.
  result.actualShoufaPriceEdited = result.actualShoufaPriceEdited == null
    ? hasPrice && Number(result.actualShoufaPrice) !== 0
    : result.actualShoufaPriceEdited === true
  if (!hasPrice || (!result.actualShoufaPriceEdited && Number(result.actualShoufaPrice) === 0)) {
    result.actualShoufaPrice = undefined
  }
  return result
}
