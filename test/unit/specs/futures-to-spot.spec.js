import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import Conversion from '@/views/modules/erp/sale-futures-to-spot-dialog.vue'
import Sales from '@/views/modules/erp/sales-order.vue'

const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-futures-to-spot-dialog.vue'), 'utf8')
const listSource = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sales-order.vue'), 'utf8')
function vm () {
  const instance = new Vue({ data: Conversion.data, computed: Conversion.computed, methods: Conversion.methods })
  instance.$http = jest.fn()
  instance.$http.adornUrl = v => v
  instance.$http.adornParams = v => v
  instance.$http.adornData = v => v
  instance.$message = { success: jest.fn(), error: jest.fn() }
  instance.$confirm = jest.fn(() => Promise.resolve())
  return instance
}
const tick = () => new Promise(resolve => setImmediate(resolve))

describe('futures to spot conversion', () => {
  it('compiles the dialog and exposes the independent update-permission button only on futures rows', () => {
    expect(compiler.compile(compiler.parseComponent(source).template.content).errors).toEqual([])
    expect(listSource).toContain("isAuth('erp:tradeorder:update') && scope.row.saleType === 'FUTURES'")
    expect(listSource).toContain('$refs.futuresToSpotDialog.init(scope.row.id)')
    expect(source).toContain('height="560"')
    expect(source).toContain("height: '48px'")
    expect(source).not.toContain('max-height=')
  })
  it('loads exact server rows and inherits prices with no deposit or voucher transfer fields', async () => {
    const page = vm()
    page.$http.mockReturnValue(Promise.resolve({ data: { code: 0, context: { version: 'v1', orderNo: 'QH1', rows: [{ rowKey: 'ITEM:1', availableBoxes: 0, availableWeightKg: '6.060', salePriceKg: '20', includeCodeScanFee: 1, scanFeeManual: 1 }] } } }))
    page.init(1)
    await tick()
    expect(page.rows[0].transferBoxes).toBe(0)
    expect(page.rows[0].transferWeightKg).toBe(6.06)
    expect(page.rows[0].transferPriceKg).toBe(20)
    expect(page.rows[0].scanFeeChoice).toBe(null)
    expect(page.version).toBe('v1')
    page.$destroy()
  })
  it('discards responses from a previously opened order', async () => {
    const page = vm()
    let first
    page.$http.mockImplementationOnce(() => new Promise(resolve => { first = resolve }))
    page.$http.mockImplementationOnce(() => Promise.resolve({ data: { code: 0, context: { version: 'new', rows: [] } } }))
    page.init(1)
    page.init(2)
    await tick()
    first({ data: { code: 0, context: { version: 'old', rows: [{ rowKey: 'old' }] } } })
    await tick()
    expect(page.version).toBe('new')
    expect(page.saleOrderId).toBe(2)
    expect(page.rows).toEqual([])
    page.$destroy()
  })
  it('submits quantities with the server version and ignores double clicks', async () => {
    const page = vm()
    page.visible = true
    page.version = 'v1'
    page.saleOrderId = 10
    page.selected = [{ rowKey: 'ITEM:1', availableBoxes: 2, availableWeightKg: 20, transferBoxes: 1, transferWeightKg: 10, transferPriceKg: 20, includeCodeScanFee: 1, scanFeeChoice: 0 }]
    page.$http.mockReturnValue(Promise.resolve({ data: { code: 0, result: { saleOrderId: 20, orderNo: 'XH20', sourceDeleted: false } } }))
    const emit = jest.spyOn(page, '$emit')
    const first = page.submit()
    await page.submit()
    await first
    expect(page.$http).toHaveBeenCalledTimes(1)
    expect(page.$http.mock.calls[0][0].data).toEqual({ saleOrderId: 10, version: 'v1', items: [{ rowKey: 'ITEM:1', boxes: 1, weightKg: 10, salePriceKg: 20, includeCodeScanFee: 0 }] })
    expect(emit).toHaveBeenCalledWith('converted', 20)
    expect(page.saving).toBe(false)
    page.$destroy()
  })
  it('keeps the dialog open and clears saving on server rejection', async () => {
    const page = vm()
    page.visible = true
    page.version = 'v1'
    page.selected = [{ rowKey: 'ITEM:1', availableBoxes: 1, availableWeightKg: 10, transferBoxes: 1, transferWeightKg: 10, transferPriceKg: 20 }]
    page.$http.mockReturnValue(Promise.resolve({ data: { code: 500, msg: '库存已变化' } }))
    await page.submit()
    expect(page.visible).toBe(true)
    expect(page.$message.error).toHaveBeenCalledWith('库存已变化')
    expect(page.saving).toBe(false)
    page.$destroy()
  })
  it('sends automatic detection when the new choice is cleared, ignoring the inherited value', async () => {
    const page = vm()
    page.visible = true
    page.saleOrderId = 10
    page.version = 'v1'
    page.selected = [{ rowKey: 'ITEM:1', availableBoxes: 22, availableWeightKg: 220, transferBoxes: 22, transferWeightKg: 220, transferPriceKg: 20, includeCodeScanFee: 0, scanFeeChoice: '' }]
    page.$http.mockReturnValue(Promise.resolve({ data: { code: 0, result: {} } }))
    await page.submit()
    expect(page.$http.mock.calls[0][0].data.items[0].includeCodeScanFee).toBe(null)
    page.$destroy()
  })
  it('refreshes the list and opens the resulting spot order for manual attachment and deposit maintenance', () => {
    const page = { getDataList: jest.fn(), editHandle: jest.fn() }
    Sales.methods.futuresToSpotCompleted.call(page, 99)
    expect(page.getDataList).toHaveBeenCalledTimes(1)
    expect(page.editHandle).toHaveBeenCalledWith(99)
  })
})
