const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-return.vue'), 'utf8')
const component = compiler.parseComponent(source)
const page = new Function(component.script.content.replace('export default', 'return'))()
const m = page.methods
describe('sales return zero and fractional boxes', () => {
  it('compiles with a three-decimal zero-enabled box input', () => {
    expect(compiler.compile(component.template.content).errors).toEqual([])
    const input = component.template.content.match(/<el-input-number v-model="s.row.returnBoxes"[^>]+>/)[0]
    expect(input).toContain(':precision="3"')
    expect(input).toContain(':min="0"')
    expect(input).toContain(':step="0.001"')
  })
  it('keeps a true zero returnable limit instead of using the original shipped amount', () => {
    expect(m.quantityLimit({ returnableBoxes: 0, shippedBoxes: 10 }, 'returnableBoxes', 'shippedBoxes')).toBe(0)
    expect(m.quantityLimit({ returnableWeightKg: 0, shippedWeightKg: 100 }, 'returnableWeightKg', 'shippedWeightKg')).toBe(0)
  })
  it('preserves manually entered weight when boxes change to zero', () => {
    const row = { returnBoxes: 0, returnWeightKg: 4.54, shippedBoxes: 10, shippedWeightKg: 200 }
    m.boxesChanged.call(m, row)
    expect(row.returnWeightKg).toBe(4.54)
  })
  it('uses the current remaining weight, not original average, for fractional returns', () => {
    const row = { returnBoxes: 0.125, returnableBoxes: 0.5, returnableWeightKg: 9, shippedBoxes: 10, shippedWeightKg: 200 }
    m.boxesChanged.call(m, row)
    expect(row.returnWeightKg).toBe(2.25)
  })
  it('returns exact remaining weight for all remaining boxes', () => {
    const row = { returnBoxes: 0.5, returnableBoxes: 0.5, returnableWeightKg: 9.123, shippedBoxes: 10, shippedWeightKg: 200 }
    m.boxesChanged.call(m, row)
    expect(row.returnWeightKg).toBe(9.123)
  })
  it('supports older detail rows without calculated returnable fields', () => {
    expect(m.quantityLimit({ shippedBoxes: 0.125 }, 'returnableBoxes', 'shippedBoxes')).toBe(0.125)
    const row = { returnBoxes: 0.125, shippedBoxes: 0.125, shippedWeightKg: 2.5 }
    m.boxesChanged.call(m, row)
    expect(row.returnWeightKg).toBe(2.5)
  })
})
