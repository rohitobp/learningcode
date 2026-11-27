import { getState } from './store'

let ctx: AudioContext | null = null

function tone(freq: number, at: number, dur: number, type: OscillatorType = 'triangle', vol = 0.12) {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  const t = ctx.currentTime + at
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}

const tunes = {
  ok: () => { tone(660, 0, 0.12); tone(990, 0.08, 0.18) },
  ko: () => { tone(220, 0, 0.2, 'sawtooth', 0.05); tone(165, 0.1, 0.24, 'sawtooth', 0.05) },
  tick: () => tone(1200, 0, 0.04, 'square', 0.03),
  flip: () => tone(480, 0, 0.06, 'triangle', 0.06),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.26)),
}

export function play(name: keyof typeof tunes) {
  if ((name === 'ok' || name === 'ko') && document.documentElement.dataset.motion !== 'reducido') navigator.vibrate?.(name === 'ok' ? 18 : [35, 45, 35])
  if (!getState().settings.sound) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    tunes[name]()
  } catch {
    /* sin audio */
  }
}

/** Lee el término en inglés, que es como lo oirás en vídeos y documentación. */
export function speak(text: string) {
  if (!('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text.replace(/\([^)]*\)/g, ''))
  u.lang = 'en-US'
  u.rate = 0.9
  speechSynthesis.speak(u)
}
export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window
