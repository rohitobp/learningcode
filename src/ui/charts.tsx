import { useEffect, useRef, useState } from 'react'
import { addDays, dayKey, fmtDate, fmtTime, parseDay } from '../lib/dates'
import type { HistoryEntry } from '../lib/store-types'

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

/** Nota de los últimos tests, del más antiguo al más reciente. */
export function ScoreLine({ list }: { list: HistoryEntry[] }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const H = 190
  const L = 52
  const R = 64
  const T = 14
  const B = 26
  const data = list.map(h => ({ h, pct: Math.round((h.ok / h.total) * 100) }))
  const x = (i: number) => (data.length === 1 ? (L + w - R) / 2 : L + (i / (data.length - 1)) * (w - L - R))
  const y = (p: number) => T + (1 - p / 100) * (H - T - B)
  const last = data.length - 1
  const move = (clientX: number, box: DOMRect) => {
    const px = clientX - box.left
    let best = 0
    for (let i = 1; i < data.length; i++) if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i
    setHover(best)
  }
  const cur = hover !== null ? data[hover] : null
  return (
    <div ref={ref} className="chart">
      {w > 0 && (
        <svg
          width={w} height={H} role="img" tabIndex={0}
          aria-label={`Nota de tus últimos ${data.length} tests. La última, ${data[last].pct} por ciento. Usa las flechas para recorrerlos.`}
          onPointerMove={e => move(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerDown={e => move(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)} onFocus={() => setHover(h => h ?? last)}
          onKeyDown={e => {
            if (e.key === 'ArrowRight') setHover(h => Math.min(last, (h ?? -1) + 1))
            if (e.key === 'ArrowLeft') setHover(h => Math.max(0, (h ?? last + 1) - 1))
          }}
        >
          {[0, 50, 100].map(p => (
            <g key={p}>
              <line className="grid" x1={L} x2={w - R} y1={y(p)} y2={y(p)} />
              <text className="tick" x={L - 8} y={y(p) + 4} textAnchor="end">{p} %</text>
            </g>
          ))}
          <polygon className="area" points={`${x(0)},${y(0)} ${data.map((d, i) => `${x(i)},${y(d.pct)}`).join(' ')} ${x(last)},${y(0)}`} />
          <polyline className="line" points={data.map((d, i) => `${x(i)},${y(d.pct)}`).join(' ')} />
          {hover !== null && <line className="cross" x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} />}
          <circle className="dot" cx={x(last)} cy={y(data[last].pct)} r={5} />
          {hover !== null && <circle className="dot" cx={x(hover)} cy={y(data[hover].pct)} r={5} />}
          <text className="endlabel" x={x(last) + 10} y={y(data[last].pct) + 5}>{data[last].pct} %</text>
          <text className="tick" x={L} y={H - 6}>{fmtDate(data[0].h.at)}</text>
          {data.length > 1 && <text className="tick" x={w - R} y={H - 6} textAnchor="end">{fmtDate(data[last].h.at)}</text>}
        </svg>
      )}
      {cur && hover !== null && (
        <div className="tip" role="status" style={{ left: Math.max(70, Math.min(w - 80, x(hover))), top: y(cur.pct) > 90 ? 0 : 92 }}>
          <b>{cur.pct} %</b>
          <span>{cur.h.label}</span>
          <span>{cur.h.ok} de {cur.h.total} · {fmtDate(cur.h.at)}</span>
        </div>
      )}
    </div>
  )
}

export interface BarRow {
  id: string
  label: string
  value: number
  text: string
  detail: string
}

/** Barras horizontales en un solo color, con el valor al final. */
export function Bars({ rows, label }: { rows: BarRow[]; label: string }) {
  const [hover, setHover] = useState<string | null>(null)
  return (
    <ul className="hbars" aria-label={label}>
      {rows.map(r => (
        <li key={r.id} tabIndex={0} aria-label={`${r.label}: ${r.text}. ${r.detail}`} onPointerEnter={() => setHover(r.id)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(r.id)} onBlur={() => setHover(null)}>
          <span className="hb-label">{r.label}</span>
          <span className="hb-track"><i style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, r.value * 100)}%` }} /></span>
          <b>{r.text}</b>
          {hover === r.id && <span className="tip">{r.detail}</span>}
        </li>
      ))}
    </ul>
  )
}

const WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/** Calendario de actividad: cuanto más oscuro, más XP ese día. */
export function Heat({ xp, weeks = 18 }: { xp: (day: string) => number; weeks?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [tip, setTip] = useState<{ day: string; x: number; y: number } | null>(null)
  const cols = Math.max(6, Math.min(weeks, Math.floor((w - 24) / 19)))
  const today = dayKey()
  const dow = (parseDay(today).getDay() + 6) % 7
  const start = addDays(today, -dow - (cols - 1) * 7)
  const lvl = (n: number) => (n === 0 ? 0 : n < 25 ? 1 : n < 60 ? 2 : n < 120 ? 3 : 4)
  const cells = Array.from({ length: cols * 7 }, (_, i) => addDays(start, i)).filter(d => d <= today)
  return (
    <div ref={ref} className="heat-wrap">
      {w > 0 && (
        <>
          <div className="heat" role="img" aria-label={`Actividad de las últimas ${cols} semanas: ${cells.filter(d => xp(d) > 0).length} días con estudio`}>
            {WEEK.map((d, i) => <span key={d} className="heat-day" style={{ gridRow: i + 1 }}>{i % 2 ? '' : d}</span>)}
            {cells.map((d, i) => (
              <i
                key={d} className={`h${lvl(xp(d))} ${d === today ? 'today' : ''}`} style={{ gridRow: (i % 7) + 1, gridColumn: Math.floor(i / 7) + 2 }}
                onPointerEnter={e => setTip({ day: d, x: e.currentTarget.offsetLeft, y: e.currentTarget.offsetTop })}
                onPointerLeave={() => setTip(null)}
              />
            ))}
          </div>
          <p className="heat-key"><span>Menos</span>{[0, 1, 2, 3, 4].map(n => <i key={n} className={`h${n}`} />)}<span>Más XP</span></p>
          {tip && (
            <div className="tip" style={{ left: Math.max(64, Math.min(w - 64, tip.x + 8)), top: tip.y < 60 ? tip.y + 26 : tip.y - 54 }}>
              <b>{xp(tip.day)} XP</b>
              <span>{fmtDate(parseDay(tip.day).getTime())}</span>
            </div>
          )}
        </>
      )}
    </div>
  )
}

export const stamp = (ts: number) => `${fmtDate(ts)}, ${fmtTime(ts)}`
