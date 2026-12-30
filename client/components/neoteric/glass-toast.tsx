'use client'

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react'

import { follow } from './engine/follow'
import { GlassPane, type GlassPaneProps } from './glass-pane'

export type ToastOptions = { /** A second line. */ detail?: string; action?: { label: string; onPress: () => void }; /** How long it stays, ms. 5000 by default, or 8000 with an action. 0 keeps it. */ stay?: number }
type Toast = ToastOptions & { id: number; text: string }

let toasts: Toast[] = []
let count = 0
const listeners = new Set<() => void>()
const none: Toast[] = []
const set = (next: Toast[]) => {
  toasts = next
  listeners.forEach((tell) => tell())
}
const listen = (tell: () => void) => {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

export const dismissToast = (id: number) => set(toasts.filter((t) => t.id !== id))

/** Says something from anywhere in the app. Needs one GlassToaster on the page. */
export function toast(text: string, options: ToastOptions = {}) {
  const id = ++count
  set([...toasts.slice(-3), { ...options, id, text }])
  return id
}

function Row({ id, text, detail, action, stay = action ? 8000 : 5000, back, ...pane }: Toast & { back: () => void } & Pick<GlassPaneProps, 'look' | 'appearance' | 'plain'>) {
  /** It stays while the pointer is on it or the focus is in it. */
  const m = useRef({ timer: 0, near: false, focus: false }).current
  const look = () => {
    clearTimeout(m.timer)
    if (stay && !m.near && !m.focus) m.timer = window.setTimeout(() => dismissToast(id), stay)
  }
  const set = (what: 'near' | 'focus', on: boolean) => {
    m[what] = on
    look()
  }
  useEffect(() => {
    look()
    return () => clearTimeout(m.timer)
  }, [])
  const leave = () => {
    if (m.focus) back()
    dismissToast(id)
  }
  return (
    <GlassPane radius={20} {...pane} className="glass-toast" onPointerEnter={() => set('near', true)} onPointerLeave={() => set('near', false)} onFocus={() => set('focus', true)} onBlur={() => set('focus', false)}>
      <p>
        <strong>{text}</strong>
        {detail && <span>{detail}</span>}
      </p>
      {action && (
        <button
          type="button"
          className="glass-toast-action"
          onClick={() => {
            leave()
            action.onPress()
          }}
        >
          {action.label}
        </button>
      )}
      <button type="button" className="glass-icon-button" aria-label="Dismiss" onClick={leave}>
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
          <path d="m4 4 8 8m0-8-8 8" />
        </svg>
      </button>
    </GlassPane>
  )
}

/** Where toasts appear. Put one inside the scene. */
export function GlassToaster({ className = '', ...pane }: Pick<GlassPaneProps, 'look' | 'appearance' | 'plain' | 'className'>) {
  const all = useSyncExternalStore(listen, () => toasts, () => none)
  // The others move when one comes or goes.
  useLayoutEffect(() => follow(400), [all])
  /** Where the keyboard came from. It goes back there when its toast goes. */
  const from = useRef<HTMLElement | null>(null)
  return (
    <div
      role="status"
      className={`glass-toaster ${className}`}
      onFocus={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) from.current = e.relatedTarget as HTMLElement
      }}
      onBlur={(e) => {
        // It went elsewhere. When only the window was left, the focus is still here.
        if (!e.currentTarget.contains(e.relatedTarget) && document.activeElement !== e.target) from.current = null
      }}
    >
      {all.map((t) => (
        <Row key={t.id} {...t} {...pane} back={() => from.current?.focus({ preventScroll: true })} />
      ))}
    </div>
  )
}
