import type { Rgb } from './look'
import { compile, coverAll, drawGlass, pyramid, type Direction, type Program } from './gl'
import { colorsUnder, PaneModel, type Cells, type PaneOptions } from './pane'
import { DOWNSAMPLE, GLASS } from './shaders'
import type { Box } from './spring'

/** Draws a picture of the scene. In its shader `gl_FragCoord.xy / uScale` is the place in CSS px, y down. */
export type LiveBackdrop = {
  fragment: string
  /** Once per context. */
  start?: (gl: WebGL2RenderingContext) => void
  resize?: (gl: WebGL2RenderingContext, width: number, height: number, scale: number) => void
  /** Sets the shader's own values for this frame. */
  update: (gl: WebGL2RenderingContext, at: Program['at'], stage: Stage) => void
}

const SHOW = `#version 300 es
precision highp float;
uniform sampler2D uBackdrop;
uniform float uHeight;
uniform float uDim;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.x, uHeight - gl_FragCoord.y);
  vec3 c = texelFetch(uBackdrop, at, 0).rgb * uDim;
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  color = vec4(c + (grain - 0.5) / 255.0, 1.0);
}`

const LEVELS = 7
const CELL = 8
const READ_EVERY = 0.1
/** Shares of the screen's own resolution, for devices that cannot keep up. */
const QUALITY = [1, 0.75, 0.5]
const LATE = 21

/** A pane on a stage; it condenses when it comes and clears away when it goes. */
export class StagePane extends PaneModel {
  present = true
  presence = 0
  box?: DOMRect
  scrim = 0
  lensScrim = 0
  private wanted = { scrim: 0, lensScrim: 0 }
  private readAt = ''

  come(dt: number, jump: boolean) {
    const to = this.present ? 1 : 0
    if (this.presence === to) return false
    this.presence = jump ? to : this.presence + (to - this.presence) * (1 - Math.exp(-dt * (to ? 5 : 11)))
    if (Math.abs(this.presence - to) < 0.004) this.presence = to
    return this.presence !== to
  }

  /** Reads anew when the colours or the pane's place have changed, and eases towards what it finds. */
  keepReadable(dt: number, cells: Cells, version: number, place: Box, w: number, h: number, jump: boolean) {
    const key = [version, place.x / CELL, place.y / CELL, place.w, place.h, this.options.appearance, this.options.readable].map((v) => (typeof v === 'number' ? Math.round(v) : v)).join()
    if (key !== this.readAt) {
      this.readAt = key
      const reading = this.read((b): Rgb[] => colorsUnder(cells, b, w, h), place, this.opticsFor(place))
      this.wanted = { scrim: reading.pane.scrim, lensScrim: reading.lens?.scrim ?? reading.pane.scrim }
      this.onReading?.(reading.lowest)
    }
    // Quick to protect the text, slow to let go.
    const ease = (from: number, to: number) => (jump ? to : from + (to - from) * (1 - Math.exp(-dt * (to > from ? 30 : 3))))
    this.scrim = ease(this.scrim, this.wanted.scrim)
    this.lensScrim = ease(this.lensScrim, this.wanted.lensScrim)
    return Math.abs(this.scrim - this.wanted.scrim) + Math.abs(this.lensScrim - this.wanted.lensScrim) > 0.01
  }
}

type Gpu = {
  gl: WebGL2RenderingContext
  live: Program
  down: Program
  glass: Program
  show: Program
  framebuffer: WebGLFramebuffer
  anisotropy?: { name: number; max: number }
  texture?: WebGLTexture
  pack: WebGLBuffer
  packed?: { sync: WebGLSync; width: number; height: number }
}

export class Stage {
  readonly panes = new Set<StagePane>()
  /** Called before each frame; true asks for another one. */
  readonly onFrame = new Set<(dt: number, stage: Stage) => boolean | void>()
  /** Whether the backdrop moves by itself. */
  playing = true
  time = 0
  width = 0
  height = 0
  /** Where the light is, CSS px. */
  light: [number, number] = [0, 0]
  dim = 1
  readonly stats = { frames: 0, quality: 1 }

  private gpu?: Gpu
  private frame = 0
  private last = 0
  private resized = true
  private scale = 1
  private cells: Cells = { width: 0, height: 0, data: new Uint8Array() }
  private version = 0
  private sinceRead = READ_EVERY
  private pace = { level: 0, average: 0, run: 0, before: 0, settled: false }
  private readonly canvas: HTMLCanvasElement
  private readonly backdrop: LiveBackdrop
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)')

  /** Throws where there is no WebGL2. `onLost` is told when the context goes and when it is back. */
  constructor(canvas: HTMLCanvasElement, backdrop: LiveBackdrop, onLost: (lost: boolean) => void) {
    this.canvas = canvas
    this.backdrop = backdrop
    this.begin()
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      this.gpu = undefined
      onLost(true)
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.begin()
      onLost(false)
    })
  }

  get reduced() {
    return this.calm.matches
  }

  private begin() {
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('No WebGL2')
    const ext = gl.getExtension('EXT_texture_filter_anisotropic')
    coverAll(gl)
    this.gpu = {
      gl,
      live: compile(gl, this.backdrop.fragment),
      down: compile(gl, DOWNSAMPLE),
      glass: compile(gl, GLASS),
      show: compile(gl, SHOW),
      framebuffer: gl.createFramebuffer(),
      pack: gl.createBuffer(),
      anisotropy: ext ? { name: ext.TEXTURE_MAX_ANISOTROPY_EXT, max: Math.min(8, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) } : undefined,
    }
    this.backdrop.start?.(gl)
    this.resize()
  }

  resize() {
    this.resized = true
    this.wake()
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.frame = -1
    this.panes.clear()
    this.onFrame.clear()
  }

  /** Asks for a frame. */
  wake = () => {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    this.frame = 0
    const { gpu } = this
    if (!gpu || gpu.gl.isContextLost()) return
    const gap = this.last ? now - this.last : 1000 / 60
    const dt = Math.min(gap / 1000, 0.05)
    // Keeping text readable goes by the clock, so that it does not fall behind where frames are slow.
    const real = Math.min(gap / 1000, 1)
    this.last = now
    this.stats.frames++
    if (this.playing) this.time += dt
    this.keepPace(gap)
    if (this.resized) this.allocate(gpu)

    let moving = this.playing
    for (const step of this.onFrame) moving = step(dt, this) || moving
    this.paint(gpu)
    this.collect(gpu, real)

    const origin = this.canvas.getBoundingClientRect()
    const jump = this.reduced
    for (const pane of this.panes) {
      moving = pane.advance(dt) || moving
      moving = pane.come(dt, jump) || moving
      const box = pane.element.getBoundingClientRect()
      // A pane that is gone from the page clears away where it was.
      if (box.width) pane.box = box
      if (!pane.box || !pane.presence) continue
      const place = { x: pane.box.x - origin.x, y: pane.box.y - origin.y, w: pane.box.width, h: pane.box.height }
      moving = pane.keepReadable(real, this.cells, this.version, place, this.width, this.height, jump) || moving
      this.drawPane(gpu, pane, place)
    }
    if (moving) this.wake()
    else {
      this.last = 0
      // The colours at rest may be newer than the last ones read.
      if (gpu.packed) setTimeout(this.wake, 60)
    }
  }

  /** Steps the resolution down while frames come late, and back up if that did not help (a slow screen, not a slow device). */
  private keepPace(gap: number) {
    const { pace } = this
    if (pace.settled || gap > 200) return void (pace.run = 0)
    pace.run++
    pace.average += (gap - pace.average) * (pace.run === 1 ? 1 : 0.06)
    if (pace.run < 45) return
    if (pace.before && pace.average > pace.before * 0.9) {
      pace.level--
      pace.settled = true
      this.resized = true
    } else if (pace.average > LATE && pace.level < QUALITY.length - 1) {
      pace.before = pace.average
      pace.level++
      this.resized = true
    } else pace.before = 0
    pace.run = 0
    this.stats.quality = QUALITY[pace.level]
  }

  private allocate(gpu: Gpu) {
    const { gl, anisotropy } = gpu
    this.resized = false
    this.width = this.canvas.clientWidth
    this.height = this.canvas.clientHeight
    if (!this.width || !this.height) return
    const wanted = Math.min(devicePixelRatio || 1, 2) * QUALITY[this.pace.level]
    this.scale = Math.min(wanted, 4096 / Math.max(this.width, this.height))
    const w = Math.round(this.width * this.scale)
    const h = Math.round(this.height * this.scale)
    this.canvas.width = w
    this.canvas.height = h
    if (gpu.texture) gl.deleteTexture(gpu.texture)
    gpu.texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, gpu.texture)
    gl.texStorage2D(gl.TEXTURE_2D, LEVELS, gl.RGBA8, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.name, anisotropy.max)
    this.backdrop.resize?.(gl, this.width, this.height, this.scale)
    this.sinceRead = READ_EVERY
  }

  private paint({ gl, live, down, show, framebuffer, texture }: Gpu) {
    const { width: w, height: h } = this.canvas
    gl.disable(gl.BLEND)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture!, 0)
    gl.viewport(0, 0, w, h)
    gl.useProgram(live.program)
    gl.uniform2f(live.at('uSize'), this.width, this.height)
    gl.uniform1f(live.at('uScale'), this.scale)
    gl.uniform1f(live.at('uTime'), this.time)
    gl.uniform2f(live.at('uLight'), ...this.light)
    this.backdrop.update(gl, live.at, this)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture!)
    pyramid(gl, down, framebuffer, texture!, w, h, LEVELS)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, w, h)
    gl.useProgram(show.program)
    gl.uniform1f(show.at('uHeight'), h)
    gl.uniform1f(show.at('uDim'), this.dim)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** Brings a small copy of the backdrop over for the contrast, some frames late and without waiting for the GPU. */
  private collect(gpu: Gpu, dt: number) {
    const { gl, pack, framebuffer, texture, packed } = gpu
    this.sinceRead += dt
    if (packed) {
      const state = gl.clientWaitSync(packed.sync, 0, 0)
      if (state === gl.TIMEOUT_EXPIRED) return
      gl.deleteSync(packed.sync)
      gpu.packed = undefined
      const data = new Uint8Array(packed.width * packed.height * 4)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data)
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
      this.cells = { width: packed.width, height: packed.height, data }
      this.version++
      return
    }
    if (this.sinceRead < READ_EVERY) return
    this.sinceRead = 0
    const level = Math.min(LEVELS - 1, Math.max(0, Math.round(Math.log2(CELL * this.scale))))
    const width = Math.max(1, this.canvas.width >> level)
    const height = Math.max(1, this.canvas.height >> level)
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture!, level)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, width * height * 4, gl.STREAM_READ)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (sync) gpu.packed = { sync, width, height }
    gl.flush()
  }

  private drawPane({ gl, glass }: Gpu, pane: StagePane, place: Box) {
    const { scale: s, canvas } = this
    const x = place.x * s
    const bottom = canvas.height - (place.y + place.h) * s
    const w = place.w * s
    const h = place.h * s
    // Whole pixels for the viewport; the shader is told where the pane really is.
    const left = Math.floor(x) - 1
    const low = Math.floor(bottom) - 1
    gl.viewport(left, low, Math.ceil(w) + 3, Math.ceil(h) + 3)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(glass.program)

    const dx = this.light[0] - place.x - place.w / 2
    const dy = this.light[1] - place.y - place.h / 2
    const far = Math.hypot(dx, dy)
    const light: Direction = far > 1 ? [dx / far, dy / far] : [0, -1]
    const { radius, lensRadius, appearance } = pane.options
    const optics = pane.opticsFor(place)
    optics.depth *= pane.presence
    optics.zoom = 1 + (optics.zoom - 1) * pane.presence
    drawGlass(gl, glass, { width: this.width, height: this.height, scale: s, maxLod: LEVELS - 1 }, {
      place, optics, radius, lensRadius, appearance, light,
      size: [w, h],
      origin: [x, bottom],
      scrim: pane.scrim,
      lens: pane.lens,
      lensScrim: pane.lensScrim,
      gleam: 1 + 2.4 * Math.exp(-far / 520),
      opacity: Math.min(1, pane.presence * 1.6),
      asBytes: false,
    })
  }
}

export type { PaneOptions }
