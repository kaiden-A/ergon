const LEAD = 22
const TRAIL = 15
const DAMPING = 0.82
const MAX_STEP = 0.05

export type Box = { x: number; y: number; w: number; h: number }

type Edge = { pos: number; vel: number; target: number; omega: number }

const edge = (at: number): Edge => ({ pos: at, vel: 0, target: at, omega: LEAD })

/** The exact solution of a damped spring over `dt`, so it looks the same at 60 and 240 Hz. */
function step(e: Edge, dt: number) {
  const w = e.omega
  const wd = w * Math.sqrt(1 - DAMPING * DAMPING)
  const off = e.pos - e.target
  const decay = Math.exp(-DAMPING * w * dt)
  const s = Math.sin(wd * dt)
  const c = Math.cos(wd * dt)
  const pos = e.target + decay * (off * c + ((e.vel + DAMPING * w * off) / wd) * s)
  e.vel = decay * (e.vel * c - ((w * w * off + DAMPING * w * e.vel) / wd) * s)
  e.pos = pos
}

/** The stiffness of the near and the far edge for a travel of `by` along an axis. */
const pace = (by: number) => (Math.abs(by) < 0.5 ? [LEAD, LEAD] : by > 0 ? [TRAIL, LEAD] : [LEAD, TRAIL])

export class BoxSpring {
  private edges: [Edge, Edge, Edge, Edge]

  constructor(b: Box) {
    this.edges = [edge(b.x), edge(b.y), edge(b.x + b.w), edge(b.y + b.h)]
  }

  snap(b: Box) {
    this.edges = [edge(b.x), edge(b.y), edge(b.x + b.w), edge(b.y + b.h)]
  }

  slideTo(b: Box) {
    const to = [b.x, b.y, b.x + b.w, b.y + b.h]
    const [l, t, r, d] = this.edges
    const dx = (to[0] + to[2] - l.target - r.target) / 2
    const dy = (to[1] + to[3] - t.target - d.target) / 2
    this.edges.forEach((e, i) => (e.target = to[i]))
    ;[l.omega, r.omega] = pace(dx)
    ;[t.omega, d.omega] = pace(dy)
  }

  /** Moves on by `dt` seconds; false once it is at rest, exactly on its target. */
  advance(dt: number) {
    let moving = false
    for (const e of this.edges) {
      step(e, Math.min(dt, MAX_STEP))
      if (Math.abs(e.pos - e.target) < 0.1 && Math.abs(e.vel) < 1) {
        e.pos = e.target
        e.vel = 0
      } else moving = true
    }
    return moving
  }

  get box(): Box {
    const [l, t, r, d] = this.edges
    return { x: l.pos, y: t.pos, w: r.pos - l.pos, h: d.pos - t.pos }
  }
}
