import { useEffect, useRef } from 'react'
import { reducedMotion } from '../lowpoly/LowPoly'

const COLORS = ['#ffbe4d', '#f2745f', '#2c9c99', '#8fd0ea', '#7fb74d', '#ffffff']

/** Lluvia de triángulos al superar un test. */
export function Shards() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (reducedMotion()) return
    const cv = ref.current!
    const ctx = cv.getContext('2d')!
    const w = (cv.width = cv.clientWidth)
    const h = (cv.height = cv.clientHeight)
    const parts = Array.from({ length: 46 }, (_, i) => {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
      const v = 260 + Math.random() * 420
      return { x: w / 2, y: h * 0.42, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 5 + Math.random() * 11, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 9, c: COLORS[i % COLORS.length], k: 0.5 + Math.random() * 0.5 }
    })
    let raf = 0
    const t0 = performance.now()
    let last = t0
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const life = (now - t0) / 1900
      ctx.clearRect(0, 0, w, h)
      for (const p of parts) {
        p.vy += 900 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.rot += p.vr * dt
        ctx.globalAlpha = Math.max(0, 1 - life)
        ctx.fillStyle = p.c
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.scale(Math.cos(p.rot * 1.7) * 0.6 + 0.4, 1)
        ctx.beginPath()
        ctx.moveTo(0, -p.r)
        ctx.lineTo(p.r * p.k, p.r * 0.7)
        ctx.lineTo(-p.r, p.r * 0.5)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
      if (life < 1) raf = requestAnimationFrame(step)
      else ctx.clearRect(0, 0, w, h)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <canvas ref={ref} className="shards" aria-hidden="true" />
}
