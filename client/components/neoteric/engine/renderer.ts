import { compile, coverAll, drawGlass, FROM_TOP_LEFT, pyramid, type Backdrop, type Program } from './gl'
import type { Rgb } from './look'
import { colorsUnder, PaneModel, type Cells, type PaneOptions } from './pane'
import { DOWNSAMPLE, GLASS } from './shaders'
import type { Box } from './spring'

/** Paints the backdrop, in CSS px. */
export type Paint = (ctx: CanvasRenderingContext2D, width: number, height: number) => void

type Gpu = {
  canvas: HTMLCanvasElement
  gl: WebGL2RenderingContext
  down: Program
  glass: Program
  framebuffer: WebGLFramebuffer
  anisotropy?: { name: number; max: number }
}

const MAX_LEVELS = 7
const MAX_TEXTURE = 4096
/** Fine enough to be sharper than the default frost, so the contrast found is not better than the real one. */
const CELL = 8
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, 2)

let gpu: Gpu | null | undefined
let frame = 0
let last = 0
const scenes = new Set<Scene>()
const listeners = new Set<() => void>()

// Copying from the WebGL canvas with drawImage costs nothing where it stays on the GPU, but Firefox stalls
// on it for tens of milliseconds. Where the copies turn out slow, the picture is read as bytes instead.
const SLOW_COPY = 6
const copying = { count: 0, average: 0, asBytes: false }

function timeCopy(ms: number) {
  copying.count++
  copying.average += (ms - copying.average) * (copying.count === 1 ? 1 : 0.25)
  if (copying.count >= 4 && copying.average > SLOW_COPY) {
    copying.asBytes = true
    pace.run = 0
  }
}

// Where frames come late all the same while things move, moving glass is drawn at half the resolution,
// and once more in full when it has come to rest.
const LATE = 22
const pace = { at: 0, average: 0, run: 0, drew: false, coarse: false, full: true, settle: 0 }

function keepPace(now: number) {
  const gap = now - pace.at
  pace.at = now
  if (pace.drew && gap < 100) {
    pace.run++
    pace.average += (gap - pace.average) * (pace.run === 1 ? 1 : 0.2)
    if (pace.run > 8 && pace.average > LATE) pace.coarse = true
  } else pace.run = 0
}

const paneRatio = () => (pace.coarse && !pace.full ? Math.max(1, pixelRatio() / 2) : pixelRatio())

/** How much work was done, for the checks. */
export const stats = { frames: 0, draws: 0, uploads: 0 }

function start(canvas: HTMLCanvasElement): Gpu | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false })
  if (!gl) return null
  try {
    const ext = gl.getExtension('EXT_texture_filter_anisotropic')
    coverAll(gl)
    return {
      canvas,
      gl,
      down: compile(gl, DOWNSAMPLE),
      glass: compile(gl, GLASS),
      framebuffer: gl.createFramebuffer(),
      anisotropy: ext ? { name: ext.TEXTURE_MAX_ANISOTROPY_EXT, max: Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) } : undefined,
    }
  } catch (error) {
    console.error(error)
    return null
  }
}

function getGpu() {
  if (gpu !== undefined) return gpu
  const canvas = document.createElement('canvas')
  gpu = start(canvas)
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    gpu = null
    listeners.forEach((tell) => tell())
  })
  canvas.addEventListener('webglcontextrestored', () => {
    gpu = start(canvas)
    scenes.forEach((scene) => scene.reset())
    listeners.forEach((tell) => tell())
  })
  return gpu
}

/** Whether the glass can be drawn; without it a pane is plain CSS. */
export const canDraw = () => getGpu() !== null
export const onCanDraw = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

/** Asks for a frame. Cheap, and as often as wanted. */
export function schedule() {
  if (frame) return
  frame = requestAnimationFrame((now) => {
    frame = 0
    const dt = last ? (now - last) / 1000 : 1 / 60
    last = now
    stats.frames++
    keepPace(now)
    const before = stats.draws
    let moving = false
    for (const scene of scenes) moving = scene.render(dt) || moving
    pace.drew = stats.draws > before
    if (pace.coarse && pace.drew && !pace.full) {
      clearTimeout(pace.settle)
      pace.settle = window.setTimeout(() => {
        pace.full = true
        schedule()
      }, 120)
    }
    pace.full = false
    if (moving) schedule()
    else last = 0
  })
}

/** Where a pane is. One that is turned a little is drawn as if it stood upright, and turned by the browser. */
function placeOf(el: HTMLElement) {
  const box = el.getBoundingClientRect()
  if (el.dataset.turns === undefined || !box.width) return box
  const { offsetWidth: w, offsetHeight: h } = el
  return new DOMRect(box.x + (box.width - w) / 2, box.y + (box.height - h) / 2, w, h)
}

export class Scene {
  readonly panes = new Set<Pane>()
  private texture: WebGLTexture | null = null
  private levels = 1
  private width = 0
  private height = 0
  private scale = 1
  private stale = true
  /** The backdrop in cells of about CELL px, for contrast. */
  private cells: Cells = { width: 0, height: 0, data: new Uint8Array() }
  version = 0
  private readonly canvas: HTMLCanvasElement
  private paint: Paint
  /** How many times finer than the page the backdrop is painted, for glass that magnifies it. */
  private readonly detail: number

  constructor(canvas: HTMLCanvasElement, paint: Paint, detail = 1) {
    this.canvas = canvas
    this.paint = paint
    this.detail = detail
    scenes.add(this)
  }

  setPaint(paint: Paint) {
    if (paint === this.paint) return
    this.paint = paint
    this.repaint()
  }

  /** The backdrop has changed, or its size has. */
  repaint() {
    this.stale = true
    schedule()
  }

  /** The context came back empty. */
  reset() {
    this.texture = null
    this.repaint()
  }

  destroy() {
    scenes.delete(this)
    if (this.texture) gpu?.gl.deleteTexture(this.texture)
  }

  render(dt: number) {
    const sceneBox = this.canvas.getBoundingClientRect()
    if (!sceneBox.width || !sceneBox.height) return false
    if (this.stale) this.update(sceneBox.width, sceneBox.height)

    let moving = false
    const views: [Pane, DOMRect][] = []
    for (const pane of this.panes) {
      moving = pane.advance(dt) || moving
      views.push([pane, placeOf(pane.element)])
    }
    for (const [pane, box] of views) pane.draw(this, sceneBox, box)
    return moving
  }

  private update(width: number, height: number) {
    this.stale = false
    this.width = width
    this.height = height
    this.scale = Math.min(pixelRatio() * this.detail, MAX_TEXTURE / Math.max(width, height))
    const w = Math.round(width * this.scale)
    const h = Math.round(height * this.scale)
    const { canvas } = this
    const resized = canvas.width !== w || canvas.height !== h
    if (resized) {
      canvas.width = w
      canvas.height = h
    }
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0)
    this.paint(ctx, width, height)
    this.version++

    const gpu = getGpu()
    if (!gpu) return
    this.upload(gpu, w, h, resized)
  }

  private upload({ gl, down, framebuffer, anisotropy }: Gpu, w: number, h: number, resized: boolean) {
    stats.uploads++
    if (resized && this.texture) {
      gl.deleteTexture(this.texture)
      this.texture = null
    }
    gl.activeTexture(gl.TEXTURE0)
    if (!this.texture) {
      this.levels = Math.min(MAX_LEVELS, Math.floor(Math.log2(Math.max(w, h))) + 1)
      this.texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, this.texture)
      gl.texStorage2D(gl.TEXTURE_2D, this.levels, gl.RGBA8, w, h)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
      if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.name, anisotropy.max)
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas)

    const sizeAt = pyramid(gl, down, framebuffer, this.texture, w, h, this.levels)
    // One small level is read back, once per backdrop and never while things move.
    const level = Math.min(this.levels - 1, Math.max(0, Math.round(Math.log2(CELL * this.scale))))
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, level)
    const [cw, ch] = sizeAt(level)
    const data = new Uint8Array(cw * ch * 4)
    gl.readPixels(0, 0, cw, ch, gl.RGBA, gl.UNSIGNED_BYTE, data)
    this.cells = { width: cw, height: ch, data }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  colorsUnder(b: Box): Rgb[] {
    return colorsUnder(this.cells, b, this.width, this.height)
  }

  /** What the glass shader needs to know of the backdrop. */
  bind(gl: WebGL2RenderingContext): Backdrop {
    gl.bindTexture(gl.TEXTURE_2D, this.texture)
    return { width: this.width, height: this.height, scale: this.scale, maxLod: this.levels - 1 }
  }
}

/** A pane with a canvas of its own. */
export class Pane extends PaneModel {
  private drawn = ''
  private bytes?: ImageData
  private readonly canvas: HTMLCanvasElement

  constructor(element: HTMLElement, canvas: HTMLCanvasElement, options: PaneOptions) {
    super(element, options, schedule)
    this.canvas = canvas
  }

  draw(scene: Scene, sceneBox: DOMRect, box: DOMRect) {
    const gpu = getGpu()
    if (!gpu || !box.width || !box.height) return
    if (box.right < 0 || box.bottom < 0 || box.left > innerWidth || box.top > innerHeight) return

    const x = box.left - sceneBox.left
    const y = box.top - sceneBox.top
    const ratio = paneRatio()
    const w = Math.round(box.width * ratio)
    const h = Math.round(box.height * ratio)
    const { lens } = this
    const key = JSON.stringify([scene.version, x, y, w, h, this.options, lens, this.day])
    if (key === this.drawn) return
    this.drawn = key
    stats.draws++

    const place = { x, y, w: box.width, h: box.height }
    const optics = this.opticsFor(place)
    const readings = this.read((b) => scene.colorsUnder(b), place, optics)
    this.onReading?.(readings.lowest)

    const { gl, glass, canvas } = gpu
    if (canvas.width < w || canvas.height < h) {
      canvas.width = Math.max(canvas.width, w)
      canvas.height = Math.max(canvas.height, h)
    }
    gl.useProgram(glass.program)
    gl.disable(gl.BLEND)
    gl.viewport(0, 0, w, h)
    const { radius, lensRadius, appearance } = this.options
    drawGlass(gl, glass, scene.bind(gl), {
      place, optics, radius, lensRadius, lens, appearance,
      size: [w, h],
      origin: [0, 0],
      scrim: readings.pane.scrim,
      lensScrim: readings.lens?.scrim ?? 0,
      light: FROM_TOP_LEFT,
      gleam: 1,
      opacity: 1,
      asBytes: copying.asBytes,
    })

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    const ctx = this.canvas.getContext('2d')!
    if (copying.asBytes) {
      if (this.bytes?.width !== w || this.bytes.height !== h) this.bytes = new ImageData(w, h)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(this.bytes.data.buffer))
      ctx.putImageData(this.bytes, 0, 0)
      return
    }
    const started = performance.now()
    ctx.globalCompositeOperation = 'copy'
    ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h)
    timeCopy(performance.now() - started)
  }
}
