/** Minúsculas, sin acentos, sin signos: para comparar lo que se escribe. */
export function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const ARTICLES = /^(el|la|los|las|un|una|unos|unas|the|a|an) /

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]
    prev[0] = i
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1))
      diag = tmp
    }
  }
  return prev[b.length]
}

export type Match = 'exact' | 'typo' | 'no'

/**
 * Compara lo escrito con las respuestas válidas, tolerando pequeñas erratas.
 * `rivals` son otros términos: si lo escrito se parece más a uno de ellos, no vale
 * («aprendizaje no supervisado» no es una errata de «aprendizaje supervisado»).
 */
export function matchAnswer(input: string, accepted: string[], rivals: string[] = []): Match {
  const strip = (s: string) => norm(s).replace(ARTICLES, '').replace(/ /g, '')
  const typed = strip(input)
  if (!typed) return 'no'
  let best = Infinity
  for (const raw of accepted) {
    const ok = strip(raw)
    if (!ok) continue
    if (typed === ok) return 'exact'
    const tolerance = ok.length >= 10 ? 2 : ok.length >= 5 ? 1 : 0
    if (Math.abs(ok.length - typed.length) > tolerance) continue
    const d = levenshtein(typed, ok)
    if (d <= tolerance) best = Math.min(best, d)
  }
  if (best === Infinity) return 'no'
  return rivals.some(r => levenshtein(typed, strip(r)) <= best) ? 'no' : 'typo'
}

/** Todas las formas válidas de escribir un término. */
export function acceptedAnswers(t: { t: string; en?: string; alias?: string[] }): string[] {
  const out = [t.t, ...(t.alias ?? [])]
  if (t.en) {
    const clean = t.en.replace(/\([^)]*\)/g, '')
    out.push(t.en, ...clean.split('/'))
  }
  return out
}

/** Oculta el término dentro de un texto para no regalar la respuesta. */
export function maskTerm(text: string, t: { t: string; en?: string; alias?: string[] }): string {
  let out = text
  const words = [t.t, t.en ?? '', ...(t.alias ?? [])].filter(w => w.length > 2)
  for (const w of words.sort((a, b) => b.length - a.length)) {
    const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    out = out.replace(new RegExp(String.raw`(?<![\p{L}\p{N}])${esc}(?:s|es)?(?![\p{L}\p{N}])`, 'giu'), '_____')
  }
  return out
}
