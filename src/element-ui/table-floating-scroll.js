const TRACK_HEIGHT = 14
const MIN_THUMB = 24
const CLIPPING_OVERFLOW = /^(auto|scroll|hidden|clip|overlay)$/
const states = new Map()
let frame = null

const clamp = (value, lower, upper) => Math.min(upper, Math.max(lower, value))

function viewportBounds () {
  const viewport = window.visualViewport
  if (!viewport) {
    return { left: 0, top: 0, right: document.documentElement.clientWidth, bottom: document.documentElement.clientHeight }
  }
  return {
    left: viewport.offsetLeft,
    top: viewport.offsetTop,
    right: viewport.offsetLeft + viewport.width,
    bottom: viewport.offsetTop + viewport.height
  }
}

function clipBounds (body) {
  const visible = viewportBounds()
  let layer = 30
  let depth = 0
  // The root scrollbar belongs to the window. During dialogs, Element locks body overflow
  // even if body is scrolled while a fixed dialog stays at the top of the viewport.
  for (let parent = body.parentElement; parent && parent !== document.body && parent !== document.documentElement; parent = parent.parentElement) {
    depth++
    const style = window.getComputedStyle(parent)
    const contained = /\b(paint|strict|content)\b/.test(style.contain || '')
    const clipX = contained || CLIPPING_OVERFLOW.test(style.overflowX)
    const clipY = contained || CLIPPING_OVERFLOW.test(style.overflowY)
    if (clipX || clipY) {
      const rect = parent.getBoundingClientRect()
      const left = rect.left + parent.clientLeft
      const top = rect.top + parent.clientTop
      if (clipX) {
        visible.left = Math.max(visible.left, left)
        visible.right = Math.min(visible.right, left + parent.clientWidth)
      }
      if (clipY) {
        visible.top = Math.max(visible.top, top)
        visible.bottom = Math.min(visible.bottom, top + parent.clientHeight)
      }
    }
    // Match the stacking order of Element dialogs and other fixed overlays.
    if (style.position !== 'static') {
      const z = Number(style.zIndex)
      if (Number.isFinite(z)) layer = Math.max(layer, z + 1)
    }
  }
  return { visible, layer, depth }
}

export function floatingScrollGeometry (rect, visible, clientWidth, scrollWidth, scrollLeft) {
  const maxScroll = scrollWidth - clientWidth
  const left = Math.max(rect.left, visible.left)
  const top = Math.max(rect.top, visible.top)
  const right = Math.min(rect.left + clientWidth, visible.right)
  const bottom = Math.min(rect.bottom, visible.bottom)
  const width = right - left
  if (maxScroll <= 1 || rect.bottom <= visible.bottom + 1 || width < 48 || bottom - top < TRACK_HEIGHT + 3) return null
  const thumb = Math.min(width, Math.max(MIN_THUMB, width * clientWidth / scrollWidth))
  return {
    left,
    top: bottom - TRACK_HEIGHT,
    visibleTop: top,
    width,
    thumb,
    maxScroll,
    offset: clamp(scrollLeft / maxScroll, 0, 1) * (width - thumb)
  }
}

function geometryFor (body) {
  if (body.scrollWidth - body.clientWidth <= 1 || !body.clientHeight ||
      window.getComputedStyle(body).visibility !== 'visible') return null
  const rect = body.getBoundingClientRect()
  const { visible, layer, depth } = clipBounds(body)
  const geometry = floatingScrollGeometry(rect, visible, body.clientWidth, body.scrollWidth, body.scrollLeft)
  return geometry && Object.assign(geometry, { layer, depth })
}

function updateThumb (state, geometry) {
  state.thumb.style.width = geometry.thumb + 'px'
  state.thumb.style.transform = 'translateX(' + geometry.offset + 'px)'
  state.rail.setAttribute('aria-valuemax', geometry.maxScroll)
  state.rail.setAttribute('aria-valuenow', Math.round(clamp(state.body.scrollLeft, 0, geometry.maxScroll)))
}

function scrollByTrack (state, left) {
  const geometry = state.geometry
  if (!geometry || geometry.width <= geometry.thumb) return
  const offset = clamp(left, 0, geometry.width - geometry.thumb)
  state.body.scrollLeft = offset * geometry.maxScroll / (geometry.width - geometry.thumb)
  queueUpdate()
}

function wireControls (state) {
  const { rail, thumb, body } = state
  rail.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !state.geometry) return
    if (event.cancelable) event.preventDefault()
    const { left, width, thumb: thumbWidth } = state.geometry
    const x = clamp(event.clientX - left, 0, width)
    const onThumb = event.target === thumb
    state.drag = {
      pointer: event.pointerId,
      grab: onThumb ? x - state.geometry.offset : thumbWidth / 2
    }
    rail.focus({ preventScroll: true })
    if (rail.setPointerCapture) rail.setPointerCapture(event.pointerId)
    if (!onThumb) scrollByTrack(state, x - state.drag.grab)
  })
  rail.addEventListener('pointermove', event => {
    if (!state.drag || event.pointerId !== state.drag.pointer || !state.geometry) return
    scrollByTrack(state, event.clientX - state.geometry.left - state.drag.grab)
  })
  function stopDrag (event) {
    if (state.drag && event.pointerId === state.drag.pointer) state.drag = null
  }
  rail.addEventListener('pointerup', stopDrag)
  rail.addEventListener('pointercancel', stopDrag)
  rail.addEventListener('lostpointercapture', stopDrag)
  rail.addEventListener('keydown', event => {
    if (!state.geometry) return
    const page = body.clientWidth
    const current = body.scrollLeft
    const targets = {
      ArrowLeft: current - 40,
      ArrowRight: current + 40,
      PageUp: current - page,
      PageDown: current + page,
      Home: 0,
      End: state.geometry.maxScroll
    }
    if (!Object.prototype.hasOwnProperty.call(targets, event.key)) return
    event.preventDefault()
    body.scrollLeft = clamp(targets[event.key], 0, state.geometry.maxScroll)
    queueUpdate()
  })
  rail.addEventListener('wheel', event => {
    const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0)
    if (!delta) return
    if (event.cancelable) event.preventDefault()
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? body.clientWidth : 1
    body.scrollLeft += delta * factor
    queueUpdate()
  }, { passive: false })
}

function paint (state, geometry) {
  state.geometry = geometry
  if (!geometry) {
    state.rail.hidden = true
    state.drag = null
    return
  }
  state.rail.hidden = false
  const style = state.rail.style
  style.left = geometry.left + 'px'
  style.top = geometry.top + 'px'
  style.width = geometry.width + 'px'
  style.height = TRACK_HEIGHT + 'px'
  style.zIndex = geometry.layer
  updateThumb(state, geometry)
}

function updateAll () {
  frame = null
  const measures = Array.from(states.values()).map(state => ({ state, geometry: geometryFor(state.body) }))
    .filter(entry => {
      if (entry.geometry) return true
      paint(entry.state, null)
      return false
    })
  // A nested wide table can meet the same clipping edge as its parent.
  // Give both tracks their own space when the visible area can fit them.
  measures.sort((a, b) => a.geometry.depth - b.geometry.depth)
  const painted = []
  for (const entry of measures) {
    const { state, geometry } = entry
    for (const parent of painted) {
      if (parent.state.body.contains(state.body) && Math.abs(parent.geometry.top - geometry.top) < TRACK_HEIGHT) {
        geometry.top = parent.geometry.top - TRACK_HEIGHT
      }
    }
    if (geometry.top < geometry.visibleTop) {
      paint(state, null)
    } else {
      paint(state, geometry)
      painted.push(entry)
    }
  }
}

function queueUpdate () {
  if (states.size && frame === null) frame = window.requestAnimationFrame(updateAll)
}

function windowListeners (enabled) {
  const method = enabled ? 'addEventListener' : 'removeEventListener'
  window[method]('scroll', queueUpdate, true)
  window[method]('resize', queueUpdate)
  document[method]('transitionend', queueUpdate, true)
  document[method]('animationend', queueUpdate, true)
  if (window.visualViewport) {
    window.visualViewport[method]('scroll', queueUpdate)
    window.visualViewport[method]('resize', queueUpdate)
  }
}

function mountRail (vm) {
  const body = vm.$refs.bodyWrapper
  if (!body || states.has(vm)) return
  const expandedCell = body.closest('.el-table__expanded-cell')
  if (expandedCell && expandedCell.closest('.el-table__fixed-body-wrapper')) return
  const rail = document.createElement('div')
  const thumb = document.createElement('span')
  rail.className = 'erp-table-horizontal-scroll'
  rail.hidden = true
  rail.tabIndex = 0
  rail.setAttribute('role', 'scrollbar')
  rail.setAttribute('aria-label', '表格横向滚动')
  rail.setAttribute('aria-orientation', 'horizontal')
  rail.setAttribute('aria-valuemin', '0')
  const generatedId = !body.id
  if (generatedId) body.id = 'erp-table-scroll-body-' + vm._uid
  rail.setAttribute('aria-controls', body.id)
  thumb.className = 'erp-table-horizontal-scroll__thumb'
  rail.appendChild(thumb)
  document.body.appendChild(rail)
  const state = { body, rail, thumb, generatedId, geometry: null, drag: null }
  wireControls(state)
  if (!states.size) windowListeners(true)
  states.set(vm, state)
  if (window.ResizeObserver) {
    state.resize = new window.ResizeObserver(queueUpdate)
    state.resize.observe(body)
    const content = body.querySelector('.el-table__body')
    if (content) state.resize.observe(content)
  }
  queueUpdate()
}

function removeRail (vm) {
  const state = states.get(vm)
  if (!state) return
  if (state.resize) state.resize.disconnect()
  if (state.rail.parentNode) state.rail.parentNode.removeChild(state.rail)
  if (state.generatedId) state.body.removeAttribute('id')
  states.delete(vm)
  if (!states.size) {
    windowListeners(false)
    if (frame !== null) window.cancelAnimationFrame(frame)
    frame = null
  }
}

export default {
  mounted () { mountRail(this) },
  activated () { mountRail(this) },
  updated () { queueUpdate() },
  deactivated () { removeRail(this) },
  beforeDestroy () { removeRail(this) }
}
