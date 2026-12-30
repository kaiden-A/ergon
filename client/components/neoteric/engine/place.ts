export function keepOnScreen(el: HTMLElement) {
  const root = el.offsetParent?.getBoundingClientRect()
  if (!root) return
  const EDGE = 12
  const { offsetWidth: w, offsetHeight: h } = el
  const wantsUp = el.dataset.side === 'top'
  const below = innerHeight - root.bottom - EDGE
  const above = root.top - EDGE
  el.toggleAttribute('data-up', wantsUp ? above > h + 8 || above > below : below < h + 8 && above > below)
  const left = root.left + el.offsetLeft - (el.dataset.align === 'center' ? w / 2 : 0)
  const shift = Math.max(EDGE - left, Math.min(0, innerWidth - EDGE - left - w))
  el.style.marginLeft = shift ? `${shift}px` : ''
}

const CUT = ['overflowX', 'boxSizing', 'width', 'marginInline', 'paddingInline'] as const
/** What an element had of its own before it was cut. */
const before = new WeakMap<HTMLElement, string[]>()

/** Something inside is on its way past the side of the screen: until it is told off, it is cut there, and the page does not get wider. */
export function cutAtScreen(el: HTMLElement, on: boolean) {
  const own = before.get(el)
  if (on === !!own) return
  if (own) {
    before.delete(el)
    return CUT.forEach((name, i) => (el.style[name] = own[i]))
  }
  before.set(el, CUT.map((name) => el.style[name]))
  // The box is made wider up to the edge, and what is in it stays where it was.
  const { right, width } = el.getBoundingClientRect()
  const room = Math.max(0, document.documentElement.clientWidth - right)
  Object.assign(el.style, { overflowX: 'clip', boxSizing: 'border-box', width: `${width + room * 2}px`, marginInline: `${-room}px`, paddingInline: `${room}px` })
}
