import type { TopicId } from '../content'
import { box, cone, hex, ico, mix, move, octa, prism, rngFrom, roof, solid, terrain, type Face, type RGB, type Scene, type Solid, type Terrain } from './engine'

export type IslandStage = 0 | 1 | 2 | 3 | 4

const C = {
  grass: hex('#7fb74d'), grass2: hex('#5f9a45'), sand: hex('#f0d69a'), shallow: hex('#a6ece0'),
  trunk: hex('#8a5a3b'), leaf: hex('#4f9d55'), leaf2: hex('#7cbf4e'), pine: hex('#2f7a5f'), rock: hex('#9aa3a6'), rock2: hex('#747f85'),
  white: hex('#f6f3ea'), red: hex('#e4574c'), sun: hex('#ffbe4d'), wood: hex('#a9713f'), teal: hex('#2c9c99'), navy: hex('#27506b'),
  coral: hex('#f2745f'), sky: hex('#8fd0ea'), basalt: hex('#4b4650'), basalt2: hex('#6a5f63'), lava: hex('#ff7a2e'), ember: hex('#ffc04a'),
  mint: hex('#9fe0c3'), steel: hex('#c7d3d8'), steel2: hex('#8fa2ad'), snow: hex('#eef5f7'), stone: hex('#c9c8c4'), stone2: hex('#a3a5a8'),
  dune: hex('#e9c47c'), dune2: hex('#d9a95f'), marble: hex('#f4ead8'), glow: hex('#fff0b0'), dirt: hex('#b98d58'),
}

/* ---------- adornos ---------- */

const tree = (s = 1, leaf: RGB = C.leaf): Face[] => [...prism(5, 0.05 * s, 0.04 * s, 0, 0.2 * s, C.trunk), ...ico(0.2 * s, leaf, { y: 0.34 * s, sy: 1.15 })]
const pine = (s = 1, col: RGB = C.pine): Face[] => [
  ...prism(5, 0.04 * s, 0.04 * s, 0, 0.14 * s, C.trunk), ...cone(6, 0.2 * s, 0.1 * s, 0.38 * s, col), ...cone(6, 0.14 * s, 0.28 * s, 0.58 * s, mix(col, C.white, 0.12), 0.4),
]
const palm = (s = 1): Face[] => {
  const out = [...prism(5, 0.045 * s, 0.03 * s, 0, 0.44 * s, C.wood)]
  for (let i = 0; i < 6; i++) {
    const leaf: Face[] = [
      { pts: [[0, 0, 0], [0.13, 0.06, 0.06], [0.28, -0.07, 0]], color: C.leaf2 },
      { pts: [[0, 0, 0], [0.28, -0.07, 0], [0.13, 0.06, -0.06]], color: C.leaf },
      { pts: [[0, 0, 0], [0.13, 0.06, -0.06], [0.13, 0.06, 0.06]], color: C.leaf2 },
    ]
    out.push(...move(leaf, 0, 0.44 * s, 0, (i / 6) * Math.PI * 2, s))
  }
  return out
}
const rock = (s: number, seed: number, col: RGB = C.rock): Face[] => ico(0.14 * s, col, { y: 0.05 * s, sy: 0.75, jitter: 0.5, rng: rngFrom(seed) })
const house = (wall: RGB, top: RGB, s = 1): Face[] => [
  ...box(0.3 * s, 0.2 * s, 0.24 * s, wall), ...roof(0.36 * s, 0.15 * s, 0.3 * s, 0.2 * s, top, wall),
  ...move(box(0.06 * s, 0.1 * s, 0.01 * s, C.trunk), 0, 0, 0.125 * s),
]
const flag = (h: number, col: RGB): Face[] => [
  ...prism(4, 0.015, 0.015, 0, h, C.white),
  { pts: [[0.01, h - 0.15, 0], [0.22, h - 0.075, 0.02], [0.01, h, 0]], color: col, glow: 0.35 },
  { pts: [[0.01, h, 0], [0.22, h - 0.075, 0.02], [0.01, h - 0.15, 0]], color: col, glow: 0.35 },
]
const cloud = (s = 1): Face[] => [
  ...ico(0.2 * s, C.white, { sy: 0.7, glow: 0.35 }), ...move(ico(0.15 * s, C.white, { sy: 0.7, glow: 0.35 }), 0.2 * s, -0.02, 0.03), ...move(ico(0.13 * s, C.white, { sy: 0.7, glow: 0.35 }), -0.19 * s, -0.03, 0),
]
const boat = (hull: RGB = C.red, sail: RGB = C.white): Face[] => [
  { pts: [[-0.22, 0.12, 0.1], [-0.16, 0, 0.06], [0.16, 0, 0.06], [0.3, 0.14, 0]], color: hull },
  { pts: [[0.3, 0.14, 0], [0.16, 0, -0.06], [-0.16, 0, -0.06], [-0.22, 0.12, -0.1]], color: hull },
  { pts: [[-0.22, 0.12, -0.1], [-0.16, 0, -0.06], [-0.16, 0, 0.06], [-0.22, 0.12, 0.1]], color: hull },
  { pts: [[-0.22, 0.12, 0.1], [0.3, 0.14, 0], [-0.22, 0.12, -0.1]], color: C.wood },
  ...prism(4, 0.014, 0.014, 0.1, 0.62, C.trunk),
  { pts: [[0.02, 0.18, 0], [0.27, 0.2, 0.05], [0.02, 0.6, 0]], color: sail, glow: 0.6 },
  { pts: [[0.02, 0.6, 0], [0.27, 0.2, 0.05], [0.02, 0.18, 0]], color: sail, glow: 0.6 },
  { pts: [[-0.02, 0.18, 0], [-0.02, 0.52, 0], [-0.18, 0.2, 0.03]], color: mix(sail, C.sun, 0.35), glow: 0.6 },
  { pts: [[-0.18, 0.2, 0.03], [-0.02, 0.52, 0], [-0.02, 0.18, 0]], color: mix(sail, C.sun, 0.35), glow: 0.6 },
]

export const boatScene = (): Scene => ({ ground: [], solids: [solid(0, 0, 0, boat(), 0.5)], radius: 0.34, height: 0.6 })

/* ---------- colocador ---------- */

class Builder {
  solids: Solid[] = []
  private rng: () => number
  private taken: [number, number, number][] = []
  constructor(private t: Terrain, seed: number) {
    this.rng = rngFrom(seed)
  }
  put(x: number, z: number, faces: Face[], rot = 0, scale = 1, dy = 0) {
    this.solids.push(solid(x, this.t.at(x, z) - 0.02 + dy, z, faces, rot, scale))
    this.taken.push([x, z, 0.26])
  }
  /** en el agua o flotando, sin apoyar en el terreno */
  raw(x: number, y: number, z: number, faces: Face[], rot = 0, scale = 1) {
    this.solids.push(solid(x, y, z, faces, rot, scale))
  }
  reserve(x: number, z: number, r: number) {
    this.taken.push([x, z, r])
  }
  scatter(n: number, kMin: number, kMax: number, make: (i: number) => Face[], gap = 0.2) {
    for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) {
      const a = this.rng() * Math.PI * 2
      const r = this.t.rad(a) * (kMin + this.rng() * (kMax - kMin))
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      if (this.taken.some(([tx, tz, tr]) => Math.hypot(tx - x, tz - z) < Math.max(tr, gap))) continue
      this.solids.push(solid(x, this.t.at(x, z) - 0.02, z, make(i), this.rng() * 6, 0.8 + this.rng() * 0.45))
      this.taken.push([x, z, gap])
      i++
    }
  }
}

type Recipe = {
  seed: number
  top: RGB
  mid: RGB
  beach: RGB
  height: number
  plateau?: number
  build: (b: Builder, s: IslandStage) => void
}

const recipes: Record<TopicId, Recipe> = {
  // Isla Bloque: piezas que se van apilando hasta formar una torre en escalera
  prog: {
    seed: 11, top: C.grass, mid: C.grass2, beach: C.sand, height: 0.26, plateau: 1.7,
    build(b, s) {
      const cols = [C.coral, C.sun, C.teal, C.sky]
      const cube = (c: RGB, k = 0.3) => box(k, k, k, c, { top: mix(c, C.white, 0.28) })
      b.reserve(0, 0, 0.62)
      b.put(-0.28, 0.2, cube(cols[0]), 0.2)
      if (s >= 1) { b.put(0.18, 0.3, cube(cols[1]), -0.1); b.put(0.42, -0.02, cube(cols[2]), 0.1) }
      if (s >= 2) { b.put(0.08, -0.16, cube(cols[3], 0.36), 0.05); b.put(-0.36, -0.2, cube(cols[1], 0.28), 0.3) }
      if (s >= 3) { b.put(0.08, -0.16, cube(cols[0], 0.33), 0.3, 1, 0.36); b.put(0.42, -0.02, cube(cols[3], 0.26), 0.4, 1, 0.3) }
      if (s >= 4) { b.put(0.08, -0.16, cube(cols[1], 0.3), 0, 1, 0.69); b.put(0.08, -0.16, flag(0.42, C.red), 0, 1, 0.99) }
      b.scatter(2 + s * 2, 0.45, 0.74, i => tree(0.9, i % 2 ? C.leaf : C.leaf2))
      b.scatter(3, 0.8, 0.92, i => rock(0.8, i + 3), 0.16)
    },
  },
  // Puerto Web: faro, casas con tejado turquesa, muelle y barca
  web: {
    seed: 25, top: C.grass, mid: mix(C.grass, C.sand, 0.45), beach: C.sand, height: 0.24, plateau: 1.5,
    build(b, s) {
      b.reserve(-0.34, -0.24, 0.36)
      const lh: Face[] = []
      const floors = 2 + Math.min(2, s)
      for (let i = 0; i < floors; i++) lh.push(...prism(8, 0.19 - i * 0.022, 0.168 - i * 0.022, i * 0.24, (i + 1) * 0.24, i % 2 ? C.red : C.white))
      const y = floors * 0.24
      if (s >= 3) lh.push(...prism(8, 0.15, 0.15, y, y + 0.04, C.navy), ...prism(6, 0.085, 0.085, y + 0.04, y + 0.19, C.glow, { glow: 0.95 }), ...cone(8, 0.14, y + 0.19, y + 0.34, C.red))
      else lh.push(...cone(8, 0.17, y, y + 0.14, C.red))
      b.put(-0.34, -0.24, lh)
      if (s >= 1) b.put(0.22, 0.12, house(C.white, C.teal), 0.4)
      if (s >= 2) { b.put(0.3, -0.32, house(C.marble, C.coral, 1.05), -0.3); for (let i = 0; i < 4; i++) b.raw(0.1 + i * 0.03, 0.05, 0.86 + i * 0.13, box(0.24, 0.05, 0.12, C.wood)) }
      if (s >= 3) { b.put(-0.1, 0.36, house(C.sky, C.navy, 0.85), 0.9); b.raw(0.62, 0, 1.02, boat(C.teal), 0.9, 0.85) }
      if (s >= 4) { b.put(0.56, -0.08, house(C.white, C.teal, 0.8), 1.2); b.raw(-0.98, 0, 0.62, boat(), -0.5, 0.75) }
      b.scatter(2 + s, 0.55, 0.8, () => palm(0.9))
      b.scatter(3, 0.84, 0.95, i => rock(0.7, i + 9), 0.16)
    },
  },
  // Volcán Neuronal: cráter con lava y cristales encendidos como neuronas
  crea: {
    seed: 42, top: C.basalt2, mid: mix(C.basalt2, C.grass2, 0.35), beach: hex('#6f6468'), height: 0.26, plateau: 1.2,
    build(b, s) {
      b.reserve(0, -0.08, 0.6)
      const v: Face[] = [...prism(9, 0.6, 0.4, 0, 0.36, C.basalt2, { rot: 0.1 }), ...prism(9, 0.4, 0.2, 0.36, 0.78, C.basalt, { rot: 0.35, top: s >= 1 ? C.lava : C.basalt })]
      if (s >= 1) v.forEach((f, i) => { if (i === v.length - 1) f.glow = 0.95 })
      if (s >= 2) {
        for (const a of [0.5, 1.6, 2.75]) {
          const d = (r: number, y: number, off: number): [number, number, number] => [Math.cos(a + off) * r, y, Math.sin(a + off) * r]
          v.push({ pts: [d(0.43, 0.34, 0.16), d(0.43, 0.34, -0.16), d(0.215, 0.785, -0.2), d(0.215, 0.785, 0.2)], color: C.lava, glow: 0.9 })
        }
      }
      if (s >= 3) v.push(...move(ico(0.12, C.ember, { glow: 0.95 }), 0.05, 1.02, 0), ...move(ico(0.08, C.lava, { glow: 0.95 }), -0.12, 1.16, 0.05), ...move(ico(0.06, C.ember, { glow: 0.9 }), 0.16, 1.22, -0.04))
      b.put(0, -0.08, v)
      if (s >= 4) b.put(0.6, -0.5, [...prism(7, 0.3, 0.18, 0, 0.24, C.basalt2), ...prism(7, 0.18, 0.1, 0.24, 0.44, C.basalt, { top: C.lava, rot: 0.3 }), ...move(ico(0.06, C.ember, { glow: 0.95 }), 0, 0.56, 0)])
      const pts: [number, number, RGB][] = [[0.62, 0.42, C.ember], [-0.6, 0.4, C.sky], [0.06, 0.72, C.coral], [-0.78, -0.2, C.mint], [0.78, -0.22, C.sky]]
      pts.slice(0, 1 + s).forEach(([x, z, c], i) => b.put(x, z, [...octa(0.1, 0.42, 0, c, 0.65), ...move(octa(0.06, 0.24, 0, c, 0.65), 0.12, 0, 0.05)], i))
      b.scatter(5, 0.62, 0.9, i => rock(1, i + 20, C.basalt), 0.2)
      if (s >= 2) b.scatter(2 + s, 0.66, 0.86, () => pine(0.7))
    },
  },
  // Ciudad de los Agentes: torres con ventanas encendidas y robots
  uso: {
    seed: 57, top: mix(C.mint, C.grass, 0.35), mid: mix(C.grass2, C.mint, 0.35), beach: C.sand, height: 0.22, plateau: 1.9,
    build(b, s) {
      const tower = (w: number, h: number, c: RGB): Face[] => {
        const out = [...box(w, h, w, c, { top: C.steel2 })]
        for (let y = 0.1; y < h - 0.08; y += 0.15) {
          out.push(...move(box(w * 0.55, 0.06, 0.012, C.glow, { glow: 0.85 }), 0, y, w / 2 + 0.003))
          out.push(...move(box(0.012, 0.06, w * 0.55, C.glow, { glow: 0.85 }), w / 2 + 0.003, y, 0), ...move(box(0.012, 0.06, w * 0.55, C.glow, { glow: 0.85 }), -w / 2 - 0.003, y, 0), ...move(box(w * 0.55, 0.06, 0.012, C.glow, { glow: 0.85 }), 0, y, -w / 2 - 0.003))
        }
        return out
      }
      const robot = (c: RGB): Face[] => [
        ...box(0.2, 0.17, 0.15, c, { y: 0.08 }), ...box(0.16, 0.13, 0.13, C.white, { y: 0.27 }),
        ...move(box(0.11, 0.045, 0.012, C.navy), 0, 0.31, 0.066), ...prism(4, 0.012, 0.012, 0.4, 0.5, C.steel2), ...move(ico(0.035, C.coral, { glow: 0.8 }), 0, 0.52, 0),
        ...move(box(0.06, 0.08, 0.1, C.navy), -0.06, 0, 0), ...move(box(0.06, 0.08, 0.1, C.navy), 0.06, 0, 0),
      ]
      b.reserve(0, -0.1, 0.4)
      b.put(0.34, 0.4, robot(C.coral), 0.3)
      if (s >= 1) b.put(-0.26, -0.22, tower(0.3, 0.5, C.steel), 0.2)
      if (s >= 2) { b.put(0.2, -0.22, tower(0.34, 0.82, C.mint), -0.1); b.put(-0.34, 0.36, robot(C.teal), -0.4) }
      if (s >= 3) { b.put(-0.02, 0.16, tower(0.24, 0.42, C.sky), 0.4); b.put(0.62, -0.02, tower(0.24, 0.36, C.steel), 0) }
      if (s >= 4) { b.put(0.2, -0.22, [...prism(5, 0.03, 0.01, 0.82, 1.2, C.steel2), ...move(ico(0.06, C.red, { glow: 0.9 }), 0, 1.22, 0)]); b.put(-0.62, -0.02, robot(C.sun), 0.1) }
      b.scatter(3 + s, 0.55, 0.82, i => tree(0.8, i % 2 ? C.leaf : C.mint))
      b.scatter(2, 0.84, 0.94, i => rock(0.7, i + 30), 0.16)
    },
  },
  // Templo de los Vectores: dunas, pirámide y sólidos geométricos
  mates: {
    seed: 73, top: C.dune, mid: C.dune2, beach: C.sand, height: 0.2, plateau: 1.6,
    build(b, s) {
      b.reserve(0, -0.12, 0.55)
      const pyr: Face[] = []
      const steps = 2 + s
      for (let i = 0; i < steps; i++) pyr.push(...prism(4, 0.6 - i * 0.095, 0.56 - i * 0.095, i * 0.13, (i + 1) * 0.13, i % 2 ? C.marble : C.dune, { rot: Math.PI / 4, top: C.marble }))
      if (s >= 4) pyr.push(...move(octa(0.13, 0.34, 0, C.teal, 0.7), 0, steps * 0.13 + 0.06, 0))
      b.put(0, -0.12, pyr, 0.25)
      if (s >= 1) b.put(0.66, 0.3, [...prism(4, 0.1, 0.06, 0, 0.5, C.marble, { rot: 0.78 }), ...cone(4, 0.07, 0.5, 0.6, C.sun, 0.78, 0.3)], 0.2)
      if (s >= 2) { b.put(-0.64, 0.34, [...prism(6, 0.07, 0.06, 0, 0.36, C.marble), ...move(ico(0.12, C.teal), 0, 0.48, 0)]); b.put(0.1, 0.62, [...prism(6, 0.07, 0.06, 0, 0.26, C.marble), ...move(box(0.17, 0.17, 0.17, C.coral), 0, 0.28, 0, 0.5)]) }
      if (s >= 3) b.put(-0.7, -0.26, [...prism(4, 0.1, 0.06, 0, 0.5, C.marble, { rot: 0.78 }), ...cone(4, 0.07, 0.5, 0.6, C.sun, 0.78, 0.3)])
      b.scatter(3 + s, 0.6, 0.86, () => palm(0.8))
      b.scatter(4, 0.75, 0.93, i => rock(0.8, i + 40, C.dune2), 0.18)
    },
  },
  // Astillero Nube: contenedores, grúa y nubes
  sis: {
    seed: 88, top: hex('#93a9a6'), mid: mix(C.grass2, C.steel2, 0.45), beach: mix(C.sand, C.steel, 0.35), height: 0.2, plateau: 1.95,
    build(b, s) {
      const cont = (c: RGB) => box(0.36, 0.17, 0.19, c, { top: mix(c, C.white, 0.22) })
      b.reserve(0, 0, 0.5)
      b.put(-0.36, 0.3, cont(C.teal), 0.15)
      if (s >= 1) { b.put(-0.36, 0.3, cont(C.sun), 0.22, 1, 0.17); b.put(0.02, 0.46, cont(C.coral), -0.1) }
      if (s >= 2) {
        const crane: Face[] = [
          ...move(box(0.07, 0.95, 0.07, C.sun), -0.12, 0, 0), ...move(box(0.07, 0.95, 0.07, C.sun), 0.12, 0, 0),
          ...move(box(0.07, 0.05, 0.07, C.sun), 0, 0.45, 0, 0, 3), ...move(box(1.0, 0.08, 0.1, C.sun), 0.2, 0.95, 0), ...move(box(0.16, 0.16, 0.16, C.navy), -0.18, 1.02, 0),
          ...move(box(0.015, 0.36, 0.015, C.navy), 0.56, 0.6, 0), ...move(box(0.2, 0.11, 0.12, C.coral), 0.56, 0.5, 0),
        ]
        b.put(0.16, -0.22, crane, -0.35)
      }
      if (s >= 3) { b.put(-0.42, -0.18, [...box(0.46, 0.32, 0.36, C.steel), ...roof(0.52, 0.14, 0.42, 0.32, C.navy, C.steel)], 0.3); b.raw(-0.7, 1.05, -0.3, cloud(1), 0.3) }
      if (s >= 4) { b.put(0.02, 0.46, cont(C.sky), 0.1, 1, 0.17); b.raw(0.75, 1.2, 0.1, cloud(0.85), 0.8); b.raw(0.95, 0, 0.75, boat(C.navy, C.sun), 0.4, 1) }
      b.scatter(1 + s, 0.64, 0.84, () => pine(0.75))
      b.scatter(3, 0.82, 0.94, i => rock(0.8, i + 50), 0.16)
    },
  },
  // Fortaleza Cifrada: castillo que se va amurallando
  ciber: {
    seed: 96, top: mix(C.snow, C.grass2, 0.25), mid: mix(C.grass2, C.stone, 0.35), beach: mix(C.sand, C.stone, 0.4), height: 0.32, plateau: 1.5,
    build(b, s) {
      const turret = (h: number, r = 0.13, top: RGB = C.navy): Face[] => [...prism(7, r, r * 0.94, 0, h, C.stone), ...prism(7, r * 1.18, r * 1.18, h, h + 0.07, C.stone2), ...cone(7, r * 1.15, h + 0.07, h + 0.34, top)]
      b.reserve(0, 0, 0.62)
      b.put(0, -0.06, [...box(0.42, 0.34 + s * 0.06, 0.38, C.stone, { top: C.stone2 }), ...move(box(0.12, 0.18, 0.012, C.trunk), 0, 0, 0.194)], 0.1)
      const corners: [number, number][] = [[0.46, 0.4], [-0.46, 0.4], [-0.46, -0.44], [0.46, -0.44]]
      corners.slice(0, s === 0 ? 1 : s + 0).forEach(([x, z], i) => b.put(x, z, turret(0.34 + (s >= 3 ? 0.1 : 0), 0.13, i % 2 ? C.red : C.navy)))
      if (s >= 2) { b.put(0, 0.42, [...move(box(0.3, 0.2, 0.09, C.stone2), -0.26, 0, 0), ...move(box(0.3, 0.2, 0.09, C.stone2), 0.26, 0, 0)]) }
      if (s >= 3) { b.put(-0.48, -0.02, box(0.09, 0.2, 0.66, C.stone2)); b.put(0.48, -0.02, box(0.09, 0.2, 0.66, C.stone2)) }
      if (s >= 3) b.put(0, -0.06, turret(0.82, 0.15, C.red))
      if (s >= 4) { b.put(0, -0.06, flag(0.34, C.sun), 0, 1, 1.18); b.put(0, 0.42, [...box(0.24, 0.32, 0.12, C.stone), ...move(box(0.12, 0.18, 0.13, C.trunk), 0, 0, 0)]) }
      b.scatter(4 + s * 2, 0.6, 0.86, i => pine(0.85, i % 3 ? C.pine : mix(C.pine, C.snow, 0.35)))
      b.scatter(3, 0.82, 0.94, i => rock(0.9, i + 60), 0.16)
    },
  },
}

const cache = new Map<string, Scene>()

export function islandScene(topic: TopicId, stage: IslandStage): Scene {
  const key = `${topic}${stage}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = recipes[topic]
  // en fase 0 la isla aún está apagada, pero se reconoce
  const dull = (c: RGB) => (stage === 0 ? mix(c, hex('#a7aeac'), 0.5) : stage === 1 ? mix(c, hex('#a7aeac'), 0.18) : c)
  const t = terrain({ seed: r.seed, radius: 1.12, height: r.height, plateau: r.plateau, top: dull(r.top), mid: dull(r.mid), beach: dull(r.beach), shallow: C.shallow })
  const b = new Builder(t, r.seed * 7)
  r.build(b, stage)
  const scene: Scene = { ground: t.faces, solids: b.solids, radius: 1.5, height: 1.15 }
  cache.set(key, scene)
  return scene
}

/** Pieza suelta que representa a cada tema en listas y etiquetas. */
const emblems: Record<TopicId, () => Face[]> = {
  prog: () => [...move(box(0.5, 0.5, 0.5, C.coral, { top: mix(C.coral, C.white, 0.28) }), -0.16, 0, 0), ...move(box(0.36, 0.36, 0.36, C.sun, { top: mix(C.sun, C.white, 0.28) }), -0.1, 0.5, 0, 0.3), ...move(box(0.3, 0.3, 0.3, C.teal, { top: mix(C.teal, C.white, 0.28) }), 0.32, 0, 0.2)],
  web: () => [...prism(8, 0.3, 0.27, 0, 0.32, C.white), ...prism(8, 0.27, 0.24, 0.32, 0.62, C.red), ...prism(8, 0.24, 0.2, 0.62, 0.9, C.white), ...prism(6, 0.14, 0.14, 0.9, 1.06, C.glow, { glow: 0.9 }), ...cone(8, 0.24, 1.06, 1.3, C.red)],
  crea: () => [...prism(9, 0.6, 0.4, 0, 0.36, C.basalt2, { rot: 0.1 }), ...prism(9, 0.4, 0.22, 0.36, 0.72, C.basalt, { rot: 0.35, top: C.lava }), ...move(ico(0.16, C.ember, { glow: 0.9 }), 0, 0.94, 0)],
  uso: () => [...box(0.6, 0.42, 0.42, C.teal), ...box(0.5, 0.38, 0.4, C.white, { y: 0.5 }), ...move(box(0.36, 0.14, 0.02, C.navy), 0, 0.62, 0.21), ...prism(4, 0.03, 0.03, 0.88, 1.08, C.steel2), ...move(ico(0.09, C.coral, { glow: 0.8 }), 0, 1.12, 0)],
  mates: () => [0, 1, 2, 3].flatMap(i => prism(4, 0.7 - i * 0.16, 0.64 - i * 0.16, i * 0.22, (i + 1) * 0.22, i % 2 ? C.marble : C.dune, { rot: Math.PI / 4, top: C.marble })),
  sis: () => [...move(box(0.8, 0.36, 0.42, C.teal, { top: mix(C.teal, C.white, 0.25) }), 0, 0, 0), ...move(box(0.8, 0.36, 0.42, C.sun, { top: mix(C.sun, C.white, 0.25) }), 0.04, 0.36, 0, 0.12), ...move(box(0.5, 0.32, 0.4, C.coral, { top: mix(C.coral, C.white, 0.25) }), -0.06, 0.72, 0, -0.1)],
  ciber: () => [...prism(7, 0.34, 0.31, 0, 0.62, C.stone), ...prism(7, 0.4, 0.4, 0.62, 0.78, C.stone2), ...cone(7, 0.38, 0.78, 1.28, C.red), ...move(box(0.16, 0.28, 0.02, C.trunk), 0, 0, 0.33)],
}

export const emblemScene = (topic: TopicId): Scene => ({ ground: [], solids: [solid(0, 0, 0, emblems[topic]())], radius: 0.68, height: 1.1 })
