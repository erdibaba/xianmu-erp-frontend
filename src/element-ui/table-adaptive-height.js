import floatingTableScroll from './table-floating-scroll'

const ROW_LIMIT = 10
const ATTRIBUTE = 'data-erp-adaptive-rows'

const pixels = value => {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : Infinity
  return typeof value === 'string' && /^\d+(\.\d+)?(px)?$/.test(value.trim()) ? Number.parseFloat(value) : Infinity
}
const minimum = values => Math.min(...values.map(pixels))
const heightOf = element => element ? element.getBoundingClientRect().height : 0

export function adaptiveHeightPlan (measurement, baseline, promoted = false) {
  const rows = measurement.rows
  const sample = rows.slice(0, ROW_LIMIT)
  const average = sample.length ? sample.reduce((sum, row) => sum + row.height, 0) / sample.length : measurement.defaultRowHeight
  const rowHeight = sample.reduce((sum, row) => sum + row.height + row.expanded, 0)
  const tenRows = rowHeight + Math.max(0, ROW_LIMIT - sample.length) * average
  const capacity = Math.min(baseline.bodyLimit, baseline.rootLimit - measurement.header - measurement.footer - measurement.border) - measurement.scrollbar
  if (!promoted && (!Number.isFinite(capacity) || capacity + 1 >= tenRows)) return null
  const content = rows.length ? rowHeight + (rows.length <= ROW_LIMIT ? measurement.append : 0) : measurement.empty
  return { height: Math.ceil(measurement.header + measurement.footer + measurement.border + content + measurement.scrollbar) }
}

function measure (vm) {
  const root = vm.$el
  const body = vm.$refs.bodyWrapper
  const table = body && body.querySelector('.el-table__body')
  if (!root || !body || !table || !root.getBoundingClientRect().width) return null
  const rows = []
  const tbody = table.tBodies[0]
  const children = tbody ? tbody.children : []
  for (let index = 0; index < children.length; index++) {
    const row = children[index]
    if (row.style.display === 'none') continue
    const height = heightOf(row)
    if (!height) continue
    if (row.classList.contains('el-table__row')) rows.push({ height, expanded: 0 })
    else if (rows.length && row.querySelector('.el-table__expanded-cell')) rows[rows.length - 1].expanded += height
    if (rows.length > ROW_LIMIT) break
  }
  const style = window.getComputedStyle(root)
  const bodyStyle = window.getComputedStyle(body)
  const header = vm.showHeader ? heightOf(vm.$refs.headerWrapper) : 0
  const footer = vm.showSummary && rows.length ? heightOf(vm.$refs.footerWrapper) : 0
  const border = (Number.parseFloat(style.borderTopWidth) || 0) + (Number.parseFloat(style.borderBottomWidth) || 0)
  const append = heightOf(vm.$refs.appendWrapper)
  const scrollbar = vm.layout.scrollX ? vm.layout.gutterWidth : 0
  const contentHeight = heightOf(table) + append
  const rootHeight = heightOf(root)
  const bodyHeight = body.clientHeight
  const declaredHeight = pixels(vm.height)
  const rootLimits = [declaredHeight, pixels(vm.maxHeight), pixels(style.maxHeight), pixels(root.style.height)]
  // Also detect CSS-only viewports and flex containers that squeezed a declared height.
  if ((rows.length && rootHeight > header + footer + contentHeight + scrollbar + border + 2) ||
      rootHeight + 2 < header + footer + bodyHeight + scrollbar + border ||
      (Number.isFinite(declaredHeight) && rootHeight + 2 < declaredHeight)) rootLimits.push(rootHeight)
  const bodyLimits = [pixels(bodyStyle.maxHeight)]
  if (rows.length && (body.scrollHeight > bodyHeight + 2 || bodyHeight > contentHeight + 2)) bodyLimits.push(bodyHeight + scrollbar)
  return {
    rows,
    header,
    footer,
    border,
    append,
    scrollbar,
    empty: Math.max(60, heightOf(vm.$refs.emptyBlock && vm.$refs.emptyBlock.firstElementChild)),
    defaultRowHeight: { mini: 35, small: 39, medium: 43 }[vm.tableSize] || 47,
    baseline: { rootLimit: minimum(rootLimits), bodyLimit: minimum(bodyLimits) },
    signature: [vm.height, vm.maxHeight, window.innerWidth, window.innerHeight].join('|')
  }
}

function originalStyles (root) {
  return ['height', 'max-height'].map(name => [name, root.style.getPropertyValue(name), root.style.getPropertyPriority(name)])
}

function restore (vm) {
  const state = vm._erpAdaptiveRows
  if (!state || !state.promoted) return
  state.promoted = false
  vm.erpAdaptiveRowsActive = false
  vm.$el.removeAttribute(ATTRIBUTE)
  state.styles.forEach(([name, value, priority]) => {
    if (value) vm.$el.style.setProperty(name, value, priority)
    else vm.$el.style.removeProperty(name)
  })
  vm.layout.height = null
  if (vm.height !== undefined && vm.height !== null && vm.height !== '') vm.layout.setHeight(vm.height)
  if (vm.maxHeight !== undefined && vm.maxHeight !== null && vm.maxHeight !== '') vm.layout.setMaxHeight(vm.maxHeight)
  vm.doLayout()
}

function observe (vm) {
  const state = vm._erpAdaptiveRows
  if (!state || !state.resizeObserver) return
  const body = vm.$refs.bodyWrapper
  const targets = [vm.$el, body && body.querySelector('.el-table__body'), vm.$refs.headerWrapper, vm.$refs.footerWrapper, vm.$refs.emptyBlock].filter(Boolean)
  if (targets.length === state.targets.length && targets.every((target, index) => target === state.targets[index])) return
  state.resizeObserver.disconnect()
  state.targets = targets
  targets.forEach(target => state.resizeObserver.observe(target))
}

function update (vm) {
  const state = vm._erpAdaptiveRows
  if (!state || state.disposed) return
  state.queued = false
  state.frame = null
  const measurement = measure(vm)
  if (!measurement) return
  observe(vm)
  if (state.signature && state.signature !== measurement.signature) state.reset = true
  if (state.reset) {
    state.reset = false
    state.baseline = null
    state.signature = measurement.signature
    if (state.promoted) {
      restore(vm)
      queue(vm)
      return
    }
  }
  if (!state.baseline) {
    state.baseline = measurement.baseline
    state.signature = measurement.signature
    state.styles = originalStyles(vm.$el)
  }
  const plan = adaptiveHeightPlan(measurement, state.baseline, state.promoted)
  if (!plan) return
  const changed = !state.promoted || Math.abs(heightOf(vm.$el) - plan.height) > 1 || vm.layout.height !== plan.height
  if (!changed) return
  state.promoted = true
  vm.erpAdaptiveRowsActive = true
  vm.$el.setAttribute(ATTRIBUTE, 'true')
  vm.$el.style.maxHeight = 'none'
  vm.layout.setHeight(plan.height)
  vm.$nextTick(() => {
    if (!state.disposed) vm.doLayout()
  })
}

function queue (vm, reset = false) {
  const state = vm._erpAdaptiveRows
  if (!state || state.disposed) return
  state.reset = state.reset || reset
  if (state.queued) return
  state.queued = true
  vm.$nextTick(() => {
    if (state.disposed) return
    const schedule = window.requestAnimationFrame || (callback => window.setTimeout(callback, 16))
    state.frame = schedule(() => update(vm))
  })
}

export default function adaptiveTable (Table) {
  const native = Table.options || Table
  return {
    name: 'ElTable',
    extends: Table,
    mixins: [floatingTableScroll],
    data () { return { erpAdaptiveRowsActive: false } },
    computed: {
      shouldUpdateHeight () { return this.erpAdaptiveRowsActive || native.computed.shouldUpdateHeight.call(this) },
      bodyHeight () {
        return this.erpAdaptiveRowsActive
          ? { height: this.layout.bodyHeight + 'px', maxHeight: 'none' }
          : native.computed.bodyHeight.call(this)
      },
      fixedBodyHeight () {
        return this.erpAdaptiveRowsActive
          ? { height: this.layout.fixedBodyHeight + 'px', maxHeight: 'none' }
          : native.computed.fixedBodyHeight.call(this)
      },
      fixedHeight () {
        return this.erpAdaptiveRowsActive
          ? { height: (this.showSummary ? this.layout.tableHeight : this.layout.viewportHeight) + 'px' }
          : native.computed.fixedHeight.call(this)
      }
    },
    watch: {
      height () { queue(this, true) },
      maxHeight () { queue(this, true) },
      data () { queue(this) }
    },
    methods: {
      doLayout () {
        native.methods.doLayout.call(this)
        queue(this)
      },
      refreshAdaptiveRows () { queue(this, true) }
    },
    mounted () {
      const state = this._erpAdaptiveRows = { queued: false, disposed: false, reset: false, promoted: false, baseline: null, targets: [], styles: [] }
      state.resize = () => queue(this, true)
      window.addEventListener('resize', state.resize)
      if (window.ResizeObserver) state.resizeObserver = new window.ResizeObserver(() => queue(this))
      const body = this.$refs.bodyWrapper
      if (window.MutationObserver && body) {
        state.mutations = new window.MutationObserver(() => queue(this))
        state.mutations.observe(body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'rowspan', 'colspan'] })
      }
      observe(this)
      queue(this)
    },
    updated () { queue(this) },
    activated () { queue(this, true) },
    beforeDestroy () {
      const state = this._erpAdaptiveRows
      if (!state) return
      state.disposed = true
      window.removeEventListener('resize', state.resize)
      if (state.frame !== null) {
        if (window.cancelAnimationFrame) window.cancelAnimationFrame(state.frame)
        else window.clearTimeout(state.frame)
      }
      if (state.resizeObserver) state.resizeObserver.disconnect()
      if (state.mutations) state.mutations.disconnect()
    }
  }
}
