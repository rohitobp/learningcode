import { useEffect, useRef, useState } from 'react'
import type { TopicId } from '../content'
import { DAY, NIGHT, draw, type DrawOpts, type Scene } from './engine'
import { emblemScene, islandScene, type IslandStage } from './islands'
import { mascotScene, type Pose } from './mascot'

/** Tema visual activo (lo fija App en <html data-theme>). */
export function useNight() {
  const read = () => document.documentElement.dataset.theme === 'noche'
  const [night, set] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => set(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    set(read())
    return () => mo.disconnect()
  }, [])
  return night
}

export const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reducido' || matchMedia('(prefers-reduced-motion: reduce)').matches

interface Props extends Pick<DrawOpts, 'yaw' | 'pitch'> {
  scene: Scene
  className?: string
  /** deja girarla arrastrando */
  spin?: boolean
}

export function LowPoly({ scene, className, yaw = 0.5, pitch, spin }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const night = useNight()
  const angle = useRef(yaw)
  const paintRef = useRef<() => void>(() => {})

  useEffect(() => {
    const cv = ref.current!
    angle.current = yaw
    const paint = () => {
      const { clientWidth: w, clientHeight: h } = cv
      if (!w || !h) return
      const dpr = Math.min(2, devicePixelRatio || 1)
      const W = Math.round(w * dpr)
      const H = Math.round(h * dpr)
      if (cv.width !== W || cv.height !== H) {
        cv.width = W
        cv.height = H
      }
      const ctx = cv.getContext('2d')!
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      draw(ctx, scene, w, h, { yaw: angle.current, pitch, light: night ? NIGHT : DAY })
    }
    paintRef.current = paint
    paint()
    const ro = new ResizeObserver(paint)
    ro.observe(cv)
    return () => ro.disconnect()
  }, [scene, yaw, pitch, night])

  useEffect(() => {
    if (!spin) return
    const cv = ref.current!
    let x = 0
    let id = -1
    const down = (e: PointerEvent) => {
      id = e.pointerId
      x = e.clientX
      cv.setPointerCapture(id)
    }
    const mv = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      angle.current += (e.clientX - x) * 0.012
      x = e.clientX
      paintRef.current()
    }
    const up = () => { id = -1 }
    cv.addEventListener('pointerdown', down)
    cv.addEventListener('pointermove', mv)
    cv.addEventListener('pointerup', up)
    cv.addEventListener('pointercancel', up)
    return () => {
      cv.removeEventListener('pointerdown', down)
      cv.removeEventListener('pointermove', mv)
      cv.removeEventListener('pointerup', up)
      cv.removeEventListener('pointercancel', up)
    }
  }, [spin])

  return <canvas ref={ref} className={`lowpoly ${spin ? 'spin' : ''} ${className ?? ''}`} aria-hidden="true" />
}

const YAW: Record<TopicId, number> = { prog: 0.5, web: 0.25, crea: 0.1, uso: 0.45, mates: 0.2, sis: 0.35, ciber: 0.4 }

export function Island({ topic, stage, className, spin }: { topic: TopicId; stage: IslandStage; className?: string; spin?: boolean }) {
  return <LowPoly scene={islandScene(topic, stage)} yaw={YAW[topic]} className={className} spin={spin} />
}

const emblemCache = new Map<TopicId, Scene>()
export function Emblem({ topic, size = 32 }: { topic: TopicId; size?: number }) {
  if (!emblemCache.has(topic)) emblemCache.set(topic, emblemScene(topic))
  const cls = size >= 52 ? 'em-l' : size >= 40 ? 'em-m' : 'em-s'
  return <LowPoly scene={emblemCache.get(topic)!} yaw={0.55} pitch={0.42} className={`emblem ${cls}`} />
}

const poses = new Map<Pose, Scene>()
/** Poli, la mascota. */
export function Mascot({ pose = 'idle', className }: { pose?: Pose; className?: string }) {
  if (!poses.has(pose)) poses.set(pose, mascotScene(pose))
  return <LowPoly scene={poses.get(pose)!} yaw={0.35} pitch={0.18} className={`mascot ${pose} ${className ?? ''}`} />
}

/** Mar facetado de fondo. */
export function Sea() {
  const ref = useRef<HTMLCanvasElement>(null)
  const night = useNight()
  useEffect(() => {
    const cv = ref.current!
    const ctx = cv.getContext('2d', { alpha: false })!
    let tris: { p: number[]; base: number; ph: number }[] = []
    let w = 0
    let h = 0
    const build = () => {
      w = innerWidth
      h = innerHeight
      const dpr = Math.min(1.5, devicePixelRatio || 1)
      cv.width = Math.round(w * dpr)
      cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const step = Math.max(64, Math.min(110, Math.sqrt((w * h) / 190)))
      const cols = Math.ceil(w / step) + 2
      const rows = Math.ceil(h / (step * 0.86)) + 2
      let seed = 5
      const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
      const P: [number, number][][] = []
      for (let j = 0; j <= rows; j++) {
        P.push([])
        for (let i = 0; i <= cols; i++) P[j].push([(i - 0.8 + (j % 2) * 0.5 + (r() - 0.5) * 0.55) * step, (j - 0.8 + (r() - 0.5) * 0.5) * step * 0.86])
      }
      tris = []
      const add = (a: [number, number], b: [number, number], c: [number, number]) => {
        const y = (a[1] + b[1] + c[1]) / 3 / h
        tris.push({ p: [...a, ...b, ...c], base: 0.25 + y * 0.45 + (r() - 0.5) * 0.3, ph: r() * 6.28 })
      }
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          if (j % 2) {
            add(P[j][i], P[j][i + 1], P[j + 1][i + 1])
            add(P[j][i], P[j + 1][i + 1], P[j + 1][i])
          } else {
            add(P[j][i], P[j][i + 1], P[j + 1][i])
            add(P[j][i + 1], P[j + 1][i + 1], P[j + 1][i])
          }
        }
    }
    const A = night ? [10, 30, 50] : [32, 116, 150]
    const B = night ? [24, 64, 88] : [86, 190, 200]
    const paint = (t: number) => {
      for (const tr of tris) {
        const k = Math.max(0, Math.min(1, tr.base + Math.sin(t * 0.0009 + tr.ph) * 0.07))
        const c = `rgb(${(A[0] + (B[0] - A[0]) * k) | 0},${(A[1] + (B[1] - A[1]) * k) | 0},${(A[2] + (B[2] - A[2]) * k) | 0})`
        ctx.fillStyle = c
        ctx.strokeStyle = c
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(tr.p[0], tr.p[1])
        ctx.lineTo(tr.p[2], tr.p[3])
        ctx.lineTo(tr.p[4], tr.p[5])
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      }
    }
    build()
    paint(0)
    let timer: ReturnType<typeof setInterval> | undefined
    const run = () => {
      clearInterval(timer)
      // en móvil el mar se queda quieto para no gastar batería
      if (!reducedMotion() && !matchMedia('(pointer: coarse)').matches && document.visibilityState === 'visible') timer = setInterval(() => paint(performance.now()), 110)
    }
    run()
    const onResize = () => {
      // en móvil la barra del navegador cambia la altura al desplazar: solo se rehace si cambia el ancho o crece
      if (innerWidth !== w || innerHeight > h) {
        build()
        paint(performance.now())
      }
    }
    addEventListener('resize', onResize)
    document.addEventListener('visibilitychange', run)
    return () => {
      clearInterval(timer)
      removeEventListener('resize', onResize)
      document.removeEventListener('visibilitychange', run)
    }
  }, [night])
  return <canvas ref={ref} className="sea" aria-hidden="true" />
}
