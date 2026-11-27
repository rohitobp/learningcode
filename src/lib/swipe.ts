import { useEffect, useRef, type RefObject } from 'react'

/** Deslizar a izquierda o derecha con el dedo, sin molestar al desplazamiento vertical. */
export function useSwipe(ref: RefObject<HTMLElement | null>, onLeft: () => void, onRight: () => void) {
  const fns = useRef({ onLeft, onRight })
  fns.current = { onLeft, onRight }
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let start: { x: number; y: number; t: number } | null = null
    const down = (e: TouchEvent) => {
      const t = e.touches[0]
      const edge = t.clientX < 24 || t.clientX > innerWidth - 24 // gesto «atrás» del sistema
      const inner = e.target instanceof Element && e.target.closest('pre')
      start = e.touches.length === 1 && !edge && !inner ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null
    }
    const up = (e: TouchEvent) => {
      if (!start) return
      const t = e.changedTouches[0]
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.8 && e.timeStamp - start.t < 700) (dx < 0 ? fns.current.onLeft : fns.current.onRight)()
      start = null
    }
    el.addEventListener('touchstart', down, { passive: true })
    el.addEventListener('touchend', up, { passive: true })
    return () => {
      el.removeEventListener('touchstart', down)
      el.removeEventListener('touchend', up)
    }
  }, [ref])
}
