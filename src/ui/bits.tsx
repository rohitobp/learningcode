import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { getRef, type Term, type TopicId } from '../content'
import { canSpeak, speak } from '../lib/audio'
import { stage } from '../lib/srs'
import { actions, useApp } from '../lib/store'
import { Emblem } from '../lowpoly/LowPoly'
import { Icon, type IconName } from './Icon'

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'sun' | 'plain' | 'ghost' | 'bad'; icon?: IconName; wide?: boolean }
export function Btn({ kind = 'plain', icon, wide, children, className, ...rest }: BtnProps) {
  return (
    <button type="button" {...rest} className={`btn btn-${kind} ${wide ? 'wide' : ''} ${className ?? ''}`}>
      {icon && <Icon name={icon} />}
      {children && <span>{children}</span>}
    </button>
  )
}

export function LinkBtn({ to, kind = 'plain', icon, wide, children, className }: { to: string; kind?: 'sun' | 'plain' | 'ghost'; icon?: IconName; wide?: boolean; children: ReactNode; className?: string }) {
  return (
    <a href={`#${to}`} className={`btn btn-${kind} ${wide ? 'wide' : ''} ${className ?? ''}`}>
      {icon && <Icon name={icon} />}
      <span>{children}</span>
    </a>
  )
}

export function Panel({ children, className, as: As = 'section', label }: { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'aside'; label?: string }) {
  return (
    <As className={`panel ${className ?? ''}`} aria-label={label}>
      {children}
    </As>
  )
}

export function Meter({ value, label, className }: { value: number; label: string; className?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100)
  return (
    <div className={`meter ${className ?? ''}`} role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Stars({ n, max = 3 }: { n: number; max?: number }) {
  return (
    <span className="stars" role="img" aria-label={`${n} de ${max} estrellas`}>
      {Array.from({ length: max }, (_, i) => (
        <Icon key={i} name="star" className={i < n ? 'on' : ''} />
      ))}
    </span>
  )
}

export function TopicTag({ topic, name }: { topic: TopicId; name: string }) {
  return (
    <span className="tag">
      <Emblem topic={topic} size={22} />
      {name}
    </span>
  )
}

const LEVEL = { 1: 'Básico', 2: 'Medio', 3: 'Avanzado' } as const
export const levelName = (l: 1 | 2 | 3) => LEVEL[l]
export function LevelTag({ lvl }: { lvl: 1 | 2 | 3 }) {
  return <span className={`lvl lvl-${lvl}`}>{LEVEL[lvl]}</span>
}

const STAGES = ['Nuevo', 'Aprendiendo', 'Asentado', 'Dominado'] as const
export function StageTag({ id }: { id: string }) {
  const s = useApp()
  const st = stage(s.terms[id])
  return (
    <span className={`stage stage-${st}`}>
      <i aria-hidden="true" />
      {STAGES[st]}
    </span>
  )
}

export function FavBtn({ id }: { id: string }) {
  const s = useApp()
  const on = !!s.terms[id]?.fav
  return (
    <button type="button" className={`iconbtn fav ${on ? 'on' : ''}`} aria-pressed={on} aria-label={on ? 'Quitar de favoritos' : 'Añadir a favoritos'} title={on ? 'Quitar de favoritos' : 'Añadir a favoritos'} onClick={() => actions.toggleFav(id)}>
      <Icon name="star" />
    </button>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children}
    </div>
  )
}

export function Back({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a className="back" href={`#${to}`}>
      <Icon name="left" />
      <span>{children}</span>
    </a>
  )
}

/** Selector de varias opciones con pinta de fichas. */
export function Chips<T extends string | number>({ label, options, value, onChange, multi }: {
  label: string
  options: { id: T; label: ReactNode }[]
  value: T[]
  onChange: (v: T[]) => void
  multi?: boolean
}) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(o => {
        const on = value.includes(o.id)
        return (
          <button
            key={o.id} type="button" className={`chip ${on ? 'on' : ''}`} aria-pressed={on}
            onClick={() => onChange(multi ? (on ? value.filter(v => v !== o.id) : [...value, o.id]) : [o.id])}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  return (
    <dialog ref={ref} className="modal" onClose={onClose} aria-label={title}>
      <h2>{title}</h2>
      {children}
    </dialog>
  )
}

/** Ficha completa de un término. */
export function TermCard({ term, head = 'h2', showTopic }: { term: Term; head?: 'h1' | 'h2'; showTopic?: boolean }) {
  const ref = getRef(term.id)!
  const H = head
  return (
    <article className="term">
      <header>
        <div className="term-title">
          <H>{term.t}</H>
          {term.en && <span className="en" lang="en">{term.en}</span>}
        </div>
        <div className="term-tools">
          {canSpeak && (
            <button type="button" className="iconbtn" onClick={() => speak(term.en ?? term.t)} aria-label="Escuchar en inglés" title="Escuchar en inglés">
              <Icon name="sound" />
            </button>
          )}
          <FavBtn id={term.id} />
        </div>
      </header>
      <div className="term-meta">
        {showTopic && <TopicTag topic={ref.topic.id} name={ref.topic.name} />}
        <LevelTag lvl={term.lvl} />
        <StageTag id={term.id} />
      </div>

      <div className="tonto">
        <h3>Para tontos</h3>
        <p>{term.tonto}</p>
      </div>
      <div className="serio">
        <h3>En serio</h3>
        <p>{term.def}</p>
      </div>
      <div className="ejemplo">
        <h3>Ejemplo</h3>
        <p>{term.ej}</p>
        {term.code && <pre tabIndex={0}><code>{term.code}</code></pre>}
      </div>
      {term.ojo && (
        <div className="ojo">
          <Icon name="warn" />
          <p><strong>Ojo:</strong> {term.ojo}</p>
        </div>
      )}
    </article>
  )
}
