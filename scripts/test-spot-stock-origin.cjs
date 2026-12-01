const assert = require('assert')
const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')
const { template, script } = compiler.parseComponent(fs.readFileSync(path.join(__dirname, '../src/views/modules/erp/inventory.vue'), 'utf8'))
assert.deepStrictEqual(compiler.compile(template.content).errors, [])
assert.strictEqual((template.content.match(/label="库存来源"/g) || []).length, 3)
assert.strictEqual((template.content.match(/退货余箱（含占用）/g) || []).length, 2)
assert(template.content.includes("scope.row.stockReturnOrderNo || '待核实'"))
const page = new Function('freshPackagingLabel', 'axios', 'PresaleInventory', script.content.replace(/^\s*import .*$/gm, '').replace('export default', 'return'))(() => '', {}, {})
const rows = [{ stockOrigin: 'INBOUND' }, { stockOrigin: 'SALE_RETURN' }, { stockOrigin: 'UNKNOWN' }]
const state = { batchList: rows, currentBatchType: 'spot', batchOriginFilter: 'ALL' }
assert.strictEqual(page.computed.visibleBatchList.call(state), rows)
state.batchOriginFilter = 'SALE_RETURN'
assert.deepStrictEqual(page.computed.visibleBatchList.call(state), [rows[1]])
state.currentBatchType = 'futures'
assert.strictEqual(page.computed.visibleBatchList.call(state), rows)
assert.strictEqual(page.methods.stockOriginText('MIXED'), '混合来源')
assert.strictEqual(page.methods.returnBoxesText(null), '待核实')
assert.strictEqual(page.methods.returnBoxesText(0), 0)
assert.strictEqual(page.methods.returnWeightText(undefined), '—')
assert.strictEqual(page.methods.returnWeightText.call({formatWeight: page.methods.formatWeight}, 20.9), '20.90')
console.log('PASS: spot and cabinet sources, detail filter and order number, unknown and zero handling')
