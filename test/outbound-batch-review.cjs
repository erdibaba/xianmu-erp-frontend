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
  'src/views/modules/erp/sales-order.vue'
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
assert.ok(readVue(filenames[0]).template.content.includes('预计：出库批次未完成，按计划重量 × 销售价计算'))
const nonFunder = readVue(filenames[3]).template.content
assert.ok(nonFunder.includes('scope="non-funder"') && nonFunder.includes('缺少出库日成本'))
const funder = readVue(filenames[4]).template.content
assert.ok(funder.includes('scope="funder"'))
assert.ok(funder.indexOf('label="资方核算金额"') < funder.indexOf('label="二批商销售渠道"'))
assert.ok(funder.indexOf('label="二批商销售渠道"') < funder.indexOf('prop="ownershipName"'))
assert.ok(!readVue(filenames[5]).template.content.includes('sendUploadNotice('))
console.log('PASS: six Vue templates, four voucher states, estimate note and reconciliation columns')
process.exit(0)
