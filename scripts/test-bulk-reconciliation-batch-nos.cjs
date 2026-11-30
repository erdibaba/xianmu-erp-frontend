const assert = require('assert')
const fs = require('fs')
const compiler = require('vue-template-compiler')

const component = compiler.parseComponent(fs.readFileSync('src/views/modules/erp/fee-reconciliation-bulk.vue', 'utf8'))
const template = compiler.compile(component.template.content)
assert.deepStrictEqual(template.errors, [])
const script = component.script.content.replace(/^import .*$/gm, '').replace('export default', 'return')
const page = new Function('VoucherBankSelect', script)({})
const batchNos = page.methods.involvedBatchNos

const groups = [
  { status: '一致', details: [{ batchNo: 'CK-101-01' }] },
  { status: '箱数、计费重量或应付有差异', details: [{ batchNo: 'CK-102-01' }, { batchNo: 'CK-103-01' }, { batchNo: ' CK-102-01 ' }] },
  { status: '厂号待确认', details: [], factoryOptions: ['ME52'] }
]
assert.deepStrictEqual(groups.map(row => batchNos(row.details)), ['CK-101-01', 'CK-102-01、CK-103-01', '—'])
assert.strictEqual(batchNos([{ batchNo: null }, { batchNo: ' ' }]), '—')
assert.strictEqual(batchNos(undefined), '—')

function find (node, predicate) {
  if (predicate(node)) return node
  for (const child of node.children || []) {
    const match = find(child, predicate)
    if (match) return match
  }
}

const goods = find(template.ast, node => node.tag === 'el-table' && node.attrsMap[':data'] === 'goods')
const columns = goods.children.filter(node => node.tag === 'el-table-column')
const index = columns.findIndex(node => node.attrsMap.label === '涉及出库批次号')
assert.strictEqual(columns[index - 1].attrsMap.label, '外商合同号')
assert.strictEqual(columns[index + 1].attrsMap.label, '柜号')
assert(Object.prototype.hasOwnProperty.call(columns[index].attrsMap, 'show-overflow-tooltip'))
assert(template.render.includes('involvedBatchNos(scope.row.details)'))
console.log('PASS: batch column position, overflow tooltip, deduplication, and unmatched rows')
