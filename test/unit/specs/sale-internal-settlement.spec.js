import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import Dialog from '@/views/modules/erp/sale-order-dialog.vue'

const compiler = require('vue-template-compiler')

function state (snapshot = 0, current = 1) {
  return {
    dataForm: {
      id: 4713,
      secondaryPartnerId: 11,
      secondaryPartnerInternalFlag: snapshot,
      paymentMode: 1,
      outboundBatchCount: 0
    },
    secondaryPartnerList: [{ id: 11, internalEntityFlag: current }],
    readonly: false,
    detailLoading: false
  }
}

function eligible (value) {
  return Dialog.computed.secondaryPartnerInternal.call(value)
}

const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-order-dialog.vue'), 'utf8')
const paymentTemplate = source.match(/<el-select\s+v-model="dataForm\.paymentMode"[\s\S]*?<\/el-select>/)[0]
const compiled = compiler.compileToFunctions(paymentTemplate)

function mountPayment (value) {
  return new Vue({
    data: () => value,
    computed: {
      secondaryPartnerInternal: Dialog.computed.secondaryPartnerInternal,
      isInternalSettlementMode: Dialog.computed.isInternalSettlementMode,
      paymentModeLocked: Dialog.computed.paymentModeLocked
    },
    methods: { paymentModeChangeHandle: jest.fn() },
    components: {
      ElSelect: {
        props: ['disabled'],
        render (h) { return h('select', { attrs: { disabled: this.disabled } }, this.$slots.default) }
      },
      ElOption: {
        props: ['label', 'value'],
        render (h) { return h('option', { attrs: { value: this.value } }, this.label) }
      }
    },
    render: compiled.render,
    staticRenderFns: compiled.staticRenderFns
  }).$mount()
}

describe('current customer internal settlement eligibility', () => {
  it('allows an old non-internal order when the customer is internal now', () => {
    const value = state(0, 1)
    expect(eligible(value)).toBe(true)
    expect(value.dataForm.secondaryPartnerInternalFlag).toBe(0)
    expect(value.dataForm.paymentMode).toBe(1)
  })

  it('does not use an old internal snapshot after the customer becomes external', () => {
    expect(eligible(state(1, 0))).toBe(false)
  })

  it('does not borrow another customer flag or fall back to stale snapshots', () => {
    const value = state(1, 1)
    value.secondaryPartnerList = [{ id: 12, internalEntityFlag: 1 }]
    expect(eligible(value)).toBe(false)
    value.secondaryPartnerList = []
    expect(eligible(value)).toBe(false)
  })

  it('supports numeric IDs represented as strings and both new order types', () => {
    const value = state(0, '1')
    value.secondaryPartnerList[0].id = '11'
    value.dataForm.id = 0
    ;['SPOT', 'FUTURES'].forEach(saleType => {
      value.dataForm.saleType = saleType
      expect(eligible(value)).toBe(true)
    })
  })

  it('renders the internal option using the current customer configuration', () => {
    const vm = mountPayment(state())
    expect(vm.$el.querySelector('option[value="3"]')).not.toBe(null)
    expect(vm.$el.disabled).toBe(false)
    vm.$destroy()
  })

  it('preserves display of an existing internal settlement without changing it', () => {
    const value = state(1, 0)
    value.dataForm.paymentMode = 3
    const vm = mountPayment(value)
    expect(vm.$el.querySelector('option[value="3"]')).not.toBe(null)
    expect(vm.dataForm.paymentMode).toBe(3)
    vm.$destroy()
  })

  it('keeps existing outbound batches and read-only views locked', () => {
    const value = state()
    value.dataForm.outboundBatchCount = 1
    let vm = mountPayment(value)
    expect(vm.$el.disabled).toBe(true)
    vm.$destroy()
    value.dataForm.outboundBatchCount = 0
    value.readonly = true
    vm = mountPayment(value)
    expect(vm.$el.disabled).toBe(true)
    vm.$destroy()
  })

  it('waits for current base options and detail before allowing a change', async () => {
    const value = state(1, 0)
    value.detailLoading = true
    value.secondaryPartnerList = []
    const vm = mountPayment(value)
    expect(vm.$el.disabled).toBe(true)
    vm.secondaryPartnerList = [{ id: 11, internalEntityFlag: 1 }]
    vm.detailLoading = false
    await Vue.nextTick()
    expect(vm.$el.disabled).toBe(false)
    expect(vm.$el.querySelector('option[value="3"]')).not.toBe(null)
    expect(vm.dataForm.paymentMode).toBe(1)
    expect(vm.dataForm.secondaryPartnerInternalFlag).toBe(1)
    vm.$destroy()
  })

  it('rejects switching to internal mode for a currently external customer', () => {
    const value = state(1, 0)
    const vm = Object.assign(value, {
      secondaryPartnerInternal: eligible(value),
      $message: { error: jest.fn() },
      $http: jest.fn()
    })
    Dialog.methods.paymentModeChangeHandle.call(vm, 3)
    expect(vm.$message.error).toHaveBeenCalled()
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.dataForm.paymentMode).toBe(1)
  })

  it('submits an explicit change for a current internal customer with an old external snapshot', async () => {
    const value = state(0, 1)
    const saved = Object.assign({}, value.dataForm, { paymentMode: 3, secondaryPartnerInternalFlag: 1 })
    const http = jest.fn(() => Promise.resolve({ data: { code: 0, saleOrder: saved } }))
    http.adornUrl = url => url
    http.adornData = data => data
    const vm = Object.assign(value, {
      secondaryPartnerInternal: eligible(value),
      paymentModeLocked: false,
      $http: http,
      $message: { success: jest.fn(), error: jest.fn() },
      $emit: jest.fn(),
      withGlobalLoading: promise => promise,
      normalizeForm: form => form,
      refreshDetail: jest.fn()
    })
    Dialog.methods.paymentModeChangeHandle.call(vm, 3)
    await Promise.resolve()
    expect(http).toHaveBeenCalledWith({
      url: '/erp/saleorder/payment-mode/update',
      method: 'post',
      data: { saleOrderId: 4713, paymentMode: 3 }
    })
    expect(vm.$message.success).toHaveBeenCalled()
    expect(vm.dataForm.paymentMode).toBe(3)
    expect(vm.dataForm.secondaryPartnerInternalFlag).toBe(1)
    expect(vm.refreshDetail).not.toHaveBeenCalled()
  })

  it('still refuses a change handler call after an outbound batch is created', () => {
    const value = state()
    value.dataForm.outboundBatchCount = 1
    const vm = Object.assign(value, {
      secondaryPartnerInternal: true,
      paymentModeLocked: true,
      $message: { warning: jest.fn() },
      refreshDetail: jest.fn(),
      $http: jest.fn()
    })
    Dialog.methods.paymentModeChangeHandle.call(vm, 3)
    expect(vm.$message.warning).toHaveBeenCalled()
    expect(vm.refreshDetail).toHaveBeenCalled()
    expect(vm.$http).not.toHaveBeenCalled()
  })
})
