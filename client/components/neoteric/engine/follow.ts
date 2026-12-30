import { schedule } from './renderer'

/** Keeps the glass in step with a pane that CSS is moving, for this many ms. */
export function follow(ms: number) {
  const end = performance.now() + ms
  const step = () => {
    schedule()
    if (performance.now() < end) requestAnimationFrame(step)
  }
  step()
}
