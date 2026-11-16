import fs from 'fs'
import path from 'path'
import Vue from 'vue'
import Dialog from '@/views/modules/erp/sale-order-dialog.vue'

const compiler = require('vue-template-compiler')
const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-order-dialog.vue'), 'utf8')
const template = compiler.parseComponent(source).template.content
const button = template.match(/<el-button\s+v-if="canDownloadOutboundBill\(scope.row\)"[\s\S]*?<\/el-button>/)[0]
const rendered = compiler.compileToFunctions(button)
const batch = { id: 5250, batchNo: 'CK-5250', status: 3 }
const nativeSetTimeout = global.setTimeout

function workbook (headers = {}) {
  return { data: new Blob(['PK workbook'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), headers }
}

function context (response = workbook()) {
  const vm = Object.assign(Dialog.data.call(Dialog.methods), {
    readonly: true,
    isAuth: jest.fn(() => true),
    $http: jest.fn(() => Promise.resolve(response)),
    $message: { error: jest.fn() },
    $set: (target, key, value) => { target[key] = value },
    $delete: (target, key) => { delete target[key] },
    refreshDetail: jest.fn(),
    $emit: jest.fn()
  })
  vm.$http.adornUrl = value => value
  vm.canDownloadOutboundBill = Dialog.methods.canDownloadOutboundBill.bind(vm)
  vm.downloadOutboundBill = Dialog.methods.downloadOutboundBill.bind(vm)
  return vm
}

describe('completed outbound batch bill download', () => {
  let click
  let downloads
  let timer
  let revocations

  beforeEach(() => {
    downloads = []
    revocations = []
    URL.createObjectURL = jest.fn(() => 'blob:outbound-bill')
    URL.revokeObjectURL = jest.fn()
    timer = jest.spyOn(global, 'setTimeout').mockImplementation((callback, delay) => {
      if (delay !== 1000) return nativeSetTimeout(callback, delay)
      revocations.push(callback)
      return 0
    })
    click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      downloads.push({ name: this.download, href: this.href, attached: document.body.contains(this) })
    })
  })

  afterEach(() => {
    revocations.forEach(callback => callback())
    timer.mockRestore()
    click.mockRestore()
  })

  it('downloads exactly one completed batch with the agreed read-only route and UTF-8 response filename', async () => {
    const name = '出库批次账单_已完成5250.xlsx'
    const vm = context(workbook({ 'content-disposition': `attachment; filename="fallback.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}` }))
    const snapshot = JSON.stringify(vm.dataForm)
    const row = Object.assign({}, batch)
    await vm.downloadOutboundBill(row)
    expect(vm.$http.mock.calls).toEqual([[{
      url: '/erp/saleorder/outbound/batch/bill/5250', method: 'get', responseType: 'blob'
    }]])
    expect(downloads).toEqual([{ name, href: 'blob:outbound-bill', attached: true }])
    expect(document.querySelector('a[download]')).toBeNull()
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 1000)
    expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    expect(JSON.stringify(vm.dataForm)).toBe(snapshot)
    expect(row).toEqual(batch)
    expect(vm.refreshDetail).not.toHaveBeenCalled()
    expect(vm.$emit).not.toHaveBeenCalled()
    revocations.shift()()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:outbound-bill')
  })

  it('guards duplicate calls by batch, including numeric/string ID aliases, but permits another batch', async () => {
    const vm = context()
    let finish
    vm.$http.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const first = vm.downloadOutboundBill(batch)
    expect(vm.outboundBillDownloading[batch.id]).toBe(true)
    await vm.downloadOutboundBill(Object.assign({}, batch, { id: String(batch.id) }))
    expect(vm.$http).toHaveBeenCalledTimes(1)
    await vm.downloadOutboundBill(Object.assign({}, batch, { id: 5251 }))
    expect(vm.$http).toHaveBeenCalledTimes(2)
    expect(vm.outboundBillDownloading[batch.id]).toBe(true)
    finish(workbook())
    await first
    expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    await vm.downloadOutboundBill(batch)
    expect(vm.$http).toHaveBeenCalledTimes(3)
  })

  it('refuses missing IDs, unconfirmed/void batches and callers without the existing info permission', async () => {
    const vm = context()
    for (const status of [undefined, null, '', 0, 1, 2, 4, 9, 'CONFIRMED']) {
      await vm.downloadOutboundBill(Object.assign({}, batch, { status }))
    }
    await vm.downloadOutboundBill(null)
    await vm.downloadOutboundBill({ status: 3 })
    vm.isAuth.mockReturnValue(false)
    await vm.downloadOutboundBill(batch)
    expect(vm.isAuth).toHaveBeenCalledWith('erp:tradeorder:info')
    expect(vm.$http).not.toHaveBeenCalled()
    expect(click).not.toHaveBeenCalled()
  })

  it('only renders the history action for confirmed permitted rows, including readonly views, with loading and disabled state', async () => {
    expect(compiler.compile(template).errors).toEqual([])
    expect(template.indexOf('canDownloadOutboundBill(scope.row)')).toBeGreaterThan(template.indexOf(':data="confirmedOutboundBatchList"'))
    const vm = new Vue({
      data: () => ({ scope: { row: Object.assign({}, batch) }, readonly: true, allowed: true, outboundBillDownloading: {} }),
      methods: {
        isAuth () { return this.allowed },
        canDownloadOutboundBill: Dialog.methods.canDownloadOutboundBill,
        downloadOutboundBill: jest.fn()
      },
      components: {
        ElButton: {
          props: ['loading', 'disabled'],
          render (h) { return h('button', { attrs: { disabled: this.disabled, 'data-loading': String(this.loading) } }, this.$slots.default) }
        }
      },
      render: rendered.render,
      staticRenderFns: rendered.staticRenderFns
    }).$mount()
    expect(vm.$el.textContent).toContain('下载账单')
    vm.$set(vm.outboundBillDownloading, batch.id, true)
    await Vue.nextTick()
    expect(vm.$el.disabled).toBe(true)
    expect(vm.$el.getAttribute('data-loading')).toBe('true')
    vm.allowed = false
    await Vue.nextTick()
    expect(vm.$el.nodeType).toBe(8)
    vm.allowed = true
    vm.scope.row.status = 2
    await Vue.nextTick()
    expect(vm.$el.nodeType).toBe(8)
    vm.scope.row.status = '3'
    await Vue.nextTick()
    expect(vm.$el.textContent).toContain('下载账单')
    vm.$destroy()
  })

  it('uses legacy, missing and malformed Content-Disposition safely', async () => {
    for (const entry of [
      { header: 'attachment; filename="传统账单.xlsx"', expected: '传统账单.xlsx' },
      { header: 'attachment; filename="bill.xlsx"', expected: 'bill.xlsx' },
      { header: `attachment; filename*=UTF-8''%E0%A4%A; filename="bill.xlsx"`, expected: 'bill.xlsx' },
      { header: `attachment; filename*=UTF-8''%E0%A4%A`, expected: '出库批次账单_CK-5250.xlsx' },
      { header: '', expected: '出库批次账单_CK-5250.xlsx' },
      { header: `attachment; filename*=UTF-8''${encodeURIComponent('../../evil\r\n.exe')}`, expected: 'evil__.exe.xlsx' },
      { header: 'attachment; filename="CON.xlsx"', expected: '_CON.xlsx' }
    ]) {
      const vm = context(workbook({ 'Content-Disposition': entry.header }))
      await vm.downloadOutboundBill(batch)
      expect(downloads[downloads.length - 1].name).toBe(entry.expected)
    }
  })

  it('shows JSON business errors from a binary response, without saving a workbook', async () => {
    for (const headers of [{ 'content-type': 'application/json;charset=UTF-8' }, {}]) {
      const vm = context({ data: new Blob([JSON.stringify({ code: 500, msg: '仅已确认批次可下载账单' })]), headers })
      await vm.downloadOutboundBill(batch)
      expect(vm.$message.error).toHaveBeenCalledWith('仅已确认批次可下载账单')
      expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    }
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(click).not.toHaveBeenCalled()
  })

  it('reads HTTP permission errors from error.response blobs and allows a retry', async () => {
    const vm = context()
    vm.$http.mockImplementationOnce(() => Promise.reject(Object.assign(new Error('Request failed with status code 403'), {
      response: { data: new Blob([JSON.stringify({ msg: '无权查看该销售单' })], { type: 'application/json' }) }
    })))
    await vm.downloadOutboundBill(batch)
    expect(vm.$message.error).toHaveBeenCalledWith('无权查看该销售单')
    expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    expect(click).not.toHaveBeenCalled()
    await vm.downloadOutboundBill(batch)
    expect(click).toHaveBeenCalledTimes(1)
  })

  it('does not save HTML, malformed JSON, plain objects or empty responses as Excel', async () => {
    for (const data of [new Blob(['<html>Login</html>'], { type: 'text/html' }), new Blob(['{bad json']), new Blob([]), { code: 500, msg: '批次不存在' }]) {
      const vm = context({ data })
      await vm.downloadOutboundBill(batch)
      expect(vm.$message.error).toHaveBeenCalled()
      expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    }
    expect(click).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('releases loading on transport failure and cleans up after a browser save failure', async () => {
    const vm = context()
    vm.$http.mockImplementationOnce(() => Promise.reject(new Error('network failed')))
    await vm.downloadOutboundBill(batch)
    expect(vm.$message.error).toHaveBeenCalledWith('network failed')
    expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    click.mockImplementationOnce(() => { throw new Error('save failed') })
    await vm.downloadOutboundBill(batch)
    expect(vm.$message.error).toHaveBeenCalledWith('save failed')
    expect(vm.outboundBillDownloading[batch.id]).toBeUndefined()
    expect(document.querySelector('a[download]')).toBeNull()
    expect(timer).toHaveBeenCalledWith(expect.any(Function), 1000)
  })
})
