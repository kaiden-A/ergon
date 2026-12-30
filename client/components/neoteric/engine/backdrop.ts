import type { MouseEvent, PointerEvent } from 'react'

let began: EventTarget | null = null

/** Closes a dialog from the dimmed page around it, but only when the press began there: text that is marked to past the edge does not count. */
export const fromBackdrop = (close: () => void) => ({
  onPointerDown(e: PointerEvent) {
    began = e.target
  },
  onClick(e: MouseEvent) {
    if (e.target === e.currentTarget && began === e.currentTarget) close()
  },
})
