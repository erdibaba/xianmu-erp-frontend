import Fee from '@/views/modules/erp/fee-reconciliation.vue'
import Sale from '@/views/modules/erp/sale-order-dialog.vue'
import { chaoyueRules } from '@/utils/chaoyue-billing'
import { statementFiles } from '@/utils/funder-statement-files'
import fs from 'fs'
import path from 'path'

const read = name => fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp', name), 'utf8')
const response = settlement => ({ data: { code: 0, settlement } })
const saved = (extra = {}) => Object.assign({
  id: 17,
  outboundBatchId: 40,
  workflowStatus: 1,
  settlementDate: '2026-11-04',
  reconciliationActionEnabled: true,
  settlementDateLocked: false,
  includeCodeScanFee: 0,
  statementFilePath: 'statement.pdf',
  statementAmount: 200,
  expectedPaymentAmount: 200,
  confirmedPrincipalAmount: 100,
  interestAmount: 80,
  storageFeeAmount: 20,
  itemList: [{ productCode: 'P1', shippedBoxes: 2 }]
}, extra)
const deferred = () => {
  let complete, fail
  const promise = new Promise((resolve, reject) => { complete = resolve; fail = reject })
  return { promise, resolve: complete, reject: fail }
}
const fixture = () => {
  const http = jest.fn(() => Promise.resolve(response(saved())))
  http.adornUrl = value => value
  http.adornParams = value => value
  http.adornData = value => JSON.parse(JSON.stringify(value))
  const vm = Object.assign(Fee.data(), Fee.methods, {
    dataScopeReadonly: false,
    $http: http,
    $message: { error: jest.fn(), warning: jest.fn(), success: jest.fn() },
    $confirm: jest.fn(() => Promise.resolve()),
    $loading: jest.fn(() => ({ close: jest.fn() })),
    getDataList: jest.fn()
  })
  Object.keys(Fee.computed).forEach(key => Object.defineProperty(vm, key, {
    get: () => Fee.computed[key].call(vm), configurable: true
  }))
  return vm
}
const load = async (vm, value = saved()) => {
  vm.$http.mockImplementationOnce(() => Promise.resolve(response(value)))
  await vm.openReconciliation({ settlementId: value.id, outboundBatchId: 40 })
  vm.$http.mockClear()
}

describe('independent reconciliation settlement date', () => {
  it('starts with plan goods and a blank date without calculating fees until selection', async () => {
    const vm = fixture()
    expect(vm.form.settlementDate).toBe('')
    expect(vm.form.itemList).toEqual([])
    await load(vm, { outboundBatchId: 40, settlementDate: '', itemList: [{ productCode: 'P1', shippedBoxes: 2, shippedWeight: 40, averageWeightBilling: false }], workflowStatus: 0, reconciliationActionEnabled: true })
    expect(vm.form.settlementDate).toBe('')
    expect(vm.form.itemList).toHaveLength(1)
    expect(vm.goodsPreview).toBe(true)
    expect(vm.calculationPendingText).toBe('待选择结算日期')
    expect(vm.canSaveReconciliation).toBe(false)
    vm.form.settlementDate = '2026-11-06'
    vm.$http.mockImplementationOnce(() => Promise.resolve(response(saved({ id: null, settlementDate: '2026-11-06' }))))
    await vm.recalculate()
    expect(vm.$http.mock.calls[0][0].url).toContain('/calculate')
    expect(vm.$http.mock.calls[0][0].data.settlementDate).toBe('2026-11-06')
    expect(vm.form.itemList).toHaveLength(1)
    expect(vm.calculationAvailable).toBe(true)
    expect(vm.goodsPreview).toBe(false)
  })

  for (const workflowStatus of [0, 1, 2, 3, 4, null]) {
    it(`makes saved workflow ${workflowStatus} ${workflowStatus === 0 || workflowStatus === 1 ? 'editable' : 'read-only'}`, async () => {
      const vm = fixture()
      await load(vm, saved({ workflowStatus, settlementDateLocked: workflowStatus == null || workflowStatus >= 2 }))
      const editable = workflowStatus === 0 || workflowStatus === 1
      expect(vm.reconciliationEditable).toBe(editable)
      expect(vm.settlementDateLocked).toBe(!editable)
      if (!editable) {
        const before = JSON.stringify(vm.form)
        await vm.recalculate()
        expect(JSON.stringify(vm.form)).toBe(before)
        expect(vm.$http).not.toHaveBeenCalled()
      }
    })
  }

  for (const draftStatus of [0, 1]) {
    for (const workflowStatus of [2, 3, null]) {
      for (const autoSync of [false, true]) {
        it(`replaces draft ${draftStatus} with the full immutable server ${workflowStatus} snapshot (auto-sync ${autoSync})`, async () => {
          const vm = fixture()
          await load(vm, saved({ workflowStatus: draftStatus, remark: 'local draft', bankSlipCompleted: false }))
          vm.form.settlementDate = '2026-11-06'
          vm.form.statementFilePath = autoSync ? '' : 'local-draft.pdf'
          vm.form.statementFileName = 'local-draft.pdf'
          vm.form.statementAmount = 345
          vm.statementAmountAutoSync = autoSync
          const snapshot = saved({
            id: 71,
            workflowStatus,
            settlementDate: '2026-10-31',
            settlementDateLocked: true,
            bankSlipCompleted: true,
            reconciliationActionEnabled: false,
            statementFilePath: 'confirmed.pdf',
            statementFileName: 'confirmed.pdf',
            statementAmount: 123.45,
            expectedPaymentAmount: 234.56,
            confirmedPrincipalAmount: 200,
            interestAmount: 14.56,
            storageFeeAmount: 20,
            remark: 'confirmed historical remark',
            itemList: [{ productCode: 'P1', settlementBoxes: 0, interestAmount: 14.56, expectedPaymentAmount: 234.56 }],
            paymentVoucherList: [{ id: 2, confirmedAmount: 123.45 }]
          })
          const before = JSON.stringify(snapshot)
          vm.$http.mockImplementationOnce(() => Promise.resolve(response(snapshot)))
          await vm.recalculate()
          expect(vm.form).toEqual(Object.assign(Fee.data().form, snapshot, { statementFileList: statementFiles(snapshot) }))
          expect(JSON.stringify(snapshot)).toBe(before)
          expect(vm.lastSavedSettlementDate).toBe('2026-10-31')
          expect(vm.reconciliationDirty).toBe(false)
          expect(vm.settlementDateDirty).toBe(false)
          expect(vm.calculationAvailable).toBe(true)
          expect(vm.statementAmountAutoSync).toBe(false)
          expect(vm.dialogLoading).toBe(false)
          expect(vm.settlementDateLocked).toBe(true)
          expect(vm.reconciliationEditable).toBe(false)
          expect(vm.canSaveReconciliation).toBe(false)
          expect(vm.canConfirmReconciliation).toBe(false)
          const calls = vm.$http.mock.calls.length
          await vm.saveReconciliation()
          await vm.confirmReconciliation()
          await vm.recalculate()
          expect(vm.$http).toHaveBeenCalledTimes(calls)
          expect(vm.$confirm).not.toHaveBeenCalled()
          expect(vm.form).toEqual(Object.assign(Fee.data().form, snapshot, { statementFileList: statementFiles(snapshot) }))
        })
      }
    }
  }

  for (const workflowStatus of [0, 1]) {
    it(`preserves draft ${workflowStatus} identity and status when a calculation omits both fields`, async () => {
      const vm = fixture()
      await load(vm, saved({ workflowStatus }))
      vm.form.settlementDate = '2026-11-06'
      const calculation = saved({ settlementDate: '2026-11-06', interestAmount: 99 })
      delete calculation.id
      delete calculation.workflowStatus
      vm.$http.mockImplementationOnce(() => Promise.resolve(response(calculation)))
      await vm.recalculate()
      expect(vm.form.id).toBe(17)
      expect(vm.form.workflowStatus).toBe(workflowStatus)
      expect(vm.form.interestAmount).toBe(99)
      expect(vm.form.settlementDate).toBe('2026-11-06')
      expect(vm.lastSavedSettlementDate).toBe('2026-11-04')
      expect(vm.settlementDateDirty).toBe(true)
      expect(vm.reconciliationEditable).toBe(true)
      expect(vm.canSaveReconciliation).toBe(true)
      expect(vm.canConfirmReconciliation).toBe(false)
    })
  }

  it('does not calculate, save or confirm a missing date and releases an old loading state', async () => {
    const vm = fixture()
    await load(vm)
    vm.form.settlementDate = null
    vm.dialogLoading = true
    await vm.recalculate()
    await vm.saveReconciliation()
    await vm.confirmReconciliation()
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.$confirm).not.toHaveBeenCalled()
    expect(vm.dialogLoading).toBe(false)
    expect(vm.calculationAvailable).toBe(false)
    expect(vm.canSaveReconciliation).toBe(false)
    expect(vm.canConfirmReconciliation).toBe(false)
  })

  for (const ruleType of ['DEFAULT', 'CHAOYUE', 'WANXIANG', 'YUEXIU', 'RUIHEXIANG', 'SHOUFA', 'HENGMAO']) {
    it(`${ruleType}: accepts only the latest date response and recomputes interest and storage`, async () => {
      const vm = fixture()
      await load(vm, saved({ ruleType }))
      const first = deferred()
      const second = deferred()
      vm.$http.mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise)
      vm.form.settlementDate = '2026-11-05'
      const old = vm.recalculate()
      vm.form.settlementDate = '2026-11-06'
      const latest = vm.recalculate()
      first.resolve(response(saved({ ruleType, settlementDate: '2026-11-05', interestAmount: 1, storageFeeAmount: 2 })))
      await old
      expect(vm.dialogLoading).toBe(true)
      second.resolve(response(saved({ ruleType, settlementDate: '2026-11-06', interestAmount: 90, storageFeeAmount: 30 })))
      await latest
      expect(vm.form.settlementDate).toBe('2026-11-06')
      expect(vm.form.interestAmount).toBe(90)
      expect(vm.form.storageFeeAmount).toBe(30)
      expect(vm.dialogLoading).toBe(false)
      expect(vm.calculationAvailable).toBe(true)
      expect(vm.lastSavedSettlementDate).toBe('2026-11-04')
    })

    for (const dispatchClear of [true, false]) {
      it(`${ruleType}: rejects a response after clearing the date ${dispatchClear ? 'with' : 'without'} a change event`, async () => {
        const vm = fixture()
        await load(vm, saved({ ruleType }))
        const pending = deferred()
        vm.$http.mockImplementationOnce(() => pending.promise)
        const calculation = vm.recalculate()
        vm.form.settlementDate = ''
        if (dispatchClear) vm.recalculate()
        pending.resolve(response(saved({ ruleType, interestAmount: 999 })))
        await calculation
        expect(vm.form.settlementDate).toBe('')
        expect(vm.form.interestAmount).toBe(80)
        expect(vm.dialogLoading).toBe(false)
        expect(vm.calculationAvailable).toBe(false)
      })
    }

    it(`${ruleType}: ignores a silent date change without relying on another request`, async () => {
      const vm = fixture()
      await load(vm, saved({ ruleType }))
      const pending = deferred()
      vm.$http.mockImplementationOnce(() => pending.promise)
      const calculation = vm.recalculate()
      vm.form.settlementDate = '2026-11-06'
      pending.resolve(response(saved({ ruleType, interestAmount: 999 })))
      await calculation
      expect(vm.form.settlementDate).toBe('2026-11-06')
      expect(vm.form.interestAmount).toBe(80)
      expect(vm.calculationAvailable).toBe(false)
    })
  }

  for (const ruleType of ['DEFAULT', 'CHAOYUE', 'WANXIANG', 'YUEXIU', 'RUIHEXIANG', 'SHOUFA', 'HENGMAO']) {
    for (const networkError of [false, true]) {
      it(`${ruleType}: keeps saving disabled after the latest calculation ${networkError ? 'rejects' : 'returns an error'}, ignoring older success`, async () => {
        const vm = fixture()
        await load(vm, saved({ ruleType }))
        const old = deferred()
        const latest = deferred()
        vm.$http.mockImplementationOnce(() => old.promise).mockImplementationOnce(() => latest.promise)
        const first = vm.recalculate()
        vm.form.settlementDate = '2026-11-06'
        const second = vm.recalculate()
        if (networkError) latest.reject(new Error('offline'))
        else latest.resolve({ data: { code: 500, msg: 'invalid date' } })
        await second
        old.resolve(response(saved()))
        await first
        expect(vm.dialogLoading).toBe(false)
        expect(vm.calculationAvailable).toBe(false)
        expect(vm.canSaveReconciliation).toBe(false)
        expect(vm.canConfirmReconciliation).toBe(false)
        expect(vm.form.settlementDate).toBe('2026-11-06')
        expect(vm.$message.error).toHaveBeenCalledTimes(1)
      })
    }
  }

  it('ignores stale failures without ending a newer request loading state', async () => {
    const vm = fixture()
    await load(vm)
    const old = deferred()
    const latest = deferred()
    vm.$http.mockImplementationOnce(() => old.promise).mockImplementationOnce(() => latest.promise)
    const first = vm.recalculate()
    vm.form.settlementDate = '2026-11-06'
    const second = vm.recalculate()
    old.reject(new Error('old request'))
    await first
    expect(vm.dialogLoading).toBe(true)
    expect(vm.$message.error).not.toHaveBeenCalled()
    latest.resolve(response(saved({ settlementDate: '2026-11-06' })))
    await second
    expect(vm.dialogLoading).toBe(false)
    expect(vm.calculationAvailable).toBe(true)
  })

  it('requires saving an edited and recalculated date before confirming with the exact saved date body', async () => {
    const vm = fixture()
    await load(vm)
    expect(vm.canConfirmReconciliation).toBe(true)
    vm.form.settlementDate = '2026-11-06'
    await vm.confirmReconciliation()
    expect(vm.$confirm).not.toHaveBeenCalled()
    vm.$http.mockImplementationOnce(() => Promise.resolve(response(saved({ settlementDate: '2026-11-06' }))))
    await vm.recalculate()
    expect(vm.canSaveReconciliation).toBe(true)
    expect(vm.canConfirmReconciliation).toBe(false)
    await vm.confirmReconciliation()
    expect(vm.$confirm).not.toHaveBeenCalled()
    vm.$http.mockImplementationOnce(() => Promise.resolve(response(saved({ settlementDate: '2026-11-06' }))))
    await vm.saveReconciliation()
    expect(vm.lastSavedSettlementDate).toBe('2026-11-06')
    expect(vm.settlementDateDirty).toBe(false)
    expect(vm.canConfirmReconciliation).toBe(true)
    await vm.confirmReconciliation()
    const request = vm.$http.mock.calls[2][0]
    expect(request.method).toBe('post')
    expect(request.url).toBe('/erp/funder-finance/fee-reconciliation/confirm/17')
    expect(request.data).toEqual({ settlementDate: '2026-11-06' })
  })

  it('blocks confirmation after recalculation on the same date until saved, including a failed save', async () => {
    const vm = fixture()
    await load(vm)
    await vm.recalculate()
    expect(vm.canConfirmReconciliation).toBe(false)
    vm.$http.mockImplementationOnce(() => Promise.reject(new Error('save failed')))
    await vm.saveReconciliation()
    expect(vm.settlementDateDirty).toBe(true)
    expect(vm.lastSavedSettlementDate).toBe('2026-11-04')
    expect(vm.canConfirmReconciliation).toBe(false)
    await vm.saveReconciliation()
    expect(vm.canConfirmReconciliation).toBe(true)
  })

  for (const flag of ['dialogLoading', 'submitLoading', 'statementUploading', 'paymentUploading']) {
    it(`guards save and confirmation while ${flag}`, async () => {
      const vm = fixture()
      await load(vm)
      vm[flag] = true
      await vm.saveReconciliation()
      await vm.confirmReconciliation()
      expect(vm.$http).not.toHaveBeenCalled()
      expect(vm.$confirm).not.toHaveBeenCalled()
      expect(vm.canSaveReconciliation).toBe(false)
      expect(vm.canConfirmReconciliation).toBe(false)
    })
  }

  it('rechecks the date after the confirmation dialog resolves', async () => {
    const vm = fixture()
    await load(vm)
    const prompt = deferred()
    vm.$confirm.mockImplementationOnce(() => prompt.promise)
    const confirming = vm.confirmReconciliation()
    vm.form.settlementDate = '2026-11-06'
    prompt.resolve()
    await confirming
    expect(vm.$http).not.toHaveBeenCalled()
  })

  it('preserves saved dates, zero statement amounts and historical fee values without automatic recalculation', async () => {
    const vm = fixture()
    const historical = saved({ workflowStatus: 3, settlementDateLocked: true, statementAmount: 0, outboundDate: '2026-01-01' })
    await load(vm, historical)
    expect(vm.form.settlementDate).toBe('2026-11-04')
    expect(vm.form.statementAmount).toBe(0)
    expect(vm.form.interestAmount).toBe(80)
    expect(vm.form.storageFeeAmount).toBe(20)
    expect(vm.$http).not.toHaveBeenCalled()
    await load(vm, saved({ workflowStatus: 0, statementAmount: 0 }))
    expect(vm.form.statementAmount).toBe(0)
  })

  it('never replaces the selected date on generic reload or discards unsaved recalculation', async () => {
    const vm = fixture()
    await load(vm)
    vm.$http.mockImplementationOnce(() => Promise.resolve(response(saved({ settlementDate: '2026-10-01' }))))
    await vm.reloadCurrentReconciliation()
    expect(vm.form.settlementDate).toBe('2026-11-04')
    expect(vm.lastSavedSettlementDate).toBe('2026-11-04')
    vm.form.settlementDate = '2026-11-06'
    vm.$http.mockClear()
    await vm.reloadCurrentReconciliation()
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.form.settlementDate).toBe('2026-11-06')
  })

  it('keeps partial redemption and loan-menu date rules unchanged by default', () => {
    const original = chaoyueRules().find(row => row.name === '计息天数').formula
    expect(original).toContain('贷款菜单批次还款截止日期取批次出库日期')
    expect(original).toContain('部分赎回取填写的结算日期')
    expect(chaoyueRules(false)).toEqual(chaoyueRules())
    expect(chaoyueRules(true).find(row => row.name === '计息天数').formula).toContain('用户选择的结算日')
  })

  it('renders pending-date amounts and explicit disabled action bindings instead of a zero bill', () => {
    const source = read('fee-reconciliation.vue')
    expect(source).toContain('calculationPendingText || (boxInputsPending')
    expect(source).toContain(':disabled="!canSaveReconciliation"')
    expect(source).toContain(':disabled="!canConfirmReconciliation"')
    expect(source).not.toContain('首次保存后不能修改')
    expect(source).not.toContain('截止日取批次出库日期')
  })
})

describe('dedicated outbound date edit is the only reconciliation-lock exception', () => {
  it('retains date permission, plan and weight controls, receipt confirmation and deletion guards', () => {
    const source = read('sale-order-dialog.vue')
    expect(source).toContain('v-if="currentOutboundBatch && isAuth(\'erp:tradeorder:outbound-date:update\')"')
    expect(source).toContain(':disabled="!attachmentEditable || !currentOutboundBasisEditable"')
    expect(source).toContain('attachmentEditable && currentOutboundBatch && currentOutboundBasisEditable')
    expect(source).toContain('reconciliationLocked && !opts.confirmActual')
    expect(source).toContain('本批次定金抵扣已锁定')
    expect(source).toContain('batch.reconciliationLocked || batch.scanFeeFromSale')
    expect(source).toContain('if (batch.reconciliationLocked) return this.$message.warning(\'已保存费用对账资料，请先按权限处理原对账，不能删除批次\')')
    expect(Sale.computed.currentOutboundBasisEditable.call({ currentOutboundBatchEditable: true, currentOutboundBatch: { reconciliationLocked: true } })).toBe(false)
    expect(source).not.toContain('保存后将自动回退到重新开始对账')
  })

  it('submits a dedicated correction despite the reconciliation lock without restarting funder accounts', async () => {
    const http = jest.fn(() => Promise.resolve({ data: { code: 0, result: { feeReconciliationRestarted: false } } }))
    http.adornUrl = value => value
    http.adornData = value => value
    const vm = Object.assign({}, Sale.methods, {
      dataForm: { orderNo: 'SALE-17' },
      currentOutboundBatch: { id: 40, reconciliationLocked: true, outboundDate: '2026-11-04' },
      $http: http,
      $confirm: jest.fn(() => Promise.resolve()),
      $message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
      withGlobalLoading: promise => promise,
      refreshDetail: jest.fn(),
      $emit: jest.fn()
    })
    vm.openOutboundDateDialog(vm.currentOutboundBatch)
    expect(vm.outboundDateDialogVisible).toBe(true)
    vm.outboundDateForm.newOutboundDate = '2026-11-06'
    vm.outboundDateForm.changeReason = ' corrected dispatch '
    vm.submitOutboundDateChange()
    for (let i = 0; i < 6; i++) await Promise.resolve()
    expect(http).toHaveBeenCalledTimes(1)
    expect(http.mock.calls[0][0].data).toEqual({ batchId: 40, outboundDate: '2026-11-06', changeReason: 'corrected dispatch' })
    expect(vm.$confirm.mock.calls[0][0]).toContain('不重置费用对账')
    expect(vm.$message.success).toHaveBeenCalledWith('出库日期已修改，资方对账保持不变')
    expect(vm.currentOutboundBatch.reconciliationLocked).toBe(true)
  })
})
