const assert = require('assert')
const fs = require('fs')
const compiler = require('vue-template-compiler')

const helper = fs.readFileSync('src/views/modules/erp/packing-batch-weight.js', 'utf8')
const weight = new Function(helper.replace(/^export /gm, '') + '\nreturn { formatPackingBatchWeight, packingBatchWeightWarning }')()
const screen = compiler.parseComponent(fs.readFileSync('src/views/modules/erp/presale-order-dialog.vue', 'utf8'))
assert.deepStrictEqual(compiler.compile(screen.template.content).errors, [])
assert(screen.template.content.includes('v-model="batchScope.row.weight"'))
const methods = new Function('formatPackingBatchWeight', 'packingBatchWeightWarning', 'PresaleUploadDialog',
  screen.script.content.replace(/^import .*$/gm, '').replace('export default', 'return'))(
  weight.formatPackingBatchWeight, weight.packingBatchWeightWarning, {}).methods

const packingRow = () => ({
  productCode: '38020',
  factoryNo: 'ME52',
  totalWeight: 183.60,
  batchList: [{ boxCount: 2, weight: 17.49 }, { boxCount: 1, weight: 8.74 }, { boxCount: 6, weight: 52.46 }]
})

function setup (row, { cancel = false, locked = false } = {}) {
  const calls = []
  const vm = Object.assign({}, methods, {
    saveLoading: false,
    hasPackingData: true,
    dataForm: { packingInfo: { itemList: [row], coreLocked: locked } },
    validateEstimateRequired: () => true,
    validatePackingSelection: () => true,
    validatePackingRequired: () => true,
    applyArrivalReview: () => true,
    $refs: {},
    $message: { success: () => {} },
    $emit: () => {},
    $http: Object.assign(async ({ data }) => {
      calls.push(['save', data])
      return { data: { code: 0 } }
    }, { adornUrl: value => value, adornData: value => value }),
    $confirm: async (text) => {
      calls.push(['prompt', text])
      if (cancel) throw new Error('cancel')
    }
  })
  return { vm, calls }
}

async function run () {
  const row = packingRow()
  assert(weight.packingBatchWeightWarning(row).includes('78.69 KG，相差 104.91 KG'))
  assert.strictEqual(weight.formatPackingBatchWeight(null), '—')
  assert.strictEqual(weight.formatPackingBatchWeight(8.745), '8.75')
  assert.strictEqual(weight.packingBatchWeightWarning({ totalWeight: 0.3, batchList: [{ weight: 0.1 }, { weight: 0.2 }] }), '')
  assert.strictEqual(weight.packingBatchWeightWarning({ totalWeight: 1, batchList: [{ boxCount: 1, weight: 0 }] }), '')
  const canceled = setup(row, { cancel: true })
  canceled.vm.submitHandle()
  await new Promise(setImmediate)
  assert.deepStrictEqual(canceled.calls.map(call => call[0]), ['prompt'])
  assert.strictEqual(canceled.vm.activeTab, 'packing')
  assert.strictEqual(canceled.vm.saveLoading, false)
  const prompted = setup(row)
  prompted.vm.submitHandle()
  prompted.vm.submitHandle()
  await new Promise(setImmediate)
  assert.deepStrictEqual(prompted.calls.map(call => call[0]), ['prompt', 'save'])
  assert.deepStrictEqual(prompted.calls[1][1].packingInfo.itemList[0], row)

  for (const scenario of [setup(row, { locked: true }), setup(Object.assign(packingRow(), { totalWeight: 78.69 }))]) {
    scenario.vm.submitHandle()
    await new Promise(setImmediate)
    assert.deepStrictEqual(scenario.calls.map(call => call[0]), ['save'])
  }
  fs.writeSync(1, 'PASS: packing batch weight rendering, 38020 discrepancy, cancel, confirm, matching and locked records\n')
}

run().then(() => process.exit(0), error => {
  fs.writeSync(2, String(error.stack || error) + '\n')
  process.exit(1)
})
