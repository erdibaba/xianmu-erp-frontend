import fs from 'fs'
import path from 'path'
import Vue from 'vue'

const compiler = require('vue-template-compiler')
const Table = require('element-ui/lib/table').default
const TableColumn = require('element-ui/lib/table-column').default
const source = fs.readFileSync(path.resolve(__dirname, '../../../src/views/modules/erp/sale-order-dialog.vue'), 'utf8')

test('fits all first-table product summary columns at desktop and small laptop widths', async () => {
  const dialog = source.slice(source.indexOf('title="By产品销售汇总"'))
  const tableMarkup = dialog.match(/<el-table\s[^]*?<\/el-table>/)[0]
  expect(dialog.split('<el-table')[0]).toContain('width="min(1120px, 96vw)"')
  expect(tableMarkup).toContain('ref="spotSalesSummary"')
  const compiled = compiler.compileToFunctions(tableMarkup)
  const vm = new Vue({
    components: { ElTable: Table, ElTableColumn: TableColumn },
    data: () => ({ dataForm: { itemList: [] } }),
    render: compiled.render,
    staticRenderFns: compiled.staticRenderFns
  }).$mount()
  await Vue.nextTick()
  await Vue.nextTick()
  const table = vm.$refs.spotSalesSummary
  const columns = table.store.states.columns
  expect(columns.map(column => column.label)).toContain('销售价（元/千克）')
  expect(columns.every(column => column.property || column.type === 'index' || column.label)).toBe(true)
  table.layout.scrollY = true
  table.layout.gutterWidth = 17
  let width = 984
  Object.defineProperty(table.$el, 'clientWidth', { get: () => width })
  table.layout.updateColumnsWidth()
  expect(table.layout.scrollX).toBe(false)
  width = 696
  table.layout.updateColumnsWidth()
  expect(table.layout.scrollX).toBe(false)
  vm.$destroy()
})
