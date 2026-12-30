'use client'

import { useLayoutEffect, useRef, type RefObject } from 'react'

import { follow } from './engine/follow'

const SPRING = 'linear(0, 0.26 9%, 0.7 21%, 0.97 34%, 1.045 45%, 1.03 58%, 1.005 76%, 1)'
const MS = 520

/**
 * Lets a box that is as wide as its words grow and shrink on a spring when they change, instead of jumping.
 * `words` is what decides its width.
 */
export function useFit(box: RefObject<HTMLElement | null>, words: () => string) {
  const last = useRef<{ words: string; width: number; run?: Animation }>({ words: '', width: 0 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const was = last.current
    const now = words()
    if (now === was.words) return
    const first = !was.words
    was.words = now
    const from = was.run ? el.getBoundingClientRect().width : was.width
    was.run?.cancel()
    was.run = undefined
    const to = el.offsetWidth
    was.width = to
    if (first || !from || Math.abs(to - from) < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    el.dataset.fitting = ''
    const run = el.animate([{ width: `${from}px` }, { width: `${to}px` }], { duration: MS, easing: SPRING })
    was.run = run
    const end = () => {
      if (was.run !== run) return
      was.run = undefined
      delete el.dataset.fitting
    }
    run.onfinish = end
    follow(MS + 60)
  })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    // The width can also change for other reasons, such as a narrower window.
    const size = new ResizeObserver(() => {
      if (!last.current.run) last.current.width = el.offsetWidth
    })
    size.observe(el)
    return () => {
      size.disconnect()
      last.current.run?.cancel()
      last.current = { words: '', width: 0 }
    }
  }, [])
}
