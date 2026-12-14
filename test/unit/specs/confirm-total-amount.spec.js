import fs from 'fs'
import Vue from 'vue'
import { Input } from 'element-ui'
import { compileToFunctions } from 'vue-template-compiler'
import Presale from '@/views/modules/erp/presale-order-dialog.vue'
import { normalizeConfirmTotalAmount } from '@/views/modules/erp/confirm-total-amount'

describe('客户订单确认函总金额', () => {
  it('keeps a dot while typing and preserves pasted separators before saving', async () => {
    const file = fs.readFileSync('src/views/modules/erp/presale-order-dialog.vue', 'utf8')
    const field = file.match(/<el-input\b[^>]*\bdataForm\.confirmInfo\.totalAmount\b[^>]*><\/el-input>/)[0]
    const vm = new Vue({
      ...compileToFunctions(`<div>${field}</div>`),
      components: { ElInput: Input },
      data: () => ({ readonly: false, dataForm: { confirmInfo: { totalAmount: 0 } } })
    }).$mount()
    try {
      const input = vm.$el.querySelector('input')
      for (const value of ['1234', '1234.', '1234.5', '1234.56', '1,234.56']) {
        input.value = value
        input.dispatchEvent(new window.Event('input', { bubbles: true }))
        await Vue.nextTick()
        expect(input.value).toBe(value)
        expect(vm.dataForm.confirmInfo.totalAmount).toBe(value)
      }
    } finally {
      vm.$destroy()
    }
  })

  it('accepts valid amounts without floating-point conversion', () => {
    expect(normalizeConfirmTotalAmount('1,234.56')).toBe('1234.56')
    expect(normalizeConfirmTotalAmount(' 1，234，567.5 ')).toBe('1234567.50')
    expect(normalizeConfirmTotalAmount('.5')).toBe('0.50')
    expect(normalizeConfirmTotalAmount(0)).toBe('0.00')
    expect(normalizeConfirmTotalAmount('9,999,999,999,999,999.99')).toBe('9999999999999999.99')
    ;['', '1,23.45', '1,234x', '1234.', '1234.567', '1e3', '10,000,000,000,000,000.00'].forEach(value => {
      expect(normalizeConfirmTotalAmount(value)).toBeNull()
    })
  })

  it('posts the exact decimal and does not submit malformed values', () => {
    const vm = {
      dataForm: { id: 1, orderDate: '2026-12-14', confirmInfo: { totalAmount: '1,234.56' } },
      hasConfirmData: true,
      hasPackingData: false,
      validateEstimateRequired: () => true,
      applyArrivalReview: () => true,
      validatePackingSelection: () => true,
      validatePackingRequired: () => true,
      $http: jest.fn(() => Promise.resolve({ data: { code: 0 } })),
      $message: { success: jest.fn(), error: jest.fn() },
      $refs: { confirmForm: { validate: onValidation => onValidation(true) } },
      $emit: jest.fn()
    }
    vm.$http.adornUrl = value => value
    vm.$http.adornData = data => data
    Presale.methods.submitHandle.call(vm)
    expect(vm.$http.mock.calls[0][0].data.confirmInfo.totalAmount).toBe('1234.56')
    expect(vm.dataForm.confirmInfo.totalAmount).toBe('1,234.56')

    vm.saveLoading = false
    vm.dataForm.confirmInfo.totalAmount = '1,23.45'
    Presale.methods.submitHandle.call(vm)
    expect(vm.$http.mock.calls.length).toBe(1)
    expect(vm.$message.error.mock.calls[0][0]).toContain('请输入有效总金额')
    expect(vm.activeTab).toBe('confirm')
  })

  it('uses the same normalized value for the amount difference hint', () => {
    const vm = { confirmLineTotalInclTax: 1234.56, dataForm: { confirmInfo: { totalAmount: '1,234.56' } } }
    expect(Presale.computed.confirmAmountDiff.call(vm)).toBe(false)
    vm.dataForm.confirmInfo.totalAmount = '1,234.57'
    expect(Presale.computed.confirmAmountDiff.call(vm)).toBe(true)
  })
})
