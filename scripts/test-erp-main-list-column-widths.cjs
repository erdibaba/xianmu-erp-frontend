const assert = require('assert')
const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')

function findTable (node, amountLabel) {
  if (node.tag === 'el-table' && node.children.some(child => child.tag === 'el-table-column' && child.attrsMap.label === amountLabel)) return node
  for (const child of node.children || []) {
    const table = findTable(child, amountLabel)
    if (table) return table
  }
}

function mainTable (name, amountLabel, operationWidth, hasEstimateNote) {
  const file = path.join(__dirname, '../src/views/modules/erp', name + '.vue')
  const { template } = compiler.parseComponent(fs.readFileSync(file, 'utf8'))
  const { ast, errors } = compiler.compile(template.content)
  assert.deepStrictEqual(errors, [], name)
  const table = findTable(ast, amountLabel)
  assert(table, name + ': main table')
  const column = label => table.children.find(node => node.tag === 'el-table-column' && node.attrsMap.label === label).attrsMap

  const amount = column(amountLabel)
  assert.strictEqual(amount.width, '140', name)
  assert.strictEqual(amount['min-width'], undefined, name)
  assert.strictEqual(amount.align, 'right', name)
  assert.strictEqual(amount['show-overflow-tooltip'], '', name)
  const operation = column('操作')
  assert.strictEqual(operation.fixed, 'right', name)
  assert.strictEqual(operation.width, operationWidth, name)
  if (hasEstimateNote) {
    const siblings = table.parent.children
    const noteIndex = siblings.findIndex(node => node.tag === 'outbound-sale-amount-note')
    assert(noteIndex >= 0 && noteIndex < siblings.indexOf(table), name)
  }
  return column
}

const funder = mainTable('fee-reconciliation', '销售金额（元）', '275', true)
const nonFunder = mainTable('non-funder-outbound', '销售金额（元）', '170', true)
const sales = mainTable('sales-order', '销售总金额', '280', false)
assert.strictEqual(funder('完成时间').width, '160')
assert.strictEqual(nonFunder('出库批次日期').width, '115')
assert.strictEqual(sales('销售总箱数').width, '105')
assert.strictEqual(funder('确认函合同号')['show-overflow-tooltip'], '')
console.log('PASS: compact amount columns, original operations and estimate note, and long-text overflow')
