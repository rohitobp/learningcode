// Poli: la mascota, un loro low-poly original.
import { box, cone, hex, ico, mix, move, octa, prism, solid, type Face, type Scene } from './engine'

export type Pose = 'idle' | 'happy' | 'sad' | 'think'

const RED = hex('#e4574c')
const YEL = hex('#ffbe4d')
const BLUE = hex('#2c7fd0')
const TEAL = hex('#2c9c99')
const WHITE = hex('#f6f3ea')
const DARK = hex('#1d2b33')
const BEAK = hex('#3a3f47')

function wing(side: 1 | -1, lift: number): Face[] {
  const w: Face[] = [
    { pts: [[0, 0.62, 0.1], [0, 0.62, -0.16], [0.06, 0.2, -0.2]], color: BLUE },
    { pts: [[0, 0.62, 0.1], [0.06, 0.2, -0.2], [0.04, 0.26, 0.12]], color: mix(BLUE, TEAL, 0.5) },
    { pts: [[0.04, 0.26, 0.12], [0.06, 0.2, -0.2], [0.03, 0.06, -0.06]], color: YEL },
  ]
  // rotación alrededor del hombro para levantar el ala
  const c = Math.cos(lift)
  const s = Math.sin(lift)
  const rot = w.map(f => ({ ...f, pts: f.pts.map(([x, y, z]) => { const yy = y - 0.6; return [x * c - yy * s * side * -1, yy * c + x * s * side * -1 + 0.6, z] as [number, number, number] }) }))
  return move(rot.map(f => ({ ...f, pts: f.pts.map(([x, y, z]) => [x * side, y, z] as [number, number, number]) })), 0.2 * side, 0, 0)
}

export function mascotScene(pose: Pose = 'idle'): Scene {
  const tilt = pose === 'sad' ? -0.18 : pose === 'think' ? 0.12 : 0
  const lift = pose === 'happy' ? 2.2 : pose === 'sad' ? -0.15 : 0.2
  const head: Face[] = [
    ...ico(0.22, RED, { y: 0, sy: 1 }),
    ...move(octa(0.05, 0.1, 0, WHITE, 0.4), 0.11, 0.0, 0.15),
    ...move(octa(0.05, 0.1, 0, WHITE, 0.4), -0.11, 0.0, 0.15),
    ...move(ico(0.028, DARK, { glow: 0.2 }), 0.11, 0.05, 0.19),
    ...move(ico(0.028, DARK, { glow: 0.2 }), -0.11, 0.05, 0.19),
    // pico curvo
    { pts: [[-0.07, 0.0, 0.17], [0.07, 0.0, 0.17], [0, -0.16, 0.25]], color: BEAK },
    { pts: [[0.07, 0.0, 0.17], [0, 0.04, 0.2], [0, -0.16, 0.25]], color: mix(BEAK, WHITE, 0.25) },
    { pts: [[0, 0.04, 0.2], [-0.07, 0.0, 0.17], [0, -0.16, 0.25]], color: mix(BEAK, WHITE, 0.15) },
    // cresta
    ...move(cone(4, 0.05, 0, 0.16, YEL), 0, 0.18, -0.02),
    ...move(cone(4, 0.04, 0, 0.12, BLUE), 0.05, 0.16, -0.06),
  ]
  const tiltHead = head.map(f => ({ ...f, pts: f.pts.map(([x, y, z]) => [x, y * Math.cos(tilt) - z * Math.sin(tilt), y * Math.sin(tilt) + z * Math.cos(tilt)] as [number, number, number]) }))
  const faces: Face[] = [
    ...prism(7, 0.17, 0.2, 0.08, 0.5, RED, { rot: 0.2 }),
    ...prism(7, 0.2, 0.14, 0.5, 0.66, RED, { rot: 0.2 }),
    ...move(prism(5, 0.1, 0.12, 0.12, 0.46, YEL, { rot: 0.3 }), 0, 0, 0.09),
    ...wing(1, lift),
    ...wing(-1, lift),
    ...move(tiltHead, 0, 0.84, 0.02),
    // cola
    { pts: [[-0.06, 0.12, -0.12], [0.06, 0.12, -0.12], [0, -0.28, -0.3]], color: BLUE },
    { pts: [[0.06, 0.12, -0.12], [-0.06, 0.12, -0.12], [0, -0.22, -0.36]], color: YEL },
    // patas y rama
    ...move(box(0.04, 0.1, 0.04, BEAK), 0.07, 0, 0.02),
    ...move(box(0.04, 0.1, 0.04, BEAK), -0.07, 0, 0.02),
    ...move(box(0.62, 0.06, 0.08, hex('#8a5a3b'), { top: hex('#a9713f') }), 0, -0.05, 0.03),
  ]
  return { ground: [], solids: [solid(0, 0, 0, faces)], radius: 0.42, height: 1.15 }
}
