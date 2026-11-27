const assert = require('assert')
const fs = require('fs')
const path = require('path')
const compiler = require('vue-template-compiler')

const readVue = file => compiler.parseComponent(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'))
const filenames = [
  'src/components/outbound-sale-amount.vue',
  'src/components/outbound-voucher-button.vue',
  'src/components/outbound-vouchers-dialog.vue',
  'src/views/modules/erp/non-funder-outbound.vue',
  'src/views/modules/erp/fee-reconciliation.vue',
  'src/views/modules/erp/sales-order.vue',
  'src/components/outbound-sale-amount-note.vue'
]

for (const file of filenames) {
  const { template, script } = readVue(file)
  const { errors } = compiler.compile(template.content)
  assert.deepStrictEqual(errors, [], file)
  assert.doesNotThrow(() => new Function(script.content.replace(/^import .*$/gm, '').replace('export default', 'return')))
}

const button = new Function(readVue(filenames[1]).script.content.replace('export default', 'return'))()
for (const [deposit, slip, tone] of [
  [false, false, ''], [true, false, 'deposit-only'], [false, true, 'has-slip'], [true, true, 'has-slip']
]) {
  assert.strictEqual(button.computed.tone.call({ row: { hasDepositVoucher: deposit, hasBatchBankSlip: slip } }), tone)
}
const amount = readVue(filenames[0]).template.content
assert.ok(amount.includes('estimated-amount'))
assert.ok(!amount.includes('预计：') && !amount.includes('<small'))

const noticeComponent = readVue(filenames[6])
assert.strictEqual(compiler.compile(noticeComponent.template.content).ast.tag, 'small')
const note = new Function(noticeComponent.script.content.replace('export default', 'return'))()
const notice = rows => note.computed.notice.call({ rows })
const estimated = outboundBatchStatus => ({ saleAmount: 123.45, saleAmountEstimated: true, outboundBatchStatus })
assert.strictEqual(notice([]), '')
assert.strictEqual(notice([{ saleAmount: 123.45 }, { saleAmount: null, saleAmountEstimated: true }]), '')
assert.strictEqual(notice([estimated(0), estimated(1)]), '预计：出库批次未完成，按计划重量 × 销售价计算（红色金额）')
assert.strictEqual(notice([estimated(3)]), '预计：缺少生效出库回单，按计划重量 × 销售价计算（红色金额）')
assert.strictEqual(notice([estimated(2), estimated(3)]), '预计：出库批次未完成或缺少生效出库回单，按计划重量 × 销售价计算（红色金额）')

function findElement (node, match) {
  if (node.type !== 1) return null
  if (match(node)) return node
  return node.children.map(child => findElement(child, match)).find(Boolean)
}

for (const [file, rows] of [[filenames[3], 'rows'], [filenames[4], 'dataList']]) {
  const template = readVue(file).template.content
  const { ast } = compiler.compile(template)
  assert.strictEqual((template.match(/<outbound-sale-amount-note\b/g) || []).length, 1, file)
  const table = findElement(ast, node => node.tag === 'el-table' && node.attrsMap[':data'] === rows)
  assert.ok(table, file + ' list table is missing')
  const siblings = table.parent.children.filter(child => child.type === 1)
  const noteElement = siblings[siblings.indexOf(table) - 1]
  assert.ok(noteElement && noteElement.tag === 'outbound-sale-amount-note', file + ' estimate note must be above the table')
  assert.strictEqual(noteElement.attrsMap[':rows'], rows, file)
}
const nonFunder = readVue(filenames[3]).template.content
assert.ok(nonFunder.includes('scope="non-funder"') && nonFunder.includes('缺少出库日成本'))
const funder = readVue(filenames[4]).template.content
assert.ok(funder.includes('scope="funder"'))
assert.ok(funder.indexOf('label="资方核算金额"') < funder.indexOf('label="二批商销售渠道"'))
assert.ok(funder.indexOf('label="二批商销售渠道"') < funder.indexOf('prop="ownershipName"'))
assert.ok(!readVue(filenames[5]).template.content.includes('sendUploadNotice('))
console.log('PASS: Vue templates, voucher states, one estimate note above each list, and reconciliation columns')
process.exit(0)
