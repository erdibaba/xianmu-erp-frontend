import Vue from 'vue'
import Batch from '@/views/modules/erp/sale-outbound-batch-dialog.vue'

const row = (ownershipName, remainingBoxes, remainingWeight, selected) => ({
  ownershipName,
  remainingBoxes,
  remainingWeight,
  _selected: selected,
  plannedBoxes: 1,
  plannedWeight: 24.15,
  batchSalePrice: 69.25,
  batchPriceManual: true,
  includeCodeScanFee: 0
})

test('selects and clears only current ownership with a positive box or weight remainder', () => {
  const vm = new Vue(Batch)
  vm.form.ownershipName = '鲜牧'
  vm.candidates = [
    row('鲜牧', 3, 70, true),
    row('鲜牧', 0, 1.427, false),
    row('鲜牧', 0, 0, false),
    row('鲜食', 2, 40, false)
  ]
  const original = vm.candidates.map(item => ({ ...item, _selected: false }))
  expect(vm.allCandidatesSelected).toBe(false)
  vm.toggleAllCandidates()
  expect(vm.candidates.map(item => item._selected)).toEqual([true, true, false, false])
  expect(vm.allCandidatesSelected).toBe(true)
  vm.toggleAllCandidates()
  expect(vm.candidates.map(item => item._selected)).toEqual([false, false, false, false])
  expect(vm.candidates).toEqual(original)
  vm.$destroy()
})

test('has no selectable rows until an eligible ownership is chosen', () => {
  const vm = new Vue(Batch)
  vm.candidates = [row('鲜牧', 0, 0, false), row('鲜食', 2, 20, false)]
  expect(vm.selectableCandidates).toHaveLength(0)
  vm.form.ownershipName = '鲜牧'
  expect(vm.selectableCandidates).toHaveLength(0)
  expect(vm.allCandidatesSelected).toBe(false)
  vm.toggleAllCandidates()
  expect(vm.candidates.map(item => item._selected)).toEqual([false, false])
  vm.form.ownershipName = '鲜食'
  vm.ownershipChange()
  vm.toggleAllCandidates()
  expect(vm.candidates.map(item => item._selected)).toEqual([false, true])
  vm.$destroy()
})
