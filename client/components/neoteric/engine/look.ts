export type Appearance = 'dark' | 'light'

/** Each value runs from 0 to 100. */
export type Look = {
  /** Blur of the backdrop: 0 is clear, 100 is a deviation of 20 px. */
  frost: number
  /** How much of the theme's tone lies over the backdrop. */
  tint: number
  /** Thickness of the rim: 0 bends nothing. */
  refraction: number
  /** 0 keeps the backdrop's own colours, 100 makes them three times as strong. */
  saturation: number
}

export const DEFAULT_LOOK: Look = { frost: 52, tint: 50, refraction: 67, saturation: 62 }

export type Rgb = [number, number, number]

export type Optics = {
  /** Thickness of the glass as a share of the rim width. */
  depth: number
  /** Rim width as a share of the short side, and its limit in CSS px. */
  bezel: number
  maxBezel: number
  /** Gaussian deviation of the frost, CSS px. */
  blur: number
  saturate: number
  brightness: number
  contrast: number
  tint: Rgb
  tintAlpha: number
  lensTint: number
  /** Magnifies what is behind. */
  zoom: number
  /** Parts the colours at the rim, as a prism does. */
  dispersion: number
  /** 0 is a flat pane, 1 a polished dome with a highlight. */
  gloss: number
}

/** `mid` at `at`, `lo` at 0 and `hi` at 100, straight lines between. */
function piece(value: number, at: number, lo: number, mid: number, hi: number) {
  const v = Math.min(100, Math.max(0, value))
  return v <= at ? lo + (mid - lo) * (v / at) : mid + (hi - mid) * ((v - at) / (100 - at))
}

/** Below this short side (CSS px) the rim is held to a third of it, so a clear centre is left. */
const SMALL = 160

export function opticsOf(look: Look, appearance: Appearance, shortSide: number): Optics {
  const dark = appearance === 'dark'
  const d = DEFAULT_LOOK
  const tintAlpha = dark ? piece(look.tint, d.tint, 0, 0.1, 0.2) : piece(look.tint, d.tint, 0, 0.7, 0.92)
  return {
    depth: piece(look.refraction, d.refraction, 0, 1.6, 2.4),
    bezel: shortSide < SMALL ? 1 / 3 : 0.421,
    maxBezel: 44,
    blur: piece(look.frost, d.frost, 0, 10.351, 20),
    saturate: piece(look.saturation, d.saturation, 1, 2.252, 3),
    brightness: dark ? piece(look.tint, d.tint, 1, 0.8, 0.6) : 1,
    contrast: dark ? 1 : 0.9,
    tint: dark ? [20 / 255, 20 / 255, 24 / 255] : [1, 1, 1],
    tintAlpha,
    lensTint: dark ? 0.1 : tintAlpha + (1 - tintAlpha) * 0.4,
    zoom: 1,
    dispersion: 0,
    gloss: 0,
  }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** What the shader does to one backdrop colour, for working out contrast without reading pixels back. */
export function grade([r, g, b]: Rgb, o: Optics): Rgb {
  const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const one = (c: number, i: number) => {
    const saturated = clamp01(mix(luma, c, o.saturate))
    const toned = clamp01(saturated * o.brightness * o.contrast + 0.5 * (1 - o.contrast))
    return mix(toned, o.tint[i], o.tintAlpha)
  }
  return [one(r, 0), one(g, 1), one(b, 2)]
}

/** From one glass to another, for a change of theme that is not a jump. */
export function mixOptics(a: Optics, b: Optics, t: number): Optics {
  if (t <= 0) return a
  if (t >= 1) return b
  const out = { ...a }
  for (const key of Object.keys(a) as (keyof Optics)[]) if (key !== 'tint') out[key] = mix(a[key], b[key], t)
  out.tint = [mix(a.tint[0], b.tint[0], t), mix(a.tint[1], b.tint[1], t), mix(a.tint[2], b.tint[2], t)]
  return out
}
