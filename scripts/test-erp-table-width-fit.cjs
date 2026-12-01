const assert = require('assert')
const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')

function columns (name) {
  const source = fs.readFileSync(path.join(__dirname, '../src/views/modules/erp', name + '.vue'), 'utf8')
  const { template } = compiler.parseComponent(source)
  const { ast, errors } = compiler.compile(template.content)
  assert.deepStrictEqual(errors, [], name)
  const result = []
  const seen = new Set()
  function visit (node) {
    if (!node || seen.has(node)) return
    seen.add(node)
    if (node.tag === 'el-table-column') result.push(node.attrsMap)
    ;(node.children || []).forEach(visit)
    Object.values(node.scopedSlots || {}).forEach(visit)
    ;(node.ifConditions || []).forEach(condition => visit(condition.block))
  }
  visit(ast)
  return result
}

function fixed (column, width) {
  assert(column, 'Missing column')
  assert.strictEqual(column.width, String(width), column.label)
  assert.strictEqual(column['min-width'], undefined, column.label)
  assert.strictEqual(column['show-overflow-tooltip'], '', column.label)
}

const board = columns('confirm-shipment-board')
const purchasePrice = board.find(c => c.label === '含税采购价（元/KG）')
fixed(purchasePrice, 150)
assert.strictEqual(purchasePrice.align, 'right')
fixed(board.find(c => c.label === '销售单号'), 155)
fixed(board.find(c => c.label === '厂号'), 80)
assert.strictEqual(board.find(c => c.label === '市场流通名称')['min-width'], '150')
assert.strictEqual(board.find(c => c.label === '操作').width, '100')

const stock = columns('inventory')
const salePrices = stock.filter(c => c.prop === 'suggestedSalePriceText')
assert(salePrices.length >= 2)
salePrices.slice(0, 2).forEach(col => fixed(col, 155))

const presale = columns('presale-inventory')
fixed(presale.find(c => c.label === '产品编码'), 110)
assert.strictEqual(presale.find(c => c.label === '市场流通名称')['min-width'], '185')

const funderPayment = columns('funder-payment')
const splits = funderPayment.filter(c => c.label === '分摊打款金额')
assert(splits.some(c => c.width === '190'), 'Keep the payment input column wide')
fixed(splits.find(c => c.align === 'right'), 145)

console.log('PASS: compact prices, codes and contract numbers; long text, input and action widths retained')
