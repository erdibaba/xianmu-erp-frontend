import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import ElementUI from 'element-ui'
import Loan from '@/views/modules/erp/funder-loan.vue'
import Fee from '@/views/modules/erp/fee-reconciliation.vue'
import { prepareShoufaPrice } from '@/utils/shoufa-redemption-price'

Vue.use(ElementUI)
const compiler = require('vue-template-compiler')

function priceColumn (file) {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp', file), 'utf8')
  const marker = source.indexOf('label="实际首发赎单价"')
  const start = source.lastIndexOf('<el-table-column', marker)
  return source.slice(start, source.indexOf('</el-table-column>', marker) + '</el-table-column>'.length)
}
function mountPrice (file, row) {
  const compiled = compiler.compileToFunctions('<el-table :data="rows">' + priceColumn(file) + '</el-table>')
  return new Vue({
    data: () => ({ rows: [prepareShoufaPrice(row)], partialSecondaryType: 'SHOUFA', shoufaReconciliation: true, reconciliationEditable: true }),
    methods: {
      partialShoufaPriceChanged: Loan.methods.partialShoufaPriceChanged,
      shoufaPriceChanged: Fee.methods.shoufaPriceChanged,
      secondarySnapshot: () => ({ rule: 'SHOUFA' }),
      recalculate: jest.fn()
    },
    render: compiled.render,
    staticRenderFns: compiled.staticRenderFns
  }).$mount()
}
async function changeInput (vm, value) {
  const input = vm.$el.querySelector('input')
  input.value = value
  input.dispatchEvent(new window.Event('input', { bubbles: true }))
  input.dispatchEvent(new window.Event('change', { bubbles: true }))
  await Vue.nextTick()
}

describe('Shoufa redemption automatic and manual prices', () => {
  it('normalizes null and widget-generated zero defaults without mutating the server row', () => {
    for (const actualShoufaPrice of [null, undefined, '', 0]) {
      const row = { actualShoufaPrice, actualShoufaPriceEdited: null }
      expect(prepareShoufaPrice(row)).toEqual({ actualShoufaPrice: undefined, actualShoufaPriceEdited: false })
      expect(row.actualShoufaPriceEdited).toBeNull()
    }
  })
  it('keeps explicit manual zero for validation and preserves legacy nonzero manual values', () => {
    expect(prepareShoufaPrice({ actualShoufaPrice: 0, actualShoufaPriceEdited: true }).actualShoufaPriceEdited).toBe(true)
    expect(prepareShoufaPrice({ actualShoufaPrice: 86 }).actualShoufaPriceEdited).toBe(true)
    expect(prepareShoufaPrice({ actualShoufaPrice: -1 }).actualShoufaPriceEdited).toBe(true)
    expect(prepareShoufaPrice({ actualShoufaPrice: 85, actualShoufaPriceEdited: false }).actualShoufaPriceEdited).toBe(false)
  })
  it('mounts both real price columns without turning a blank default into zero', async () => {
    for (const file of ['funder-loan.vue', 'fee-reconciliation.vue']) {
      const vm = mountPrice(file, { settlementBoxes: 4, actualShoufaPrice: null, actualShoufaPriceEdited: null })
      await Vue.nextTick()
      expect(vm.$el.querySelector('input').value).toBe('')
      expect(vm.$el.querySelector('input').placeholder).toBe('默认自动测算')
      expect(vm.rows[0].actualShoufaPrice).toBeUndefined()
      expect(vm.rows[0].actualShoufaPriceEdited).toBe(false)
      vm.$destroy()
    }
  })
  it('marks only user entries manual and restores automatic calculation when cleared', async () => {
    for (const file of ['funder-loan.vue', 'fee-reconciliation.vue']) {
      const vm = mountPrice(file, { settlementBoxes: 4, actualShoufaPrice: null })
      await Vue.nextTick()
      await changeInput(vm, '86.1234')
      expect(vm.rows[0].actualShoufaPrice).toBe(86.1234)
      expect(vm.rows[0].actualShoufaPriceEdited).toBe(true)
      await changeInput(vm, '')
      expect(vm.rows[0].actualShoufaPrice).toBeUndefined()
      expect(vm.rows[0].actualShoufaPriceEdited).toBe(false)
      await changeInput(vm, '0')
      expect(vm.rows[0].actualShoufaPrice).toBe(0)
      expect(vm.rows[0].actualShoufaPriceEdited).toBe(true)
      vm.$destroy()
    }
  })
  it('submits an explicit automatic flag after a default zero from an older server', () => {
    const selected = { actualShoufaPrice: 0, actualShoufaPriceEdited: null, settlementBoxes: '4' }
    const payload = Loan.methods.buildPartialRedemptionRequest.call({ partialRedemptionForm: {}, partialLoan: { id: 1 }, partialSelectedItems: [selected] })
    expect(JSON.parse(JSON.stringify(payload)).itemList[0]).toEqual({ actualShoufaPriceEdited: false, settlementBoxes: '4' })
    expect(selected.actualShoufaPrice).toBe(0)
  })
  it('loads null-valued redemption candidates as automatic before mounting inputs', async () => {
    const vm = new Vue({ data: Loan.data, methods: Loan.methods })
    vm.partialLoan = { id: 1 }
    vm.$http = jest.fn(request => Promise.resolve({ data: {
      code: 0,
      list: request.url.indexOf('/candidates/') >= 0
        ? [{ averageWeightBilling: true, redeemableBoxes: 4, redeemableWeightKg: 82.54, actualShoufaPrice: null, actualShoufaPriceEdited: null }]
        : []
    } }))
    vm.$http.adornUrl = value => value
    vm.$http.adornParams = value => value
    vm.$message = { error: jest.fn() }
    await vm.loadPartialRedemptionData()
    expect(vm.partialCandidateList[0].actualShoufaPrice).toBeUndefined()
    expect(vm.partialCandidateList[0].actualShoufaPriceEdited).toBe(false)
    expect(vm.partialCandidateList[0].settlementBoxes).toBe('4')
    expect(vm.$message.error).not.toHaveBeenCalled()
    vm.$destroy()
  })
  it('does not show a unit-price input when settlement boxes are zero', async () => {
    for (const file of ['funder-loan.vue', 'fee-reconciliation.vue']) {
      const vm = mountPrice(file, { settlementBoxes: 0, actualShoufaPrice: null })
      await Vue.nextTick()
      expect(vm.$el.querySelector('input')).toBeNull()
      vm.$destroy()
    }
  })
})
