import { grade, type Appearance, type Optics, type Rgb } from './look'

/** The text colours the kit uses on each glass (also in glass.css). */
export const INK: Record<Appearance, Rgb> = { dark: [1, 1, 1], light: [13 / 255, 14 / 255, 18 / 255] }
export const SCRIM: Record<Appearance, Rgb> = { dark: [0, 0, 0], light: [1, 1, 1] }

/** A little over 4.5, which leaves room for secondary text at 90 %. */
const TARGET = 5.6

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const luminance = ([r, g, b]: Rgb) => 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)

const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
const over = (c: Rgb, layer: Rgb, a: number): Rgb => [c[0] + (layer[0] - c[0]) * a, c[1] + (layer[1] - c[1]) * a, c[2] + (layer[2] - c[2]) * a]

export type Reading = { scrim: number; contrast: number }

/** The glass under the lens is a little brighter and has a white veil instead of the pane's tint (see `lens` in shaders.ts). */
function lensGlass(cell: Rgb, optics: Optics): Rgb {
  const [r, g, b] = grade(cell, { ...optics, tintAlpha: 0 })
  return [Math.min(1, r * 1.08), Math.min(1, g * 1.08), Math.min(1, b * 1.08)]
}

/**
 * `cells`: the colours behind the pane, or behind the lens. `readable` off leaves the glass as it is
 * and only measures.
 */
export function readContrast(cells: Rgb[], optics: Optics, appearance: Appearance, readable: boolean, lens = false): Reading {
  const ink = luminance(INK[appearance])
  const at = (glass: Rgb, scrim: number) => {
    const under = over(glass, SCRIM[appearance], scrim)
    return ratio(ink, luminance(lens ? over(under, [1, 1, 1], optics.lensTint) : under))
  }
  let worst: Rgb | undefined
  let contrast = Infinity
  for (const cell of cells) {
    const glass = lens ? lensGlass(cell, optics) : grade(cell, optics)
    const c = at(glass, 0)
    if (c < contrast) {
      contrast = c
      worst = glass
    }
  }
  if (!worst) return { scrim: 0, contrast: 21 }
  if (!readable || contrast >= TARGET) return { scrim: 0, contrast }

  let lo = 0
  let hi = 1
  for (let i = 0; i < 10; i++) {
    const middle = (lo + hi) / 2
    if (at(worst, middle) >= TARGET) hi = middle
    else lo = middle
  }
  return { scrim: hi, contrast: at(worst, hi) }
}
