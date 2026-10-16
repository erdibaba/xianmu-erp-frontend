const assert = require('assert')
const fs = require('fs')
const compiler = require('vue-template-compiler')
const load = name => {
  const source = fs.readFileSync(`src/views/modules/erp/${name}.vue`, 'utf8')
  const parsed = compiler.parseComponent(source)
  assert.deepEqual(compiler.compile(parsed.template.content).errors, [])
  return new Function('FormData', parsed.script.content.replace('export default', 'return'))(class { append () {} })
}
const editor = load('spot-financing-deposit-editor')
const page = load('spot-financing')
const contracts = [{ confirmId: 1, confirmContractNo: 'B1/1' }, { confirmId: 2, confirmContractNo: 'B2/1' }]
function fixture () {
  const ctx = { ...editor.data(), value: [], contracts, disabled: false, errors: [], $message: { warning () {}, error () {} } }
  ctx.$emit = (type, value) => { if (type === 'input') ctx.value = value }
  for (const [name, fn] of Object.entries(editor.methods)) ctx[name] = fn.bind(ctx)
  Object.defineProperty(ctx, 'busy', { get: () => ctx.pending > 0 })
  editor.created.call(ctx)
  return ctx
}
async function main () {
  const ctx = fixture()
  ctx.addPayment()
  const payment = ctx.value[0]
  payment.confirmedAmount = 0.3; payment.paymentDate = '2026-10-16'; payment.files = [{ filePath: 'a', fileName: 'a.pdf' }]
  payment.allocationList[0].amount = 0.1; payment.allocationList[1].amount = 0.2
  assert.equal(ctx.validate(), '')
  payment.allocationList[1].amount = 0.19
  assert.match(ctx.validate(), /必须等于/)
  payment.allocationList[1].amount = undefined; payment.confirmedAmount = 0.1
  assert.match(ctx.validate(true), /每个融资合同/)
  assert.equal(ctx.validate(false), '')
  assert.equal(ctx.payload()[0].allocationList.length, 1)
  assert(!('_queue' in ctx.payload()[0]))
  ctx.addPayment(contracts[1])
  ctx.value[1].confirmedAmount = 100; ctx.value[1].paymentDate = '2026-10-16'; ctx.value[1].files = [{ filePath: 'a' }]; ctx.value[1].allocationList[0].amount = 100
  assert.match(ctx.validate(), /重复/)
  ctx.value[1].files[0].filePath = 'b'; payment.serialNo = 'BANK-1'; ctx.value[1].serialNo = ' BANK-1 '
  assert.match(ctx.validate(), /流水号重复/)
  ctx.value[1].serialNo = 'BANK-2'
  assert.equal(ctx.validate(), '')
  ctx.contracts = [contracts[1]]
  editor.watch.contracts.call(ctx)
  assert(ctx.value.every(p => p.allocationList.every(row => row.confirmId === 2)))
  assert.equal(ctx.cents(0.001), null)
  assert.equal(ctx.cents(-1), null)
  assert.equal(ctx.cents(Infinity), null)
  assert.equal(ctx.cents(0.3), 30)
  const reopened = { ...ctx, nextKey: 0 }
  editor.created.call(reopened)
  assert.equal(reopened.nextKey, 2)

  const uploads = fixture(); uploads.addPayment(contracts[0]); const first = uploads.value[0]
  let calls = 0
  uploads.$http = async () => ({ data: { code: 0, voucher: { filePath: 'file' + (++calls), fileName: 'file.pdf', recognizedAmount: calls * 100, paymentDate: '2026-10-16' } } })
  uploads.$http.adornUrl = value => value
  uploads.upload(first, { file: { name: 'a.pdf', size: 1 } })
  uploads.upload(first, { file: { name: 'b.pdf', size: 1 } })
  assert(uploads.busy)
  assert.match(uploads.validate(), /等待/)
  await first._queue
  assert.equal(first.files.length, 2)
  assert.equal(first.confirmedAmount, 100)
  assert.equal(first.allocationList[0].amount, 100)
  assert(!uploads.busy)
  first.confirmedAmount = 150; first.files = []
  uploads.upload(first, { file: { name: 'c.pdf', size: 1 } }); await first._queue
  assert.equal(first.confirmedAmount, 150)

  let resolve
  uploads.$http = () => new Promise(r => { resolve = r }); uploads.$http.adornUrl = value => value
  uploads.upload(first, { file: { name: 'late.pdf', size: 1 } })
  await Promise.resolve(); await Promise.resolve()
  editor.beforeDestroy.call(uploads)
  resolve({ data: { code: 0, voucher: { filePath: 'late', recognizedAmount: 999 } } })
  await first._queue
  assert.equal(first.files.length, 1)

  let posts = 0; let finish
  const vm = { depositData: { id: 9 }, depositSaving: false, depositBusy: false, depositLoading: false, $refs: { supplementDeposit: { validate: () => '', payload: () => [{ confirmedAmount: 100 }] } }, $message: { success () {}, error () {} }, getDataList () {} }
  Object.assign(vm, page.methods)
  vm.$http = config => { posts++; assert(Array.isArray(JSON.parse(config.data))); return new Promise(r => { finish = r }) }
  vm.$http.adornUrl = x => x; vm.$http.adornData = (x, defaultParams) => { assert.equal(defaultParams, false); return JSON.stringify(x) }
  vm.saveDeposit(); vm.saveDeposit()
  assert.equal(posts, 1)
  finish({ data: { code: 0 } }); await new Promise(resolve => setImmediate(resolve))
  assert.equal(vm.depositSaving, false)
  assert.equal(page.methods.emptyForm().depositRequired, 0)
  const normal = { financeForm: { depositRequired: 0 } }
  assert(page.methods.validateDeposit.call(normal))
  console.log('PASS: deposit template, exact allocation, required contracts, partial supplement, duplicates, cents, multiple attachments, stale uploads, reopened keys, payload and submit lock')
}
main().then(() => process.exit(0)).catch(error => { console.error(error); process.exit(1) })
