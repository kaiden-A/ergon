'use client'

import { createContext, useContext, useLayoutEffect, useRef, useState, type ComponentProps } from 'react'

import { Stage, type LiveBackdrop } from './engine/stage'

export const StageContext = createContext<Stage | null>(null)
/** The stage around a component; null without one, before it is ready, and where there is no WebGL2. */
export const useStage = () => useContext(StageContext)

export type GlassStageProps = ComponentProps<'div'> & {
  /** Keep it the same object: a new one is not picked up. */
  backdrop: LiveBackdrop
  onStage?: (stage: Stage) => (() => void) | void
}

/** A scene whose backdrop is alive. Glass on it is drawn in one canvas; panes must not overlap. */
export function GlassStage({ backdrop, onStage, className = '', children, ...rest }: GlassStageProps) {
  const root = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const first = useRef({ backdrop, onStage })

  useLayoutEffect(() => {
    // Made here and not in the markup: a canvas gives its context only once.
    const canvas = document.createElement('canvas')
    canvas.className = 'glass-scene-canvas'
    canvas.setAttribute('aria-hidden', 'true')
    root.current!.prepend(canvas)
    let made: Stage
    try {
      made = new Stage(canvas, first.current.backdrop, (lost) => setStage(lost ? null : made))
    } catch {
      canvas.remove()
      return
    }
    const size = new ResizeObserver(() => made.resize())
    size.observe(canvas)
    const leave = first.current.onStage?.(made)
    setStage(made)
    return () => {
      leave?.()
      size.disconnect()
      made.destroy()
      canvas.remove()
      setStage(null)
    }
  }, [])

  return (
    <div {...rest} ref={root} className={`glass-scene ${className}`} data-live={stage ? '' : undefined}>
      <StageContext value={stage}>{children}</StageContext>
    </div>
  )
}
