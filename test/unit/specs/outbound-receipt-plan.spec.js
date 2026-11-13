import Vue from 'vue'
import Sale from '@/views/modules/erp/sale-order-dialog.vue'
import { outboundReceiptPlanError, outboundReceiptRowKey } from '@/views/modules/erp/outbound-receipt-plan'
import fs from 'fs'
import path from 'path'
import * as compiler from 'vue-template-compiler'

const plans = () => [
  { id: 101, batchId: 10, saleOrderItemId: 11, productId: 8, productCode: '24525', productName: '中文名', marketCirculationName: '针扒', containerNo: 'MNB1', factoryNo: 'ME52', confirmContractNo: 'B1/1', warehouseId: 1, productionDate: '2026-01-01', expiryDate: '2028-01-01', plannedBoxes: '3.125', plannedWeight: '54.789', salePriceKg: '70.99' },
  { id: 102, batchId: 10, saleOrderItemId: 12, productId: 8, productCode: '24525', productName: '中文名', marketCirculationName: '针扒', containerNo: 'MNB2', factoryNo: 'ME84', confirmContractNo: 'B2/2', warehouseId: 2, productionDate: '2026-02-02', expiryDate: '2028-02-02', plannedBoxes: '6', plannedWeight: '123.456', salePriceKg: '75' },
  { id: 103, batchId: 10, productId: 9, productCode: '27899', productName: '牛肩肉', plannedBoxes: '0', plannedWeight: '1.427', salePriceKg: '50' }
]
const roots = []
const defer = () => {
  let complete; let fail
  const promise = new Promise((resolve, reject) => { complete = resolve; fail = reject })
  return { promise, resolve: complete, reject: fail }
}
const ticks = async () => { await Vue.nextTick(); await Vue.nextTick(); await Vue.nextTick() }

function fixture (items = [{ id: 88, productId: 77, shippedQty: 99, totalWeight: 999, recognizedProductCode: 'OCR' }], options = {}) {
  const computed = { attachmentEditable () { return this.allowReceiptEdit }, outboundAdjustmentReady () { return false } }
  for (const key of ['openOutboundBatchList', 'currentOutboundBatch', 'currentOutboundBatchEditable', 'outboundReceiptEditable', 'globalRequestLoading', 'outboundShippedTotalBoxes']) computed[key] = Sale.computed[key]
  const vm = new Vue(Object.assign({
    data () { return Object.assign(Sale.data.call(this), { allowReceiptEdit: true }) },
    methods: Sale.methods,
    computed
  }, options))
  const batch = { id: 10, status: 1, planItemList: plans(), receiptFileList: [{ id: 7, fileName: 'keep.pdf' }], receipt: { id: 50, itemList: [{ id: 88 }] } }
  const history = { id: 9, status: 3, planItemList: [{ id: 99 }], receipt: { itemList: [{ id: 66, totalWeight: 20 }] } }
  vm.dataForm = {
    id: 1,
    orderNo: 'XH-TEST',
    contractNo: 'MANUAL',
    outboundReceipt: { id: 50, batchId: 10, filePath: '/keep.pdf', remark: '保留备注', itemList: items },
    outboundBatchList: [batch, history],
    allocationItemList: [{ id: 11, productSpec: '规格1', unit: 'KG' }, { id: 12, productSpec: '规格2', unit: 'KG' }],
    itemList: []
  }
  vm.visible = true
  vm.activeOutboundBatchId = 10
  vm.$confirm = jest.fn(() => Promise.resolve())
  vm.$message = { warning: jest.fn(), success: jest.fn(), error: jest.fn() }
  vm.$http = jest.fn()
  vm.layoutOutboundTables = jest.fn()
  roots.push(vm)
  return vm
}

afterEach(() => {
  roots.splice(0).forEach(vm => {
    vm.$destroy()
    if (vm.$el && vm.$el.parentNode) vm.$el.parentNode.removeChild(vm.$el)
  })
})

describe('receipt replacement from the current outbound plan', () => {
  it('replaces rather than appends and preserves exact plan identities and fractional quantities', async () => {
    const vm = fixture()
    const before = JSON.stringify(vm.dataForm.outboundBatchList)
    expect(await vm.fillOutboundReceiptFromPlan()).toBe(true)
    expect(vm.$confirm).toHaveBeenCalledTimes(1)
    const rows = vm.dataForm.outboundReceipt.itemList
    expect(rows.map(row => row.planItemId)).toEqual([101, 102, 103])
    expect(rows.map(row => row.productId)).toEqual([8, 8, 9])
    expect(rows.map(row => [row.expectedBoxes, row.shippedQty, row.expectedWeight, row.totalWeight])).toEqual([[3.125, 3.125, 54.789, 54.789], [6, 6, 123.456, 123.456], [0, 0, 1.427, 1.427]])
    expect(rows.map(row => row.expectedProductionDate)).toEqual(['2026-01-01', '2026-02-02', ''])
    expect(rows.map(row => row.planMatchStatus)).toEqual(['已匹配', '已匹配', '已匹配'])
    expect(rows[0]._productOptions[0]).toMatchObject({ id: 8, productCode: '24525' })
    expect(rows[0]).toMatchObject({ containerNo: 'MNB1', factoryNo: 'ME52', productSpec: '规格1', unit: 'KG', salePriceKg: 70.99 })
    expect(rows[1]).toMatchObject({ containerNo: 'MNB2', factoryNo: 'ME84', productSpec: '规格2' })
    expect(rows.every(row => !row.recognizedProductCode && !row.wmsOrderNo && !row.customerName && !row.customerCode)).toBe(true)
    expect(vm.dataForm.outboundReceipt).toMatchObject({ id: 50, batchId: 10, filePath: '/keep.pdf', remark: '保留备注' })
    expect(JSON.stringify(vm.dataForm.outboundBatchList)).toBe(before)
    expect(vm.$http).not.toHaveBeenCalled()
    expect(vm.outboundPlanImporting).toBe(false)
    expect(vm.layoutOutboundTables).toHaveBeenCalledTimes(1)
  })
  it('fills an empty draft without asking to delete nonexistent records', async () => {
    const vm = fixture([])
    expect(await vm.fillOutboundReceiptFromPlan()).toBe(true)
    expect(vm.$confirm).not.toHaveBeenCalled()
    expect(vm.dataForm.outboundReceipt.itemList).toHaveLength(3)
  })
  it('leaves the same list intact after cancellation or closing the confirmation', async () => {
    for (const reason of ['cancel', 'close']) {
      const vm = fixture(); const original = vm.dataForm.outboundReceipt.itemList
      vm.$confirm.mockReturnValue(Promise.reject(reason))
      expect(await vm.fillOutboundReceiptFromPlan()).toBe(false)
      expect(vm.dataForm.outboundReceipt.itemList).toBe(original)
      expect(vm.outboundTableVersion).toBe(0)
      expect(vm.$message.error).not.toHaveBeenCalled()
      expect(vm.outboundPlanImporting).toBe(false)
    }
  })
  it('does not clear existing data or ask for confirmation when the plan is empty', async () => {
    const vm = fixture(); const original = vm.dataForm.outboundReceipt.itemList
    vm.currentOutboundBatch.planItemList = []
    expect(await vm.fillOutboundReceiptFromPlan()).toBe(false)
    expect(vm.$confirm).not.toHaveBeenCalled()
    expect(vm.dataForm.outboundReceipt.itemList).toBe(original)
    expect(vm.$message.warning).toHaveBeenCalledWith(expect.stringContaining('没有出库计划'))
  })
  it('follows existing editability and loading guards, even when called directly', async () => {
    for (const flag of ['outboundPlanImporting', 'outboundSaveLoading', 'uploadLoading', 'detailLoading', 'globalLoadingCount', 'readonly', 'closed']) {
      const vm = fixture(); const original = vm.dataForm.outboundReceipt.itemList
      if (flag === 'readonly') vm.allowReceiptEdit = false
      else if (flag === 'closed') vm.visible = false
      else vm[flag] = flag === 'globalLoadingCount' ? 1 : true
      expect(await vm.fillOutboundReceiptFromPlan()).toBe(false)
      expect(vm.dataForm.outboundReceipt.itemList).toBe(original)
      expect(vm.$confirm).not.toHaveBeenCalled()
      expect(vm.$http).not.toHaveBeenCalled()
    }
  })
  it('suppresses repeat clicks while replacement confirmation is pending', async () => {
    const vm = fixture(); const pending = defer()
    vm.$confirm.mockReturnValue(pending.promise)
    const first = vm.fillOutboundReceiptFromPlan()
    expect(await vm.fillOutboundReceiptFromPlan()).toBe(false)
    expect(vm.$confirm).toHaveBeenCalledTimes(1)
    expect(vm.dataForm.outboundReceipt.itemList[0].id).toBe(88)
    pending.resolve()
    expect(await first).toBe(true)
    expect(vm.dataForm.outboundReceipt.itemList).toHaveLength(3)
  })
  it('rejects changes to the batch, receipt, plan, permissions or saving state during confirmation', async () => {
    const changes = [
      vm => { vm.visible = false },
      vm => { vm.allowReceiptEdit = false },
      vm => { vm.outboundSaveLoading = true },
      vm => { vm.uploadLoading = true },
      vm => { vm.currentOutboundBatch.planItemList[0].plannedWeight = 70 },
      vm => { vm.currentOutboundBatch.planItemList = [] },
      vm => { vm.dataForm.outboundReceipt = Object.assign({}, vm.dataForm.outboundReceipt, { itemList: [{ id: 777 }] }) },
      vm => { vm.dataForm.outboundBatchList = [{ id: 11, status: 1, planItemList: plans() }]; vm.activeOutboundBatchId = 11 }
    ]
    for (const change of changes) {
      const vm = fixture(); const pending = defer(); const original = vm.dataForm.outboundReceipt.itemList
      vm.$confirm.mockReturnValue(pending.promise)
      const result = vm.fillOutboundReceiptFromPlan()
      change(vm)
      const current = vm.dataForm.outboundReceipt.itemList
      pending.resolve()
      expect(await result).toBe(false)
      expect(vm.dataForm.outboundReceipt.itemList).toBe(current)
      expect(original[0].id).toBe(88)
      expect(vm.outboundPlanImporting).toBe(false)
    }
  })
  it('builds all rows before replacing the draft and releases loading after an error', async () => {
    const vm = fixture(); const original = vm.dataForm.outboundReceipt.itemList
    vm.outboundReceiptPlanChange = () => { throw new Error('mapping failed') }
    expect(await vm.fillOutboundReceiptFromPlan()).toBe(false)
    expect(vm.dataForm.outboundReceipt.itemList).toBe(original)
    expect(vm.$message.error).toHaveBeenCalledTimes(1)
    expect(vm.outboundPlanImporting).toBe(false)
  })
  it('keeps actual quantities editable and submits only existing receipt fields without client row keys', async () => {
    const vm = fixture([])
    await vm.fillOutboundReceiptFromPlan()
    const rows = vm.dataForm.outboundReceipt.itemList
    const keys = rows.map(outboundReceiptRowKey)
    expect(new Set(keys).size).toBe(3)
    expect(rows.map(outboundReceiptRowKey)).toEqual(keys)
    rows[1].shippedQty = 5
    rows[1].totalWeight = 99.999
    expect(vm.calcOutboundDiffBoxes(rows[0])).toBe(0)
    expect(vm.calcOutboundDiffWeight(rows[0])).toBe(0)
    expect(vm.calcOutboundDiffBoxes(rows[1])).toBe(1)
    const payload = vm.buildOutboundReceiptPayload()
    expect(payload).toMatchObject({ saleOrderId: 1, batchId: 10 })
    expect(payload.itemList.map(row => row.id)).toEqual([0, 0, 0])
    expect(payload.itemList.map(row => row.planItemId)).toEqual([101, 102, 103])
    expect(payload.itemList[1]).toMatchObject({ shippedQty: 5, totalWeight: 99.999 })
    expect(JSON.stringify(payload)).not.toContain('_receiptRowKey')
    vm.removeOutboundReceiptItemRow(0)
    expect(vm.dataForm.outboundReceipt.itemList.map(outboundReceiptRowKey)).toEqual(keys.slice(1))
  })
  it('does not disable allowed receipt editing after reconciliation or alter the saved financier basis', async () => {
    const vm = fixture(); vm.currentOutboundBatch.reconciliationLocked = true
    const saved = JSON.stringify(vm.currentOutboundBatch)
    expect(await vm.fillOutboundReceiptFromPlan()).toBe(true)
    expect(JSON.stringify(vm.currentOutboundBatch)).toBe(saved)
    expect(vm.$http).not.toHaveBeenCalled()
  })
})

describe('plan validation and stable table row identities', () => {
  it('rejects malformed plans before replacing anything', () => {
    for (const bad of [null, { id: 0, productId: 8 }, { id: '0', productId: 8 }, { id: 1, productId: 0 },
      { id: 1, productId: 8, batchId: 999, plannedBoxes: 1, plannedWeight: 2 },
      { id: 1, productId: 8, plannedBoxes: null, plannedWeight: 2 },
      { id: 1, productId: 8, plannedBoxes: 1, plannedWeight: '' },
      { id: 1, productId: 8, plannedBoxes: -1, plannedWeight: 2 },
      { id: 1, productId: 8, plannedBoxes: 1, plannedWeight: 'NaN' }]) expect(outboundReceiptPlanError([bad], 10)).not.toBe('')
    expect(outboundReceiptPlanError([plans()[0], plans()[0]], 10)).not.toBe('')
    expect(outboundReceiptPlanError(plans(), 10)).toBe('')
  })
  it('keeps positive saved ids stable and gives separate drafts different UI-only keys', () => {
    expect(outboundReceiptRowKey({ id: 77 })).toBe(outboundReceiptRowKey({ id: '77' }))
    const first = { id: 0 }; const second = { id: 0 }
    expect(outboundReceiptRowKey(first)).not.toBe(outboundReceiptRowKey(second))
    expect(outboundReceiptRowKey(first)).toBe(first._receiptRowKey)
  })
})

describe('receipt toolbar and actual Element UI table', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-order-dialog.vue'), 'utf8')
  const template = compiler.parseComponent(source).template.content
  const start = template.lastIndexOf('<el-table', template.indexOf('ref="outboundReceiptTable"'))
  const end = template.indexOf('</el-table>', start) + '</el-table>'.length
  const toolbarStart = template.lastIndexOf('<el-row', template.indexOf('一键带入出库计划'))
  const toolbarEnd = template.indexOf('</el-row>', toolbarStart) + '</el-row>'.length
  const markup = '<el-form :model="dataForm">' + template.slice(toolbarStart, toolbarEnd) + template.slice(start, end) + '</el-form>'
  const compiled = compiler.compileToFunctions(markup)
  const element = name => require('element-ui/lib/' + name).default

  it('compiles the page and runs the real toolbar while registering the identity columns first', async () => {
    expect(compiler.compile(template).errors).toEqual([])
    const vm = fixture(undefined, {
      components: { ElTable: element('table'), ElTableColumn: element('table-column'), ElButton: element('button'), ElRow: element('row'), ElCol: element('col'), ElForm: element('form'), ElFormItem: element('form-item'), ElInput: element('input'), ElInputNumber: element('input-number'), ElSelect: element('select'), ElOption: element('option') },
      render: compiled.render,
      staticRenderFns: compiled.staticRenderFns
    })
    vm.$mount(); document.body.appendChild(vm.$el); await ticks()
    const button = Array.from(vm.$el.querySelectorAll('button')).find(button => button.textContent.includes('一键带入'))
    expect(button).toBeTruthy()
    button.click(); await ticks()
    expect(vm.$confirm).toHaveBeenCalledTimes(1)
    expect(vm.$refs.outboundReceiptTable.store.states.columns.map(column => column.label).slice(0, 4)).toEqual(['系统编码', '对应计划明细', '应出箱数', '实际箱数'])
    expect(vm.$refs.outboundReceiptTable.store.states.data).toHaveLength(3)
    expect(new Set(vm.$refs.outboundReceiptTable.store.states.data.map(vm.outboundReceiptRowKey)).size).toBe(3)
    const bodyRows = vm.$refs.outboundReceiptTable.$refs.bodyWrapper.querySelectorAll('tr')
    const actualInputs = bodyRows[1].querySelectorAll('.el-input-number input')
    actualInputs[0].value = '5'
    actualInputs[0].dispatchEvent(new Event('input', { bubbles: true }))
    actualInputs[0].dispatchEvent(new Event('change', { bubbles: true }))
    actualInputs[1].value = '99.999'
    actualInputs[1].dispatchEvent(new Event('input', { bubbles: true }))
    actualInputs[1].dispatchEvent(new Event('change', { bubbles: true }))
    await ticks()
    expect(vm.buildOutboundReceiptPayload().itemList[1]).toMatchObject({ planItemId: 102, shippedQty: 5, totalWeight: 99.999 })
    bodyRows[0].querySelector('button').click(); await ticks()
    expect(vm.dataForm.outboundReceipt.itemList.map(row => row.planItemId)).toEqual([102, 103])
    expect(vm.buildOutboundReceiptPayload().itemList[0]).toMatchObject({ planItemId: 102, shippedQty: 5, totalWeight: 99.999 })
    vm.allowReceiptEdit = false; await ticks()
    expect(vm.$el.textContent).not.toContain('一键带入出库计划')
  })
})
