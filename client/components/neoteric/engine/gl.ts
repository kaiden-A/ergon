import { SCRIM } from './contrast'
import type { Appearance, Optics } from './look'
import { VERTEX } from './shaders'
import type { Box } from './spring'

export type Program = { program: WebGLProgram; at: (name: string) => WebGLUniformLocation | null }

export function compile(gl: WebGL2RenderingContext, fragment: string): Program {
  const program = gl.createProgram()
  const parts = [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const
  for (const [type, source] of parts) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost())
      throw new Error(`Glass shader: ${gl.getShaderInfoLog(shader)}`)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost())
    throw new Error(`Glass program: ${gl.getProgramInfoLog(program)}`)
  const known = new Map<string, WebGLUniformLocation | null>()
  return {
    program,
    at(name) {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name))
      return known.get(name)!
    },
  }
}

/** One triangle that covers everything. A real buffer: without one Firefox on a Mac takes a slow path. */
export function coverAll(gl: WebGL2RenderingContext) {
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
}

/** Fills the smaller levels of the bound texture, each from the one above it, the only one it may read meanwhile. Leaves the framebuffer bound. */
export function pyramid(gl: WebGL2RenderingContext, down: Program, framebuffer: WebGLFramebuffer, texture: WebGLTexture, w: number, h: number, levels: number) {
  const sizeAt = (level: number) => [Math.max(1, w >> level), Math.max(1, h >> level)] as const
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.useProgram(down.program)
  gl.disable(gl.BLEND)
  for (let level = 1; level < levels; level++) {
    const [fromW, fromH] = sizeAt(level - 1)
    const [toW, toH] = sizeAt(level)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, level - 1)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, level - 1)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, level)
    gl.viewport(0, 0, toW, toH)
    gl.uniform2f(down.at('uTexel'), 1 / fromW, 1 / fromH)
    gl.uniform2f(down.at('uSize'), toW, toH)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 0)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, levels - 1)
  return sizeAt
}

export type Backdrop = { width: number; height: number; scale: number; maxLod: number }
export type Direction = readonly [number, number]
export const FROM_TOP_LEFT: Direction = [-Math.SQRT1_2, -Math.SQRT1_2]

export type GlassDraw = {
  /** The pane in the scene, CSS px. */
  place: Box
  /** Its size and lower left corner in the canvas, device px. */
  size: Direction
  origin: Direction
  optics: Optics
  appearance: Appearance
  radius: number
  scrim: number
  lens?: Box & { opacity: number }
  lensRadius: number
  lensScrim: number
  light: Direction
  gleam: number
  opacity: number
  asBytes: boolean
}

/** Draws one pane with the glass program in use and the backdrop bound; the viewport says where. */
export function drawGlass(gl: WebGL2RenderingContext, { at }: Program, b: Backdrop, d: GlassDraw) {
  const { place, optics: o, lens } = d
  gl.uniform2f(at('uScene'), b.width, b.height)
  gl.uniform1f(at('uTexScale'), b.scale)
  gl.uniform1f(at('uMaxLod'), b.maxLod)
  gl.uniform4f(at('uPane'), place.x, place.y, place.w, place.h)
  gl.uniform2f(at('uCanvas'), ...d.size)
  gl.uniform2f(at('uOrigin'), ...d.origin)
  gl.uniform1i(at('uRead'), Number(d.asBytes))
  gl.uniform1f(at('uRadius'), d.radius)
  gl.uniform3f(at('uRim'), o.depth, o.bezel, o.maxBezel)
  gl.uniform1f(at('uFrost'), o.blur)
  gl.uniform3f(at('uGrade'), o.saturate, o.brightness, o.contrast)
  gl.uniform4f(at('uTint'), ...o.tint, o.tintAlpha)
  gl.uniform4f(at('uScrim'), ...SCRIM[d.appearance], d.scrim)
  gl.uniform4f(at('uLens'), lens?.x ?? 0, lens?.y ?? 0, lens?.w ?? 0, lens?.h ?? 0)
  gl.uniform1f(at('uLensOpacity'), lens?.opacity ?? 0)
  gl.uniform1f(at('uLensRadius'), d.lensRadius)
  gl.uniform1f(at('uLensTint'), o.lensTint)
  gl.uniform1f(at('uLensScrim'), d.lensScrim)
  gl.uniform2f(at('uLight'), ...d.light)
  gl.uniform1f(at('uGleam'), d.gleam)
  gl.uniform1f(at('uZoom'), o.zoom)
  gl.uniform1f(at('uDispersion'), o.dispersion)
  gl.uniform1f(at('uGloss'), o.gloss)
  gl.uniform1f(at('uOpacity'), d.opacity)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}
