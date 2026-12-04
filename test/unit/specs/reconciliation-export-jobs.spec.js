import FeeReconciliation from '@/views/modules/erp/fee-reconciliation.vue'
import ExportJobs from '@/views/modules/erp/reconciliation-export-jobs.vue'

const profit = { id: 'profit', type: 'BATCH_PROFIT', status: 'DONE' }
const trial = { id: 'trial', type: 'PENDING_RECONCILIATION', status: 'RUNNING' }

it('temporarily hides trial export even for a user with that permission', () => {
  const admin = { isAuth: () => true }
  expect(FeeReconciliation.computed.canPendingExport.call(admin)).toBe(false)
  expect(FeeReconciliation.computed.canProfitExport.call(admin)).toBe(true)
})

it('keeps profit exports available without showing or polling hidden trial jobs', async () => {
  const $http = jest.fn(() => Promise.resolve({ data: { code: 0, jobs: [trial, profit], job: profit } }))
  $http.adornUrl = value => value
  $http.adornParams = () => ({})
  $http.adornData = value => value
  const vm = Object.assign(ExportJobs.data(), ExportJobs.methods, {
    $http,
    visible: true,
    profitAllowed: true,
    pendingAllowed: false,
    capturedFilters: { keyword: 'CK-TEST' }
  })
  Object.keys(ExportJobs.computed).forEach(name => {
    Object.defineProperty(vm, name, { get: () => ExportJobs.computed[name].call(vm) })
  })
  await vm.loadJobs()
  expect(vm.jobs).toEqual([profit])
  expect(vm.pollTimer).toBe(null)
  expect(vm.canSubmit).toBe(true)
  await vm.submit()
  expect($http.mock.calls[1][0].data).toEqual({ type: 'BATCH_PROFIT', range: 'CURRENT', keyword: 'CK-TEST' })
  $http.mockClear()
  vm.type = 'PENDING_RECONCILIATION'
  vm.settlementDate = '2026-12-04'
  await vm.submit()
  await vm.download(trial)
  expect($http).not.toHaveBeenCalled()
})
