import Board from '@/views/modules/erp/confirm-shipment-board.vue'
import fs from 'fs'
import path from 'path'

const deferred = () => {
  let finish
  const promise = new Promise(resolve => { finish = resolve })
  return { promise, resolve: finish }
}
const vm = () => {
  const result = Object.assign(Board.data(), {
    $message: { error: jest.fn() },
    $http: jest.fn()
  }, Board.methods)
  result.$http.adornUrl = p => p
  result.$http.adornParams = p => p
  return result
}

describe('confirmation shipment board', () => {
  it('shows the sales order customer immediately after the outbound batch number', () => {
    const template = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/confirm-shipment-board.vue'), 'utf8')
    expect(template).toMatch(/prop="batchNo" label="出库批次"[^\n]*\n\s*<el-table-column prop="secondaryPartnerName" label="二批商"/)
  })
  it('does not turn unknown profit or weight into zero', () => {
    expect(Board.methods.money(null)).toBe('待核算')
    expect(Board.methods.weight(null)).toBe('待核对')
    expect(Board.methods.money(0)).toBe('0.00')
  })
  it('places near-expiry before completed and progressively shows cards', () => {
    const page = vm()
    expect(page.sections.map(s => s.title)).toEqual(['期货-未入库', '已入库-未开始出货', '已入库-部分出货', '临期货品', '全部出完'])
    expect(page.sections.every(s => s.collapsed === false)).toBe(true)
    const s = page.sections[0]
    s.cards = Array.from({ length: 80 }, (_, id) => ({ id }))
    expect(page.visibleCards(s)).toHaveLength(40)
    page.showMore(s.key)
    expect(page.visibleCards(s)).toHaveLength(80)
  })
  it('includes expired and exactly 55-day stock, sorts by signed days, and leaves other sections alone', () => {
    const page = vm()
    page.expiryToday = '2026-12-04'
    const card = (confirmId, expiryDate, extra = {}) => Object.assign({ confirmId, expiryDate }, extra)
    page.sections[0].cards = [card(1, '2026-12-05')]
    page.sections[1].cards = [card(2, '2027-01-28'), card(3, '2026-11-30'), card(4, '2027-01-29'), card(5, '2026-11-31')]
    page.sections[2].cards = [card(6, '2026-12-04'), card(7, '2026-11-25'), card(8, '2026-12-05', { targetDone: true }), card(9, '2026-12-06', { waitingWithoutStock: true })]
    page.sections[4].cards = [card(10, '2026-11-25')]
    page.totals.confirmCount = 10
    const sections = () => Board.computed.displaySections.call(page)
    const near = () => sections()[3].cards.map(c => c.confirmId)
    expect(page.queryForm.nearExpiryDays).toBe(55)
    expect(near()).toEqual([7, 3, 6, 2])
    expect(sections()[1].cards.map(c => c.confirmId)).toEqual([2, 3, 4, 5])
    expect(page.totals.confirmCount).toBe(10)
    page.queryForm.nearExpiryDays = 0
    expect(near()).toEqual([7, 3, 6])
    page.queryForm.nearExpiryDays = undefined
    expect(near()).toEqual([7, 3, 6, 2])
    page.queryForm.nearExpiryDays = 56
    expect(near()).toEqual([7, 3, 6, 2, 4])
    page.loadSummary = jest.fn()
    page.resetQuery()
    expect(page.queryForm.nearExpiryDays).toBe(55)
    expect(page.expiryText(card(11, '2026-12-04'))).toBe('到期日 2026-12-04 · 0天')
    expect(page.expiryText(card(12, '2026-11-30'))).toBe('已过期 2026-11-30 · -4天')
    expect(page.expiryText(card(13, '2026-11-31'))).toBe('剩余效期待核对')
  })
  it('toggles every phase independently without changing its cards', () => {
    const page = vm()
    page.sections.forEach((section, index) => {
      section.cards = [{ confirmId: index + 1 }]
      page.toggleSection(section.key)
      expect(section.collapsed).toBe(true)
      expect(section.cards).toEqual([{ confirmId: index + 1 }])
      expect(page.sections.filter(item => item.collapsed).map(item => item.key)).toEqual([section.key])
      page.toggleSection(section.key)
      expect(section.collapsed).toBe(false)
      expect(page.sections.every(item => item.collapsed === false)).toBe(true)
    })
  })
  it('sends current confirmation ID with a batch request', async () => {
    const page = vm()
    page.detail.confirm = { confirmId: 7 }
    page.$http.mockReturnValue(Promise.resolve({ data: { code: 0, data: { batch: { batchId: 8 }, rows: [], totals: {} } } }))
    await page.openBatch({ batchId: 8 })
    expect(page.$http.mock.calls[0][0].params.confirmId).toBe(7)
  })
  it('ignores an older confirmation response after selecting a new card', async () => {
    const page = vm()
    const a = deferred(); const b = deferred()
    page.$http.mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise)
    const first = page.openConfirm({ confirmId: 1 })
    const second = page.openConfirm({ confirmId: 2 })
    b.resolve({ data: { code: 0, data: { confirm: { confirmId: 2 }, batches: [] } } })
    await second
    a.resolve({ data: { code: 0, data: { confirm: { confirmId: 1 }, batches: [] } } })
    await first
    expect(page.detail.confirm.confirmId).toBe(2)
  })
  it('clears old figures when reloading fails', async () => {
    const page = vm()
    page.totals = { confirmCount: 5 }
    page.$http.mockReturnValue(Promise.resolve({ data: { code: 500, msg: '失败' } }))
    await page.loadSummary()
    expect(page.totals).toEqual({})
    expect(page.sections.every(s => s.cards.length === 0)).toBe(true)
  })
})
