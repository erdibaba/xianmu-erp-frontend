import adaptiveTable, { adaptiveHeightPlan } from '@/element-ui/table-adaptive-height'
import fs from 'fs'
import path from 'path'

const measurement = (count, extra = {}) => Object.assign({
  rows: Array.from({ length: count }, () => ({ height: 44, expanded: 0 })),
  header: 44,
  footer: 0,
  border: 2,
  append: 0,
  scrollbar: 17,
  empty: 60,
  defaultRowHeight: 44
}, extra)
const short = { rootLimit: 300, bodyLimit: Infinity }

describe('shared adaptive table height', () => {
  it('registers the shared component and styles for all application tables', () => {
    const root = path.resolve(__dirname, '../../..')
    expect(fs.readFileSync(path.join(root, 'src/element-ui/index.js'), 'utf8')).toContain('Vue.component(ElementTable.name, adaptiveTable(ElementTable))')
    expect(fs.readFileSync(path.join(root, 'src/assets/scss/index.scss'), 'utf8')).toContain('@import "table-adaptive-height"')
  })
  it('preserves existing ten-row and larger viewports even with few or no records', () => {
    for (const count of [0, 1, 3, 10, 30]) {
      expect(adaptiveHeightPlan(measurement(count), { rootLimit: 640, bodyLimit: Infinity })).toBe(null)
      expect(adaptiveHeightPlan(measurement(count), { rootLimit: Infinity, bodyLimit: 600 })).toBe(null)
    }
  })
  it('does not constrain already natural auto-height tables', () => {
    for (const count of [0, 3, 30]) expect(adaptiveHeightPlan(measurement(count), { rootLimit: Infinity, bodyLimit: Infinity })).toBe(null)
  })
  it('grows a short table only to its actual three or eight rows', () => {
    expect(adaptiveHeightPlan(measurement(3), short)).toEqual({ height: 195 })
    expect(adaptiveHeightPlan(measurement(8), short)).toEqual({ height: 415 })
  })
  it('reserves ten complete rows plus the horizontal scrollbar and no more data rows', () => {
    for (const count of [10, 11, 30, 1000]) expect(adaptiveHeightPlan(measurement(count), short)).toEqual({ height: 503 })
  })
  it('handles body-only CSS limits as well as root height and max-height', () => {
    expect(adaptiveHeightPlan(measurement(20), { rootLimit: Infinity, bodyLimit: 220 })).toEqual({ height: 503 })
    expect(adaptiveHeightPlan(measurement(20), { rootLimit: 640, bodyLimit: 220 })).toEqual({ height: 503 })
    expect(adaptiveHeightPlan(measurement(10), { rootLimit: 503, bodyLimit: Infinity })).toBe(null)
    expect(adaptiveHeightPlan(measurement(10), { rootLimit: 490, bodyLimit: Infinity })).toEqual({ height: 503 })
  })
  it('does not count multi-row headers or the summary as data rows', () => {
    expect(adaptiveHeightPlan(measurement(20, { header: 88, footer: 50 }), short)).toEqual({ height: 597 })
  })
  it('counts actual variable row heights rather than assuming all tables have the same row size', () => {
    const value = measurement(15)
    value.rows[0].height = 90
    value.rows[5].height = 70
    expect(adaptiveHeightPlan(value, short)).toEqual({ height: 575 })
  })
  it('includes an expanded panel without treating its nested rows as extra parent records', () => {
    const value = measurement(20)
    value.rows[2].expanded = 240
    value.rows[12].expanded = 700
    expect(adaptiveHeightPlan(value, short)).toEqual({ height: 743 })
  })
  it('keeps the append area when all records fit, not in front of the first ten records', () => {
    expect(adaptiveHeightPlan(measurement(3, { append: 50 }), short)).toEqual({ height: 245 })
    expect(adaptiveHeightPlan(measurement(20, { append: 50 }), short)).toEqual({ height: 503 })
  })
  it('uses an ordinary empty-state height instead of ten blank rows', () => {
    expect(adaptiveHeightPlan(measurement(0, { scrollbar: 0 }), short)).toEqual({ height: 106 })
  })
  it('keeps an adapted table stable when records shrink or row heights change', () => {
    expect(adaptiveHeightPlan(measurement(1, { rows: [{ height: 20, expanded: 0 }] }), short, true)).toEqual({ height: 83 })
    expect(adaptiveHeightPlan(measurement(0), short, true)).toEqual({ height: 123 })
  })
  it('does not modify data, row metrics, pagination or caller configuration', () => {
    const value = measurement(20)
    const saved = JSON.stringify(value)
    adaptiveHeightPlan(value, short)
    expect(JSON.stringify(value)).toBe(saved)
    expect(short).toEqual({ rootLimit: 300, bodyLimit: Infinity })
  })
  it('extends the native component, retaining parent refs and original computed rules until needed', () => {
    const native = { computed: {}, methods: { doLayout: jest.fn() } }
    for (const key of ['shouldUpdateHeight', 'bodyHeight', 'fixedBodyHeight', 'fixedHeight']) native.computed[key] = jest.fn(() => key)
    const component = adaptiveTable(native)
    expect(component.extends).toBe(native)
    const vm = { erpAdaptiveRowsActive: false }
    for (const key of Object.keys(native.computed)) expect(component.computed[key].call(vm)).toBe(key)
    vm.erpAdaptiveRowsActive = true
    vm.layout = { bodyHeight: 459, fixedBodyHeight: 442, tableHeight: 503, viewportHeight: 486 }
    expect(component.computed.bodyHeight.call(vm)).toEqual({ height: '459px', maxHeight: 'none' })
    expect(component.computed.fixedBodyHeight.call(vm)).toEqual({ height: '442px', maxHeight: 'none' })
    expect(component.computed.fixedHeight.call(vm)).toEqual({ height: '486px' })
    vm.showSummary = true
    expect(component.computed.fixedHeight.call(vm)).toEqual({ height: '503px' })
  })
  it('disconnects resize and mutation observers and removes the listener on destruction', () => {
    const resize = () => {}
    const state = { frame: null, resize, resizeObserver: { disconnect: jest.fn() }, mutations: { disconnect: jest.fn() } }
    const remove = jest.spyOn(window, 'removeEventListener')
    adaptiveTable({}).beforeDestroy.call({ _erpAdaptiveRows: state })
    expect(state.disposed).toBe(true)
    expect(state.resizeObserver.disconnect).toHaveBeenCalledTimes(1)
    expect(state.mutations.disconnect).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith('resize', resize)
    remove.mockRestore()
  })
})
