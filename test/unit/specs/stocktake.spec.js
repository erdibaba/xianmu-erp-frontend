import Vue from 'vue'
import Detail from '@/views/modules/erp/stocktake-detail.vue'
import Stocktake from '@/views/modules/erp/stocktake.vue'
import { stocktakeRequest, validCount } from '@/views/modules/erp/stocktake-request'

describe('stocktake', () => {
  it('accepts explicit zero and decimal counts but not missing or negative values', () => {
    expect(validCount('0')).toBe(true)
    expect(validCount('0.125')).toBe(true)
    expect(validCount('')).toBe(false)
    expect(validCount('-1')).toBe(false)
    expect(validCount('0.0001')).toBe(false)
  })

  it('removes edit and completion controls for completed tasks even with write permissions', () => {
    const vm = new Vue(Object.assign({}, Detail, { methods: { ...Detail.methods, isAuth: () => true } }))
    vm.task = { completedAt: null }
    expect(vm.editable).toBe(true)
    expect(vm.canComplete).toBe(true)
    vm.task = { completedAt: '2026-12-07 15:00:00' }
    expect(vm.editable).toBe(false)
    expect(vm.canComplete).toBe(false)
    vm.$destroy()
  })

  it('filters differences separately from empty actual counts and keeps edits across pages', () => {
    const vm = new Vue(Detail)
    vm.rows = [
      { productCode: '01', input: '0', actualBoxes: null, difference: null },
      { productCode: '02', input: '0', actualBoxes: '0', difference: '-2' },
      { productCode: '03', input: '2.5', actualBoxes: '2.5', difference: '0' }
    ]
    vm.onlyDifferences = true
    expect(vm.filteredRows.map(row => row.productCode)).toEqual(['02'])
    expect(vm.changed.map(row => row.productCode)).toEqual(['01'])
    vm.$destroy()
  })

  it('keeps multipart import data intact and attaches the revision to the request', async () => {
    const http = jest.fn(() => Promise.resolve({ data: { code: 0 } }))
    http.adornUrl = url => url
    http.adornParams = params => params
    const payload = new FormData()
    payload.append('file', new Blob(['stocktake']), 'template.xlsx')
    await stocktakeRequest({ $http: http }, '/1/import', { method: 'post', data: payload, params: { revision: 2 } })
    expect(http).toHaveBeenCalledWith({ url: '/erp/stocktake/1/import', method: 'post', data: payload, params: { revision: 2 } })
  })

  it('shows deletion only for drafts and with the independent permission', () => {
    const canDelete = Stocktake.methods.canDelete
    const draft = { completedAt: null }
    expect(canDelete.call({ isAuth: key => key === 'erp:stocktake:edit' }, draft)).toBe(false)
    const permitted = { isAuth: key => key === 'erp:stocktake:delete' }
    expect(canDelete.call(permitted, draft)).toBe(true)
    expect(canDelete.call(permitted, { completedAt: '2026-12-08 10:00:00' })).toBe(false)
  })

  it('requires confirmation and sends the displayed revision before refreshing the list', async () => {
    const task = { id: '45', revision: 6, completedAt: null }
    const http = jest.fn(() => Promise.resolve({ data: { code: 0 } }))
    http.adornUrl = url => url
    http.adornParams = params => params
    const vm = {
      deleting: '',
      page: 2,
      canDelete: () => true,
      $confirm: jest.fn(() => Promise.reject(new Error('cancel'))),
      $message: { success: jest.fn(), error: jest.fn() },
      $http: http,
      load: jest.fn()
    }
    await Stocktake.methods.deleteTask.call(vm, task)
    expect(http).not.toHaveBeenCalled()
    expect(vm.deleting).toBe('')
    vm.$confirm.mockImplementation(() => Promise.resolve())
    await Stocktake.methods.deleteTask.call(vm, task)
    expect(http.mock.calls[0][0].url).toBe('/erp/stocktake/45/delete')
    expect(http.mock.calls[0][0].params).toEqual({ revision: 6 })
    expect(vm.load).toHaveBeenCalledWith(2)
    expect(vm.deleting).toBe('')
  })
})
