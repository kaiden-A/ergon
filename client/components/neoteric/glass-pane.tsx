'use client'

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type CSSProperties, type ElementType } from 'react'

import type { Reading } from './engine/contrast'
import { DEFAULT_LOOK, opticsOf, type Appearance, type Look, type Optics } from './engine/look'
import type { PaneModel } from './engine/pane'
import { canDraw, onCanDraw, Pane, schedule } from './engine/renderer'
import { StagePane } from './engine/stage'
import { GlassDefaults, useScene } from './glass-scene'
import { useStage } from './glass-stage'
import './glass.css'

/** Whether a component stands inside a pane, on glass that is there already. */
export const InPane = createContext(false)

export type GlassPaneProps = ComponentProps<'div'> & {
  /** The element it is: a `div` if left out. */
  as?: ElementType
  look?: Look
  appearance?: Appearance
  /** Corner radius, CSS px. The scene's `corners` scale it; from 999 on it is round whatever they are. */
  radius?: number
  /** The element inside the pane that the lens sits on. */
  lensOn?: HTMLElement | null
  lensRadius?: number
  /** Darkens or lightens the glass where its text would be hard to read. */
  readable?: boolean
  /** Plain CSS even where the glass could be drawn. */
  plain?: boolean
  /** Changes to the glass itself, over what `look` gives. */
  optics?: Partial<Optics>
  /** On a stage: false clears the glass away, and brings it back when true. */
  present?: boolean
  /** Told when the contrast of the pane's text changes. */
  onReading?: (reading: Reading) => void
}

export function GlassPane({
  as: Tag = 'div',
  look: ownLook,
  appearance: ownAppearance,
  radius: ownRadius = 20,
  lensOn = null,
  lensRadius: ownLensRadius = 10,
  readable = true,
  plain = false,
  optics,
  present = true,
  onReading,
  className = '',
  style,
  children,
  ref,
  ...rest
}: GlassPaneProps) {
  const defaults = useContext(GlassDefaults)
  const look = ownLook ?? defaults.look ?? DEFAULT_LOOK
  const appearance = ownAppearance ?? defaults.appearance ?? 'dark'
  const { corners = 1 } = defaults
  const scaled = (r: number) => (r >= 999 ? r : r * corners)
  const radius = scaled(ownRadius)
  const lensRadius = scaled(ownLensRadius)
  const scene = useScene()
  const stage = useStage()
  const element = useRef<HTMLDivElement>(null)
  const hold = useCallback(
    (el: HTMLDivElement | null) => {
      element.current = el
      if (typeof ref === 'function') return ref(el)
      if (ref) ref.current = el
    },
    [ref],
  )
  const canvas = useRef<HTMLCanvasElement>(null)
  const [pane, setPane] = useState<PaneModel | null>(null)
  const drawable = useSyncExternalStore(onCanDraw, canDraw, () => false)
  const onStage = stage !== null && !plain
  const drawn = !onStage && scene !== null && drawable && !plain

  const options = { look, appearance, radius, lensRadius, readable, optics }
  useLayoutEffect(() => {
    const el = element.current!
    if (onStage) {
      const made = new StagePane(el, options, stage.wake)
      made.present = present
      stage.panes.add(made)
      setPane(made)
      const size = new ResizeObserver(stage.wake)
      size.observe(el)
      return () => {
        size.disconnect()
        stage.panes.delete(made)
        setPane(null)
      }
    }
    if (!drawn) return
    const made = new Pane(el, canvas.current!, options)
    scene.panes.add(made)
    setPane(made)
    const size = new ResizeObserver(schedule)
    size.observe(el)
    schedule()
    return () => {
      size.disconnect()
      scene.panes.delete(made)
      setPane(null)
    }
    // The options are kept up to date below.
  }, [scene, stage, onStage, drawn])

  useLayoutEffect(() => pane?.setOptions(options), [pane, look, appearance, radius, lensRadius, readable, optics])
  useLayoutEffect(() => {
    if (!(pane instanceof StagePane)) return
    pane.present = present
    stage?.wake()
  }, [pane, stage, present])
  useLayoutEffect(() => pane?.setLens(lensOn), [pane, lensOn])
  useEffect(() => {
    if (pane) pane.onReading = onReading
  }, [pane, onReading])

  const o = opticsOf(look, appearance, Infinity)
  const css = {
    '--glass-radius': `${radius}px`,
    '--glass-lens-radius': `${lensRadius}px`,
    '--glass-filter': `blur(${o.blur}px) saturate(${o.saturate}) brightness(${o.brightness})`,
    '--glass-tint': `rgb(${o.tint.map((c) => c * 255).join(' ')} / ${readable ? Math.max(o.tintAlpha, appearance === 'dark' ? 0.62 : 0.72) : o.tintAlpha})`,
    ...style,
  } as CSSProperties

  return (
    <Tag {...rest} ref={hold} className={`glass-pane ${className}`} data-glass={appearance} data-plain={drawn || onStage ? undefined : ''} style={css}>
      {drawn && <canvas ref={canvas} className="glass-pane-canvas" aria-hidden="true" />}
      <InPane value={true}>{children}</InPane>
    </Tag>
  )
}
