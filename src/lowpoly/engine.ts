// Motor low-poly: mallas 3D sencillas que se dibujan en un canvas 2D con sombreado plano.

export type V3 = [number, number, number]
export type RGB = [number, number, number]

export interface Face {
  pts: V3[]
  color: RGB
  /** 0 = normal · 1 = brilla sin sombra (lava, ventanas, cristales) */
  glow?: number
  alpha?: number
}

/** Un objeto se ordena entero por su punto de apoyo; sus caras, entre ellas. */
export interface Solid {
  anchor: V3
  faces: Face[]
}

export interface Scene {
  ground: Face[]
  solids: Solid[]
  /** radio aproximado, para encajar en el lienzo */
  radius: number
  /** altura del punto más alto */
  height: number
}

export function hex(h: string): RGB {
  const n = parseInt(h.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

export function rngFrom(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}

/* ---------- piezas (y hacia arriba; caras en sentido antihorario vistas desde fuera) ---------- */

const ring = (n: number, r: number, y: number, rot = 0): V3[] =>
  Array.from({ length: n }, (_, i) => {
    const a = rot + (i / n) * Math.PI * 2
    return [Math.cos(a) * r, y, Math.sin(a) * r] as V3
  })

export function prism(n: number, r0: number, r1: number, y0: number, y1: number, color: RGB, opts: { rot?: number; top?: RGB; glow?: number } = {}): Face[] {
  const rot = opts.rot ?? 0
  const lo = ring(n, r0, y0, rot)
  const out: Face[] = []
  if (r1 < 0.001) {
    const tip: V3 = [0, y1, 0]
    for (let i = 0; i < n; i++) out.push({ pts: [lo[(i + 1) % n], lo[i], tip], color, glow: opts.glow })
    return out
  }
  const hi = ring(n, r1, y1, rot)
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    out.push({ pts: [lo[j], lo[i], hi[i], hi[j]], color, glow: opts.glow })
  }
  out.push({ pts: [...hi].reverse(), color: opts.top ?? color, glow: opts.glow })
  return out
}

export const cone = (n: number, r: number, y0: number, y1: number, color: RGB, rot = 0, glow?: number) => prism(n, r, 0, y0, y1, color, { rot, glow })

export function box(w: number, h: number, d: number, color: RGB, opts: { y?: number; top?: RGB; glow?: number } = {}): Face[] {
  const y0 = opts.y ?? 0
  const y1 = y0 + h
  const x = w / 2
  const z = d / 2
  const g = opts.glow
  return [
    { pts: [[-x, y0, z], [x, y0, z], [x, y1, z], [-x, y1, z]], color, glow: g },
    { pts: [[x, y0, -z], [-x, y0, -z], [-x, y1, -z], [x, y1, -z]], color, glow: g },
    { pts: [[x, y0, z], [x, y0, -z], [x, y1, -z], [x, y1, z]], color, glow: g },
    { pts: [[-x, y0, -z], [-x, y0, z], [-x, y1, z], [-x, y1, -z]], color, glow: g },
    { pts: [[-x, y1, z], [x, y1, z], [x, y1, -z], [-x, y1, -z]], color: opts.top ?? color, glow: g },
  ]
}

/** Tejado a dos aguas. */
export function roof(w: number, h: number, d: number, y: number, color: RGB, side: RGB): Face[] {
  const x = w / 2
  const z = d / 2
  const y1 = y + h
  return [
    { pts: [[-x, y, z], [x, y, z], [x, y1, 0], [-x, y1, 0]], color },
    { pts: [[x, y, -z], [-x, y, -z], [-x, y1, 0], [x, y1, 0]], color },
    { pts: [[x, y, z], [x, y, -z], [x, y1, 0]], color: side },
    { pts: [[-x, y, -z], [-x, y, z], [-x, y1, 0]], color: side },
  ]
}

export function octa(r: number, h: number, y: number, color: RGB, glow = 0, n = 4): Face[] {
  const mid = ring(n, r, y + h * 0.42)
  const top: V3 = [0, y + h, 0]
  const bot: V3 = [0, y, 0]
  const out: Face[] = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    out.push({ pts: [mid[j], mid[i], top], color, glow })
    out.push({ pts: [mid[i], mid[j], bot], color, glow })
  }
  return out
}

/** Esfera facetada (icosaedro), opcionalmente aplastada. */
export function ico(r: number, color: RGB, opts: { y?: number; sy?: number; glow?: number; jitter?: number; rng?: () => number } = {}): Face[] {
  const t = (1 + Math.sqrt(5)) / 2
  const raw: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]]
  const j = opts.jitter ?? 0
  const v = raw.map(p => {
    const n = norm(p)
    const k = r * (1 + (opts.rng ? (opts.rng() - 0.5) * j : 0))
    return [n[0] * k, n[1] * k * (opts.sy ?? 1) + (opts.y ?? 0), n[2] * k] as V3
  })
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  return f.map(([a, b, c]) => ({ pts: [v[a], v[b], v[c]], color, glow: opts.glow }))
}

export function move(faces: Face[], x: number, y: number, z: number, rotY = 0, scale = 1): Face[] {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  return faces.map(f => ({
    ...f,
    pts: f.pts.map(([px, py, pz]) => [(px * c + pz * s) * scale + x, py * scale + y, (-px * s + pz * c) * scale + z] as V3),
  }))
}

export const solid = (x: number, y: number, z: number, faces: Face[], rotY = 0, scale = 1): Solid => ({ anchor: [x, y, z], faces: move(faces, x, y, z, rotY, scale) })

/* ---------- terreno ---------- */

export interface TerrainOpts {
  seed: number
  radius: number
  height: number
  sides?: number
  /** colores de dentro afuera: cima, medio, playa */
  top: RGB
  mid: RGB
  beach: RGB
  shallow: RGB
  /** perfil de altura: 1 = cúpula, >1 = meseta */
  plateau?: number
}

export interface Terrain {
  faces: Face[]
  /** altura del suelo en un punto */
  at: (x: number, z: number) => number
  rad: (angle: number) => number
}

export function terrain(o: TerrainOpts): Terrain {
  const rng = rngFrom(o.seed)
  const n = o.sides ?? 13
  const levels = [
    { r: 0.36, h: 1 },
    { r: 0.68, h: 0.62 + 0.3 * ((o.plateau ?? 1) - 1) },
    { r: 0.88, h: 0.2 },
    { r: 1, h: 0.02 },
  ]
  const wobble = Array.from({ length: n }, () => 0.84 + rng() * 0.3)
  const rows: V3[][] = levels.map((l, li) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + (li % 2) * 0.5) / n) * Math.PI * 2
      const w = li % 2 ? (wobble[i] + wobble[(i + 1) % n]) / 2 : wobble[i]
      const r = o.radius * l.r * w * (1 + (rng() - 0.5) * 0.06)
      const y = li === levels.length - 1 ? 0 : o.height * l.h * (1 + (rng() - 0.5) * 0.35)
      return [Math.cos(a) * r, y, Math.sin(a) * r] as V3
    }),
  )
  const center: V3 = [0, o.height * 1.04, 0]
  const faces: Face[] = []
  const tint = (c: RGB): RGB => mix(c, rng() > 0.5 ? [255, 255, 255] : [0, 20, 40], rng() * 0.09)
  for (let i = 0; i < n; i++) faces.push({ pts: [rows[0][(i + 1) % n], rows[0][i], center], color: tint(o.top) })
  for (let li = 0; li < rows.length - 1; li++) {
    const A = rows[li]
    const B = rows[li + 1]
    const col = li === 0 ? o.top : li === 1 ? o.mid : o.beach
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      if (li % 2 === 0) {
        // A en ángulo i, B en i+0,5
        faces.push({ pts: [A[i], A[j], B[i]], color: tint(col) })
        faces.push({ pts: [A[j], B[j], B[i]], color: tint(col) })
      } else {
        faces.push({ pts: [A[i], B[j], B[i]], color: tint(col) })
        faces.push({ pts: [A[i], A[j], B[j]], color: tint(col) })
      }
    }
  }
  // aguas poco profundas alrededor
  const last = rows[rows.length - 1]
  for (const [k, alpha] of [[1.34, 0.3], [1.16, 0.5]] as const) {
    const outer = last.map(p => [p[0] * k * (0.97 + rng() * 0.06), 0, p[2] * k * (0.97 + rng() * 0.06)] as V3)
    faces.unshift({ pts: outer.reverse(), color: o.shallow, alpha, glow: 0.75 })
  }
  const rad = (angle: number) => {
    const t = ((angle / (Math.PI * 2)) % 1 + 1) % 1 * n
    const i = Math.floor(t)
    return o.radius * (wobble[i % n] + (wobble[(i + 1) % n] - wobble[i % n]) * (t - i))
  }
  const at = (x: number, z: number) => {
    const k = Math.hypot(x, z) / rad(Math.atan2(z, x))
    const prof = [{ r: 0, h: 1.04 }, ...levels]
    for (let i = 1; i < prof.length; i++)
      if (k <= prof[i].r) return o.height * (prof[i - 1].h + (prof[i].h - prof[i - 1].h) * ((k - prof[i - 1].r) / (prof[i].r - prof[i - 1].r)))
    return 0
  }
  return { faces, at, rad }
}

/* ---------- dibujo ---------- */

export interface Light {
  dir: V3
  ambient: number
  diffuse: number
  sun: RGB
  shade: RGB
}

export const DAY: Light = { dir: norm([-0.55, 0.78, 0.42]), ambient: 0.58, diffuse: 0.6, sun: [255, 238, 205], shade: [58, 92, 140] }
export const NIGHT: Light = { dir: norm([-0.35, 0.8, 0.5]), ambient: 0.36, diffuse: 0.36, sun: [168, 200, 255], shade: [12, 26, 58] }

function shade(color: RGB, n: V3, light: Light, glow: number): RGB {
  const d = Math.max(0, n[0] * light.dir[0] + n[1] * light.dir[1] + n[2] * light.dir[2])
  const k = light.ambient + light.diffuse * d
  const lit: RGB = [color[0] * (light.sun[0] / 255) * k, color[1] * (light.sun[1] / 255) * k, color[2] * (light.sun[2] / 255) * k]
  const cold = mix(lit, light.shade, (1 - d) * 0.2)
  const out = glow ? mix(cold, color, glow) : cold
  return [Math.min(255, out[0]), Math.min(255, out[1]), Math.min(255, out[2])]
}

export interface DrawOpts {
  yaw?: number
  pitch?: number
  light?: Light
  /** píxeles por unidad; si falta, se encaja la escena */
  scale?: number
  cx?: number
  cy?: number
}

export function draw(ctx: CanvasRenderingContext2D, scene: Scene, w: number, h: number, o: DrawOpts = {}) {
  const yaw = o.yaw ?? 0.5
  const pitch = o.pitch ?? 0.56
  const light = o.light ?? DAY
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw)
  const sp = Math.sin(pitch), cp = Math.cos(pitch)
  const spanX = scene.radius * 2
  const spanY = scene.radius * 2 * sp + scene.height * cp
  const scale = o.scale ?? Math.min(w / spanX, h / spanY) * 0.98
  const cx = o.cx ?? w / 2
  const cy = o.cy ?? h / 2 + (scene.height * cp * scale) / 2

  const rotate = (p: V3): V3 => [p[0] * cyaw + p[2] * syaw, p[1], -p[0] * syaw + p[2] * cyaw]
  const depth = (p: V3) => p[2] * cp + p[1] * sp

  const paint = (faces: Face[]) => {
    const list: { path: [number, number][]; z: number; fill: string; alpha: number }[] = []
    for (const f of faces) {
      const r = f.pts.map(rotate)
      let nrm = norm(cross(sub(r[1], r[0]), sub(r[2], r[0])))
      // cara vista por detrás: se descarta (las planas del agua se dibujan siempre)
      const facing = nrm[1] * sp + nrm[2] * cp
      if (facing <= 0) {
        if (f.alpha === undefined) continue
        nrm = [-nrm[0], -nrm[1], -nrm[2]]
      }
      const c = shade(f.color, nrm, light, f.glow ?? 0)
      let z = 0
      for (const p of r) z += depth(p)
      list.push({
        path: r.map(p => [cx + p[0] * scale, cy - (p[1] * cp - p[2] * sp) * scale]),
        z: f.alpha === undefined ? z / r.length : -1e6,
        fill: `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`,
        alpha: f.alpha ?? 1,
      })
    }
    list.sort((a, b) => a.z - b.z)
    for (const f of list) {
      ctx.globalAlpha = f.alpha
      ctx.beginPath()
      f.path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.closePath()
      ctx.fillStyle = f.fill
      ctx.fill()
      if (f.alpha === 1) {
        // tapa las costuras entre triángulos vecinos
        ctx.strokeStyle = f.fill
        ctx.lineWidth = 0.8
        ctx.lineJoin = 'round'
        ctx.stroke()
      }
    }
    ctx.globalAlpha = 1
  }

  paint(scene.ground)
  const order = scene.solids.map(s => ({ s, z: rotate(s.anchor)[2] })).sort((a, b) => a.z - b.z)
  for (const { s } of order) paint(s.faces)
}
