import { readContrast, type Reading } from './contrast'
import { mixOptics, opticsOf, type Appearance, type Look, type Optics, type Rgb } from './look'
import { BoxSpring, type Box } from './spring'

export type PaneOptions = {
  look: Look
  appearance: Appearance
  radius: number
  lensRadius: number
  readable: boolean
  /** Changes to the glass itself, over what `look` gives. */
  optics?: Partial<Optics>
}

/** The backdrop in small cells. */
export type Cells = { width: number; height: number; data: Uint8Array }

export function colorsUnder({ width, height, data }: Cells, b: Box, sceneW: number, sceneH: number): Rgb[] {
  if (!width) return []
  const cell = (at: number, span: number, count: number) => Math.min(count - 1, Math.max(0, Math.floor((at / span) * count)))
  const colors: Rgb[] = []
  for (let y = cell(b.y, sceneH, height); y <= cell(b.y + b.h, sceneH, height); y++)
    for (let x = cell(b.x, sceneW, width); x <= cell(b.x + b.w, sceneW, width); x++) {
      const i = (y * width + x) * 4
      colors.push([data[i] / 255, data[i + 1] / 255, data[i + 2] / 255])
    }
  return colors
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export class PaneModel {
  readonly element: HTMLElement
  options: PaneOptions
  onReading?: (reading: Reading) => void
  protected readonly wake: () => void
  private spring?: BoxSpring
  private springMoving = false
  private lensOn?: HTMLElement
  private lensKey = ''
  private lensAt?: HTMLElement
  private size = ''
  private lensOpacity = 0
  /** 0 on dark glass, 1 on light. */
  protected day: number

  constructor(element: HTMLElement, options: PaneOptions, wake: () => void) {
    this.element = element
    this.options = options
    this.wake = wake
    this.day = options.appearance === 'light' ? 1 : 0
  }

  setOptions(options: PaneOptions) {
    this.options = options
    this.wake()
  }

  /** Puts the lens on an element inside the pane; it slides there from where it was, and fades when there is none. */
  setLens(element: HTMLElement | null) {
    this.lensOn = element ?? undefined
    this.wake()
  }

  get lens(): (Box & { opacity: number }) | undefined {
    return this.spring && this.lensOpacity > 0 ? { ...this.spring.box, opacity: this.lensOpacity } : undefined
  }

  /** Moves on by `dt` seconds; false once everything is at rest. */
  advance(dt: number) {
    this.placeLens()
    let moving = false
    const ease = (from: number, to: number, speed: number) => {
      if (from === to) return to
      const next = still() ? to : from + (to - from) * (1 - Math.exp(-dt * speed))
      if (Math.abs(next - to) < 0.004) return to
      moving = true
      return next
    }
    this.lensOpacity = ease(this.lensOpacity, this.lensOn ? 1 : 0, 14)
    this.day = ease(this.day, this.options.appearance === 'light' ? 1 : 0, 6)
    if (this.spring && this.springMoving) {
      this.springMoving = this.spring.advance(dt)
      moving ||= this.springMoving
    }
    return moving
  }

  private placeLens() {
    const target = this.lensOn
    if (!target?.isConnected) return
    const pane = this.element.getBoundingClientRect()
    const at = target.getBoundingClientRect()
    if (!at.width) return
    const box = { x: at.x - pane.x, y: at.y - pane.y, w: at.width, h: at.height }
    // Rounded, so that a pane on the move does not wake a lens at rest.
    const key = [box.x, box.y, box.w, box.h].map((v) => v.toFixed(1)).join()
    // A pane that changes its own size takes the lens with it. Only from one element to the next does it slide.
    const size = `${pane.width.toFixed(1)} ${pane.height.toFixed(1)}`
    const carried = size !== this.size && target === this.lensAt && !this.springMoving
    this.size = size
    this.lensAt = target
    if (!this.spring) this.spring = new BoxSpring(box)
    else if (this.lensOpacity === 0 || carried || still()) this.spring.snap(box)
    else if (key !== this.lensKey) {
      this.spring.slideTo(box)
      this.springMoving = true
    }
    this.lensKey = key
  }

  opticsFor(place: Box): Optics {
    const { look, optics } = this.options
    const short = Math.min(place.w, place.h)
    return { ...mixOptics(opticsOf(look, 'dark', short), opticsOf(look, 'light', short), this.day), ...optics }
  }

  /** How readable the pane is over these colours, and under its lens. */
  read(under: (box: Box) => Rgb[], place: Box, optics: Optics) {
    const { appearance, readable } = this.options
    const { lens } = this
    const pane = readContrast(under(place), optics, appearance, readable)
    const inLens = lens && readContrast(under({ ...lens, x: place.x + lens.x, y: place.y + lens.y }), optics, appearance, readable, true)
    return { pane, lens: inLens, lowest: inLens && inLens.contrast < pane.contrast ? inLens : pane }
  }
}
