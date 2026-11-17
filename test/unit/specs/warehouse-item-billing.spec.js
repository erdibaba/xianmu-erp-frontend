import Vue from 'vue'
import Counts from '@/views/modules/erp/warehouse-item-counts.vue'
import Editor from '@/views/modules/erp/warehouse-item-fee-editor.vue'
import fs from 'fs'
import path from 'path'
import * as compiler from 'vue-template-compiler'

const stock = (warehouseId, containerNo = 'BOX-A') => ({ warehouseId, containerNo })
const http = response => {
  const fn = jest.fn(response || (request => Promise.resolve({ data: { code: 0, list: request.params.warehouseIds.split(',').map(id => ({ warehouseId: Number(id), warehouseName: '仓库' + id, required: Number(id) === 26 })) } })))
  fn.adornUrl = value => value
  fn.adornParams = value => value
  Vue.prototype.$http = fn
  Vue.prototype.$message = { error: jest.fn() }
  return fn
}
const create = (rows, extra = {}) => new (Vue.extend(Counts))({ propsData: { rows, date: '2026-11-17', ...extra } })

describe('warehouse manual item counts', () => {
  beforeEach(() => http())
  it('shows one input per warehouse/container, not per product or production date', async () => {
    const vm = create([stock(26), stock(26), stock(26, 'BOX-B'), stock(27)])
    await vm.pending
    expect(vm.groups.length).toBe(3)
    expect(vm.requiredRows.length).toBe(2)
    vm.change(vm.requiredRows[0], '12')
    vm.change(vm.requiredRows[1], '2')
    expect(await vm.validate()).toBe(true)
    expect(vm.payload()).toEqual([{ warehouseId: 26, containerNo: 'BOX-A', itemCount: 12 }, { warehouseId: 26, containerNo: 'BOX-B', itemCount: 2 }])
    vm.$destroy()
  })
  it('keeps legacy warehouses optional and never fills SKU counts', async () => {
    const vm = create([stock(27)])
    await vm.pending
    expect(await vm.validate()).toBe(true)
    expect(vm.payload()).toEqual([])
    expect(vm.values).toEqual({})
    vm.$destroy()
  })
  it('rejects blank, zero, fractional, negative and oversized counts', async () => {
    const vm = create([stock(26)])
    await vm.pending
    for (const count of ['', '0', '1.5', '-1', '2147483648']) {
      vm.change(vm.requiredRows[0], count)
      expect(await vm.validate()).toBe(false)
    }
    vm.change(vm.requiredRows[0], '10')
    expect(await vm.validate()).toBe(true)
    vm.$destroy()
  })
  it('loads existing saved counts without applying them to another warehouse', async () => {
    const vm = create([stock(26), stock(27)], { value: [{ ...stock(26), itemCount: 12 }] })
    await vm.pending
    expect(vm.payload()[0].itemCount).toBe(12)
    vm.warehouseId = 28
    await Vue.nextTick()
    await vm.pending
    expect(vm.payload()).toEqual([])
    vm.$destroy()
  })
  it('does not treat failed mode requests as legacy', async () => {
    http(() => Promise.reject(new Error('请求失败')))
    const vm = create([stock(26)])
    await vm.pending
    expect(await vm.validate()).toBe(false)
    expect(vm.error).toBe('请求失败')
    vm.$destroy()
  })
  it('ignores old responses when warehouse or date changes', async () => {
    let oldResolve
    http(request => request.params.warehouseIds === '26' ? new Promise(resolve => { oldResolve = resolve }) : Promise.resolve({ data: { code: 0, list: [{ warehouseId: 27, required: false }] } }))
    const vm = create([stock(26)])
    const old = vm.pending
    vm.rows = [stock(27)]
    await Vue.nextTick()
    await vm.pending
    oldResolve({ data: { code: 0, list: [{ warehouseId: 26, required: true }] } })
    await old
    expect(vm.requiredRows).toEqual([])
    expect(vm.modes[26]).toBeUndefined()
    vm.$destroy()
  })
  it('clears values when starting a new operation', async () => {
    const vm = create([stock(26)], { value: [{ ...stock(26), itemCount: 12 }] })
    await vm.pending
    vm.value = []
    await Vue.nextTick()
    expect(await vm.validate()).toBe(false)
    vm.$destroy()
  })
  it('uses the selected destination warehouse for transfers and redemptions', async () => {
    const vm = create([{ warehouseId: 27, targetWarehouseId: 26, containerNo: 'BOX-A' }], { warehouseField: 'targetWarehouseId' })
    await vm.pending
    expect(vm.requiredRows[0].warehouseId).toBe(26)
    vm.$destroy()
  })
})

describe('warehouse item-tier maintenance', () => {
  const createEditor = () => new (Vue.extend(Editor))({ propsData: { rate: { frozenStorageMode: 'LEGACY', chilledStorageMode: 'ITEM_COUNT', colorFeeMode: 'LEGACY', itemFeeTierList: [] } } })
  it('requires actual configured bands, never seeds quotation data', () => {
    const vm = createEditor()
    expect(vm.validate()).toContain('请维护')
    vm.add('CHILLED_STORAGE')
    expect(vm.rate.itemFeeTierList[0].feeAmount).toBe('')
    vm.$destroy()
  })
  it('accepts explicit inclusive boundaries and a blank unlimited end', () => {
    const vm = createEditor()
    vm.rate.itemFeeTierList = [{ feeType: 'CHILLED_STORAGE', rangeStart: '1', rangeEnd: '10', feeAmount: '3.3' }, { feeType: 'CHILLED_STORAGE', rangeStart: '11', rangeEnd: '', feeAmount: '3.5' }]
    expect(vm.validate()).toBe('')
    expect(vm.payload()[1]).toEqual({ feeType: 'CHILLED_STORAGE', rangeStart: 11, rangeEnd: null, feeAmount: 3.5 })
    vm.rate.itemFeeTierList[1].rangeStart = '10'
    expect(vm.validate()).toContain('重叠')
    vm.$destroy()
  })
  it('does not interpret missing prices or fractional item counts as zero or integers', () => {
    const vm = createEditor()
    vm.rate.itemFeeTierList = [{ feeType: 'CHILLED_STORAGE', rangeStart: '1.5', rangeEnd: '', feeAmount: '0' }]
    expect(vm.validate()).toContain('正整数')
    vm.rate.itemFeeTierList[0].rangeStart = '1'
    vm.rate.itemFeeTierList[0].feeAmount = ''
    expect(vm.validate()).toContain('非负金额')
    vm.rate.itemFeeTierList[0].feeAmount = '0'
    expect(vm.validate()).toBe('')
    vm.rate.itemFeeTierList[0].feeAmount = '3.333'
    expect(vm.validate()).toContain('2位小数')
    vm.$destroy()
  })
})

describe('five business entry points', () => {
  ;['warehouse-item-counts', 'warehouse-item-fee-editor', 'warehouse-fee-rate-dialog', 'inbound-order-dialog', 'stock-adjustment', 'spot-financing', 'funder-loan'].forEach(file => {
    it(`${file} template compiles`, () => {
      const source = fs.readFileSync(path.resolve(__dirname, `../../../src/views/modules/erp/${file}.vue`), 'utf8')
      expect(compiler.compile(compiler.parseComponent(source).template.content).errors).toEqual([])
    })
  })
  it('all four forms retain warehouse count data in their existing submissions', () => {
    for (const file of ['inbound-order-dialog', 'stock-adjustment', 'spot-financing', 'funder-loan']) {
      const source = fs.readFileSync(path.resolve(__dirname, `../../../src/views/modules/erp/${file}.vue`), 'utf8')
      expect(source).toContain('<warehouse-item-counts')
      expect(source).toContain('warehouseBillingCounts')
      expect(source).toContain('Counts.validate()')
    }
  })
})
