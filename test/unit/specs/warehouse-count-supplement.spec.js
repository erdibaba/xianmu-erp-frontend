import { buildCountSupplementInputs, needsCountSupplementGross } from '../../../src/utils/warehouse-count-supplement'

const base = { sourceId: 0, warehouseId: 8, containerNo: 'MNBU4572991', itemCount: '2', referenceProductCount: 3 }

describe('historical warehouse item count supplement', () => {
  it('saves the explicitly entered count, not the displayed count', () => {
    expect(buildCountSupplementInputs([base, { ...base, sourceId: 26, itemCount: '1' }])).toEqual([
      { sourceId: 0, warehouseId: 8, containerNo: 'MNBU4572991', itemCount: 2 },
      { sourceId: 26, warehouseId: 8, containerNo: 'MNBU4572991', itemCount: 1 }
    ])
  })

  it('requires gross weight only in configured nonzero gross-ton bands', () => {
    const grossBands = [{ start: 2, end: 2 }, { start: 5, end: null }]
    expect(needsCountSupplementGross({ ...base, itemCount: '1', grossBands })).toBe(false)
    expect(needsCountSupplementGross({ ...base, itemCount: '2', grossBands })).toBe(true)
    expect(needsCountSupplementGross({ ...base, itemCount: '5', grossBands })).toBe(true)
    expect(() => buildCountSupplementInputs([{ ...base, grossBands, grossWeightKg: '' }])).toThrow(/计费毛重/)
    expect(buildCountSupplementInputs([{ ...base, grossBands, grossWeightKg: '25.123456' }])[0].grossWeightKg).toBe('25.123456')
  })

  it('rejects blank and non-integer counts and caps each save', () => {
    ['', '0', '-1', '1.5', '2147483648'].forEach(itemCount => {
      expect(() => buildCountSupplementInputs([{ ...base, itemCount }])).toThrow(/正整数/)
    })
    expect(() => buildCountSupplementInputs(Array(101).fill(base))).toThrow(/100条/)
  })
})
