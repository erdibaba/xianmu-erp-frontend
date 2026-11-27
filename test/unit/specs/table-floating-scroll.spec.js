import { floatingScrollGeometry } from '@/element-ui/table-floating-scroll'

const viewport = { left: 0, right: 900, top: 0, bottom: 500 }
const long = { left: 30, top: 80, bottom: 1450 }

describe('table horizontal scrollbar in the visible area', () => {
  it('uses the visible bottom and matches the native horizontal offset', () => {
    const layout = floatingScrollGeometry(long, viewport, 800, 1600, 400)
    expect(layout).toEqual({
      left: 30, top: 486, visibleTop: 80, width: 800, thumb: 400, maxScroll: 800, offset: 200
    })
  })

  it('fits inside a clipped dialog or expanded table', () => {
    const dialog = { left: 120, right: 640, top: 110, bottom: 330 }
    const layout = floatingScrollGeometry(long, dialog, 800, 1600, 800)
    expect(layout.left).toBe(120)
    expect(layout.width).toBe(520)
    expect(layout.top).toBe(316)
    expect(layout.offset + layout.thumb).toBe(520)
  })

  it('uses the native bar when its bottom is visible', () => {
    expect(floatingScrollGeometry({ left: 30, top: 80, bottom: 495 }, viewport, 800, 1500, 0)).toBe(null)
  })

  it('omits a track for fitting tables and for bodies outside the viewport', () => {
    expect(floatingScrollGeometry(long, viewport, 800, 800, 0)).toBe(null)
    expect(floatingScrollGeometry({ left: 30, top: 504, bottom: 1200 }, viewport, 800, 1500, 0)).toBe(null)
  })
})
