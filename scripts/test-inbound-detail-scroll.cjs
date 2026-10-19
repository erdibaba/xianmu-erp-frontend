const fs = require('fs')
const assert = require('assert')
const compiler = require('vue-template-compiler')
const source = compiler.parseComponent(fs.readFileSync('src/views/modules/erp/inbound-order-dialog.vue', 'utf8'))
assert.deepStrictEqual(compiler.compile(source.template.content).errors, [])
const options = new Function(source.script.content.replace('export default', 'return'))()
assert(source.template.content.includes('@opened="onDialogOpened"'))
const style = source.styles[0].content.match(/\.inbound-order-dialog\s*\{([^}]+)\}/)[1]
assert(/overflow-y:\s*auto/.test(style))
assert(!/overflow:\s*hidden/.test(style))

function fixture (height, tableTop, bodyBottom, scrollTop = 0) {
  global.window = { innerHeight: height }
  const ctx = {
    skuTableHeight: 300,
    $nextTick: fn => fn(),
    $refs: {
      dialogBody: { scrollTop, getBoundingClientRect: () => ({ bottom: bodyBottom }) },
      skuTable: { $el: { getBoundingClientRect: () => ({ top: tableTop }) }, doLayout: () => ctx.layouts++ }
    },
    layouts: 0
  }
  for (const [key, method] of Object.entries(options.methods)) ctx[key] = method.bind(ctx)
  return ctx
}

const small = fixture(640, 490, 510)
small.updateSkuTableHeight()
assert.strictEqual(small.skuTableHeight, 180)
assert.strictEqual(small.layouts, 1)
const large = fixture(1200, 420, 1040)
large.updateSkuTableHeight()
assert.strictEqual(large.skuTableHeight, 460)
const normal = fixture(900, 450, 700)
normal.updateSkuTableHeight()
assert.strictEqual(normal.skuTableHeight, 238)
const scrolled = fixture(900, 300, 700, 150)
scrolled.updateSkuTableHeight()
assert.strictEqual(scrolled.skuTableHeight, normal.skuTableHeight)
scrolled.onDialogOpened()
assert.strictEqual(scrolled.$refs.dialogBody.scrollTop, 0)
const notMounted = fixture(500, 0, 0)
notMounted.$refs = {}
notMounted.updateSkuTableHeight()
assert.strictEqual(notMounted.skuTableHeight, 180)
console.log('PASS: outer form scroll, opened layout, viewport bounds, scrolled position stability and missing refs')
process.exit(0)
