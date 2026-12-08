import Vue from 'vue'
import Breakdown from '@/views/modules/erp/expected-payment-breakdown.vue'

const result = { total: 100, items: [{ label: '货值／应付本金', amount: 100, included: true }] }

function dialog () {
  const vm = new Vue(Breakdown)
  vm.$http = jest.fn(() => Promise.resolve({ data: { code: 0, expectedPaymentBreakdown: result } }))
  vm.$http.adornUrl = value => value
  vm.$http.adornParams = value => value
  return vm
}

test('opens the same list estimate without triggering another calculation', async () => {
  const vm = dialog()
  await vm.open({ batchNo: 'CK-1' }, { date: '2026-12-08', breakdown: result })
  expect(vm.source).toBe('列表试算')
  expect(vm.date).toBe('2026-12-08')
  expect(vm.breakdown).toEqual(result)
  expect(vm.$http).not.toHaveBeenCalled()
  vm.$destroy()
})

test('fetches the saved snapshot through the existing read-only endpoint', async () => {
  const vm = dialog()
  await vm.open({ batchNo: 'CK-2', settlementId: '12', settlementDate: '2026-12-07 00:00:00' })
  expect(vm.$http).toHaveBeenCalledWith({
    url: '/erp/funder-finance/fee-reconciliation/info',
    method: 'get',
    params: { settlementId: '12' }
  })
  expect(vm.source).toBe('已保存对账')
  expect(vm.date).toBe('2026-12-07')
  expect(vm.breakdown).toEqual(result)
  vm.$destroy()
})

test('does not display an earlier snapshot after opening a different batch', async () => {
  const vm = dialog()
  let finish
  vm.$http.mockImplementation(() => new Promise(resolve => { finish = resolve }))
  const previous = vm.open({ batchNo: 'CK-2', settlementId: '12' })
  await vm.open({ batchNo: 'CK-3' }, { breakdown: { total: 0, items: [] } })
  finish({ data: { code: 0, expectedPaymentBreakdown: result } })
  await previous
  expect(vm.batchNo).toBe('CK-3')
  expect(vm.breakdown.total).toBe(0)
  expect(vm.loading).toBe(false)
  vm.$destroy()
})
