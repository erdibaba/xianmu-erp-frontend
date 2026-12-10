import Difference from '@/views/modules/erp/sale-outbound-difference.vue'

function vm (amount, voucherAmount) {
  const state = {
    view: { signature: 'current', status: 'PENDING' }, amount, paymentDate: '2026-12-10',
    vouchers: [{ fileId: 1, bankAmountModified: voucherAmount, bankCode: 'CMB', bankSerialNoModified: 'FLOW-1' }],
    $message: { error: jest.fn(), success: jest.fn() },
    $http: { adornData: value => value }, $confirm: jest.fn(() => Promise.resolve(true)),
    request: jest.fn(() => Promise.resolve(true))
  }
  state.bankSlipForm = { bankSlipVoucherList: state.vouchers, bankPaymentDateModified: state.paymentDate }
  return state
}

describe('整单出库差价结清', () => {
  it('有退款差额但水单金额不足时不提交结清', () => {
    const state = vm(20, '19.99')
    Difference.methods.confirm.call(state)
    expect(state.$message.error).toHaveBeenCalledWith('确认金额合计必须等于整单应退或应补金额')
    expect(state.request).not.toHaveBeenCalled()
  })

  it('补款显示负差额，凭证以其绝对值确认，并传计算依据', async () => {
    const state = vm(-1250, '1,250.00')
    await Difference.methods.confirm.call(state)
    expect(state.request).toHaveBeenCalledWith('/confirm', { method: 'post', data: {
      signature: 'current', paymentDate: '2026-12-10', vouchers: [{ fileId: 1, bankAmountModified: '1250.00', bankCode: 'CMB', bankSerialNoModified: 'FLOW-1' }]
    } })
  })

  it('未付清可以先保存水单核对，但不会提交结清', async () => {
    const state = vm(20, '10.00')
    await Difference.methods.confirm.call(state, false)
    expect(state.request.mock.calls[0][0]).toBe('/save')
    expect(state.$confirm).not.toHaveBeenCalled()
  })
})
