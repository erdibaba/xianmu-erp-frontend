import Dialog from '@/views/modules/erp/sale-order-dialog.vue'

const stock = [
  [0, 0.001], [0, 0.001], [1.394, 0.979], [0.145, 2.199],
  [0.073, 1.099], [0.291, 4.398], [0.024, 0.366], [0.073, 1.099],
  [0.218, 3.298], [0.073, 1.099], [0.073, 1.099], [0.145, 2.199],
  [0.121, 1.832], [0.097, 1.466], [0.049, 0.733], [0.073, 1.099],
  [0.121, 1.832], [0.049, 0.733], [0.097, 1.466], [0.073, 1.099],
  [0.145, 2.199], [0.291, 4.398], [0.049, 0.735], [0.048, 1.183]
]

function context (quantities, target) {
  return Object.assign({}, Dialog.methods, {
    spotPricingDetailRows: quantities.map(([boxes, weight]) => ({
      availableBoxes: boxes,
      availableWeightKg: weight,
      estimatedUnitWeightKg: boxes > 0 ? Number((weight / boxes).toFixed(4)) : 0,
      boxes,
      contractQuantityKg: weight,
      _weightEdited: true
    })),
    spotPricingForm: { expectedWeightKg: target },
    reconcilePricingScan: jest.fn(),
    $message: { warning: jest.fn(), error: jest.fn() }
  })
}

function selectedWeight (vm) {
  return Number(vm.spotPricingDetailRows.reduce((sum, row) => sum + row.contractQuantityKg, 0).toFixed(3))
}

describe('spot weight to boxes uses the same available stock precision', () => {
  it('opens pricing with the exact sum of returned lots rather than rounded per-box weights', () => {
    const vm = context(stock, 0)
    vm.spotLotSelectable = () => true
    vm.existingSpotSalePrice = () => null
    vm.refreshSpotAutoPricing = jest.fn()
    vm.openSpotPricingForCandidates(stock.map(([boxes, weight]) => ({
      contract: {},
      lot: { productId: 92, productCode: '24523', availableBoxes: boxes, availableWeightKg: weight }
    })))
    expect(vm.spotPricingForm.expectedWeightKg).toBe(36.612)
    expect(vm.spotPricingForm.selectedBoxes).toBe(3.722)
    vm.convertSpotWeightToBoxes()
    expect(selectedWeight(vm)).toBe(36.612)
    expect(vm.$message.warning).not.toHaveBeenCalled()
  })

  it('keeps all 3.722 boxes and 36.612KG without a false 0.03KG remainder', () => {
    const vm = context(stock, 36.612)
    vm.convertSpotWeightToBoxes()
    expect(vm.spotPricingForm.selectedBoxes).toBe(3.722)
    expect(selectedWeight(vm)).toBe(36.612)
    expect(vm.spotPricingDetailRows.map(row => row.contractQuantityKg)).toEqual(stock.map(row => row[1]))
    expect(vm.$message.warning).not.toHaveBeenCalled()
    expect(vm.spotPricingDetailRows.every(row => row._weightEdited === false)).toBe(true)
    vm.convertSpotWeightToBoxes()
    expect(selectedWeight(vm)).toBe(36.612)
    expect(vm.$message.warning).not.toHaveBeenCalled()
  })

  it('takes full-lot weight directly even when a rounded unit weight disagrees', () => {
    const vm = context([[97, 2005.84]], 2005.84)
    vm.spotPricingDetailRows[0].estimatedUnitWeightKg = 20.6788
    vm.convertSpotWeightToBoxes()
    expect(vm.spotPricingDetailRows[0].boxes).toBe(97)
    expect(selectedWeight(vm)).toBe(2005.84)
    expect(vm.$message.warning).not.toHaveBeenCalled()
  })

  it('keeps the requested partial weight and rounds only the proportional box count', () => {
    const vm = context([[0.007, 0.123], [1, 10]], 0.1)
    vm.spotPricingDetailRows[0].estimatedUnitWeightKg = 18
    vm.convertSpotWeightToBoxes()
    expect(vm.spotPricingDetailRows[0]).toMatchObject({ boxes: 0.006, contractQuantityKg: 0.1 })
    expect(vm.spotPricingDetailRows[1]).toMatchObject({ boxes: 0, contractQuantityKg: 0 })
    expect(selectedWeight(vm)).toBe(0.1)
    expect(vm.$message.warning).not.toHaveBeenCalled()
  })

  it('supports zero-box positive weight and does not lose gram-level stock', () => {
    const vm = context([[0, 0.003], [1, 10]], 0.002)
    vm.convertSpotWeightToBoxes()
    expect(vm.spotPricingDetailRows[0]).toMatchObject({ boxes: 0, contractQuantityKg: 0.002 })
    expect(selectedWeight(vm)).toBe(0.002)
    expect(vm.spotPricingForm.selectedBoxes).toBe(0)
    expect(vm.$message.warning).not.toHaveBeenCalled()
  })

  it('does not assign floating point dust to later lots at an exact boundary', () => {
    const vm = context([[1, 0.1], [1, 0.2], [1, 0.4]], 0.3)
    vm.convertSpotWeightToBoxes()
    expect(vm.spotPricingDetailRows.map(row => row.boxes)).toEqual([1, 1, 0])
    expect(selectedWeight(vm)).toBe(0.3)
  })

  it('still warns about a genuine shortage without inventing stock or extra boxes', () => {
    const vm = context(stock, 36.63)
    vm.convertSpotWeightToBoxes()
    expect(selectedWeight(vm)).toBe(36.612)
    expect(vm.spotPricingForm.selectedBoxes).toBe(3.722)
    expect(vm.$message.warning).toHaveBeenCalledWith(expect.stringContaining('0.02KG'))
  })

  it('skips zero-weight lots and clears earlier selections after the target is met', () => {
    const vm = context([[5, 0], [2, 10], [1, 20]], 5)
    vm.convertSpotWeightToBoxes()
    expect(vm.spotPricingDetailRows.map(row => row.boxes)).toEqual([0, 1, 0])
    expect(selectedWeight(vm)).toBe(5)
    expect(vm.reconcilePricingScan).toHaveBeenCalled()
  })

  it('rejects an empty or zero target without changing selections', () => {
    const vm = context([[1, 10]], 0)
    vm.convertSpotWeightToBoxes()
    expect(vm.$message.error).toHaveBeenCalled()
    expect(vm.spotPricingDetailRows[0].contractQuantityKg).toBe(10)
  })

  it('does not reintroduce two-place rounding when changing boxes in selected stock', () => {
    const vm = context([[0.145, 2.199]], 2.199)
    vm.rebuildSpotProductSummary = jest.fn()
    const row = vm.spotPricingDetailRows[0]
    vm.spotAllocationBoxesChange(row)
    expect(row.contractQuantityKg).toBe(2.199)
    row.boxes = 0.073
    vm.spotAllocationBoxesChange(row)
    expect(row.contractQuantityKg).toBe(1.107)
    expect(vm.rebuildSpotProductSummary).toHaveBeenCalledTimes(2)
  })
})
