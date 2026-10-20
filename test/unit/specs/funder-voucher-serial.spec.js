import fs from 'fs'
import path from 'path'
import Fee from '@/views/modules/erp/fee-reconciliation.vue'
import Loan from '@/views/modules/erp/funder-loan.vue'

const voucher = bankSerialNo => ({ bankSerialNo, confirmedAmount: 10, paymentDate: '2026-10-20', filePath: 'uploads/ocr/receipt.png' })
const partialVm = vouchers => ({
  partialHistoryOnly: false,
  partialLoan: { id: 1 },
  partialSelectedItems: [{ redeemBoxes: 1, redeemWeightKg: 2 }],
  partialRedemptionForm: { settlementDate: '2026-10-20', targetWarehouseId: 1, targetOwnershipEntityId: 2, ruleType: 'DEFAULT', principalAmount: 10, voucherList: vouchers },
  $message: { error: jest.fn() }
})
const batchVm = serial => ({
  batchSettlementReady: true,
  form: { id: 1 },
  paymentVoucherForm: voucher(serial),
  selectedPaymentAllocations: [{ loanId: 1, confirmId: 2, principalAmount: 8, feeAmount: 2, paymentAmount: 10 }],
  hasVoucherAllocationDifference: false,
  $message: { error: jest.fn(), success: jest.fn() },
  $confirm: jest.fn(() => Promise.resolve()),
  runWithLoading: jest.fn(() => Promise.resolve({ code: 0 })),
  reloadCurrentReconciliation: jest.fn(),
  getDataList: jest.fn()
})

describe('funder payment bank serial number', () => {
  it('blocks batch confirmation with missing or whitespace-only serials', () => {
    for (const value of [null, '', '  ', '\u3000\u00a0']) {
      const vm = batchVm(value)
      Fee.methods.confirmPaymentVoucher.call(vm)
      expect(vm.$message.error).toHaveBeenCalledWith('请填写银行流水单号')
      expect(vm.$confirm).not.toHaveBeenCalled()
      expect(vm.runWithLoading).not.toHaveBeenCalled()
    }
  })

  it('rejects overlength batch serial without submitting', () => {
    const vm = batchVm('0'.repeat(129))
    Fee.methods.confirmPaymentVoucher.call(vm)
    expect(vm.$message.error).toHaveBeenCalledWith('银行流水单号不能超过128位')
    expect(vm.$confirm).not.toHaveBeenCalled()
  })

  it('submits the corrected serial as text without altering allocations', async () => {
    const vm = batchVm(' 000123-AB ')
    Fee.methods.confirmPaymentVoucher.call(vm)
    await Promise.resolve()
    await Promise.resolve()
    expect(vm.runWithLoading).toHaveBeenCalled()
    const payload = vm.runWithLoading.mock.calls[0][2]
    expect(payload.bankSerialNo).toBe('000123-AB')
    expect(payload.confirmedAmount).toBe(10)
    expect(payload.allocationList).toEqual([{ loanId: 1, confirmId: 2, principalAmount: 8, feeAmount: 2, paymentAmount: 10 }])
  })

  it('clears the last voucher serial when reopening a new payment dialog', () => {
    const vm = batchVm('OLD-SERIAL')
    vm.form = { id: 2, workflowStatus: 2, paymentAllocationList: [] }
    vm.$refs = { paymentAllocationTable: { clearSelection: jest.fn() } }
    vm.$nextTick = callback => callback()
    Fee.methods.openPaymentVoucherDialog.call(vm)
    expect(vm.paymentVoucherForm.bankSerialNo).toBe('')
    expect(vm.paymentVoucherForm.settlementId).toBe(2)
  })

  it('carries the existing OCR transaction number into both editable serial fields', async () => {
    const OriginalFormData = global.FormData
    global.FormData = jest.fn(() => ({ append: jest.fn() }))
    try {
      for (const component of [Fee, Loan]) {
        const vm = batchVm('')
        vm.partialRedemptionForm = { settlementDate: '2026-10-20', voucherList: [] }
        vm.partialVoucherPending = 0
        vm.$message.success = jest.fn()
        vm.$loading = () => ({ close: jest.fn() })
        vm.suggestPaymentAllocations = jest.fn()
        vm.$http = jest.fn(() => Promise.resolve({ data: { code: 0, voucher: { transactionNo: '0000123-AB', recognizedAmount: 10, filePath: 'uploads/ocr/receipt.png' } } }))
        vm.$http.adornUrl = value => value
        const method = component === Fee ? 'recognizePaymentVoucher' : 'recognizePartialVoucher'
        component.methods[method].call(vm, { file: { name: 'receipt.png' } })
        await Promise.resolve()
        await Promise.resolve()
        await Promise.resolve()
        const entered = component === Fee ? vm.paymentVoucherForm : vm.partialRedemptionForm.voucherList[0]
        expect(entered.bankSerialNo).toBe('0000123-AB')
      }
    } finally {
      global.FormData = OriginalFormData
    }
  })

  it('requires a serial on every partial-redemption voucher', () => {
    const vm = partialVm([voucher('0001'), voucher(' \u3000 ')])
    expect(Loan.methods.validatePartialRedemption.call(vm, true)).toBe(false)
    expect(vm.$message.error).toHaveBeenCalledWith('请填写第2张打款凭证的银行流水单号')
    vm.partialRedemptionForm.voucherList[1].bankSerialNo = '0002'
    expect(Loan.methods.validatePartialRedemption.call(vm, true)).toBe(true)
  })

  it('does not require completed voucher fields to save a draft', () => {
    const vm = partialVm([voucher('')])
    expect(Loan.methods.validatePartialRedemption.call(vm, false)).toBe(true)
    expect(vm.$message.error).not.toHaveBeenCalled()
  })

  it('uses the existing 200-character partial-voucher limit', () => {
    const vm = partialVm([voucher('0'.repeat(201))])
    expect(Loan.methods.validatePartialRedemption.call(vm, true)).toBe(false)
    expect(vm.$message.error).toHaveBeenCalledWith('银行流水单号不能超过200位')
    vm.partialRedemptionForm.voucherList[0].bankSerialNo = '0'.repeat(200)
    expect(Loan.methods.validatePartialRedemption.call(vm, true)).toBe(true)
  })

  it('trims the request copy without mutating saved or entered voucher data', () => {
    const original = voucher(' 0000123 ')
    const vm = partialVm([original])
    const request = Loan.methods.buildPartialRedemptionRequest.call(vm)
    expect(request.voucherList[0].bankSerialNo).toBe('0000123')
    expect(original.bankSerialNo).toBe(' 0000123 ')
    expect(request.voucherList[0]).not.toBe(original)
  })

  it('keeps zero-box no-payment redemption exempt from fabricated vouchers', () => {
    const vm = partialVm([])
    vm.partialSelectedItems = [{ averageWeightBilling: true, settlementBoxes: 0, redeemBoxes: 1, redeemWeightKg: 2, systemPrincipalAmount: 0, confirmedPrincipalAmount: 0 }]
    Object.assign(vm.partialRedemptionForm, { ruleType: 'YUEXIU', principalAmount: 0, expectedPaymentAmount: 0, otherFeeAmount: 0 })
    expect(Loan.methods.validatePartialRedemption.call(vm, true)).toBe(true)
  })

  it('renders editable inputs and read-only serial columns in both voucher lists', () => {
    const root = path.resolve(__dirname, '../../../src/views/modules/erp')
    const fee = fs.readFileSync(path.join(root, 'fee-reconciliation.vue'), 'utf8')
    const loan = fs.readFileSync(path.join(root, 'funder-loan.vue'), 'utf8')
    expect(fee).toContain('v-model.trim="paymentVoucherForm.bankSerialNo" maxlength="128"')
    expect(fee).toContain('prop="bankSerialNo" label="银行流水单号"')
    expect(loan).toContain('v-model.trim="scope.row.bankSerialNo" maxlength="200"')
    expect(loan).toContain('prop="bankSerialNo" label="银行流水单号"')
  })
})
