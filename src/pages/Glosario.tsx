import { useMemo, useState } from 'react'
import { allRefs, topics, type TopicId } from '../content'
import { stage } from '../lib/srs'
import { useApp } from '../lib/store'
import { norm } from '../lib/text'
import { Empty, LevelTag, LinkBtn, Panel, StageTag, TopicTag } from '../ui/bits'
import { Icon } from '../ui/Icon'
import { Page } from '../ui/Shell'

type Status = 'todos' | 'nuevos' | 'aprendiendo' | 'dominados' | 'favoritos' | 'notas'
const STATUS: [Status, string][] = [['todos', 'Todos'], ['nuevos', 'Nuevos'], ['aprendiendo', 'Aprendiendo'], ['dominados', 'Dominados'], ['favoritos', 'Favoritos'], ['notas', 'Con nota']]

export function Glosario({ tema }: { tema?: string }) {
  const s = useApp()
  const [q, setQ] = useState('')
  const [topic, setTopic] = useState<TopicId | ''>(topics.some(t => t.id === tema) ? (tema as TopicId) : '')
  const [status, setStatus] = useState<Status>('todos')

  const list = useMemo(() => {
    const words = norm(q).split(' ').filter(Boolean)
    return allRefs
      .filter(({ term, topic: tp }) => {
        if (topic && tp.id !== topic) return false
        const p = s.terms[term.id]
        const st = stage(p)
        if (status === 'nuevos' && st !== 0) return false
        if (status === 'aprendiendo' && (st === 0 || st === 3)) return false
        if (status === 'dominados' && st !== 3) return false
        if (status === 'favoritos' && !p?.fav) return false
        if (status === 'notas' && !p?.note) return false
        if (!words.length) return true
        const hay = ` ${norm([term.t, term.en ?? '', ...(term.alias ?? []), term.c].join(' '))}`
        return words.every(w => hay.includes(` ${w}`))
      })
      .sort((a, b) => {
        if (words.length) {
          // primero los que llevan lo buscado en el nombre
          const sa = norm(a.term.t).includes(words[0]) ? 0 : 1
          const sb = norm(b.term.t).includes(words[0]) ? 0 : 1
          if (sa !== sb) return sa - sb
        }
        return a.term.t.localeCompare(b.term.t, 'es')
      })
  }, [q, topic, status, s.terms])

  return (
    <Page title="Glosario" intro={`${allRefs.length} términos. Busca en español o en inglés.`} wide actions={<LinkBtn icon="swords" to="/confusiones">Parejas que se confunden</LinkBtn>}>
      <Panel as="div" className="filters">
        <div className="searchbox">
          <Icon name="search" />
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar un término" aria-label="Buscar un término" />
        </div>
        <label>
          <span>Tema</span>
          <select value={topic} onChange={e => setTopic(e.target.value as TopicId | '')}>
            <option value="">Todos</option>
            {topics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>
          <span>Estado</span>
          <select value={status} onChange={e => setStatus(e.target.value as Status)}>
            {STATUS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </Panel>
      <p className="count" role="status">{list.length} {list.length === 1 ? 'resultado' : 'resultados'}</p>
      {list.length ? (
        <ul className="gloss">
          {list.map(({ term, topic: tp }) => (
            <li key={term.id}>
              <a className="panel" href={`#/termino/${term.id}`}>
                <span className="gloss-top">
                  <b>{term.t}</b>
                  {s.terms[term.id]?.fav && <Icon name="star" className="favmark" />}
                  <LevelTag lvl={term.lvl} />
                </span>
                <span className="gloss-c">{term.c}</span>
                <span className="gloss-foot"><TopicTag topic={tp.id} name={tp.name} /><StageTag id={term.id} /></span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Panel as="div"><Empty title="Ningún término coincide"><p>Prueba con otra palabra o quita algún filtro.</p></Empty></Panel>
      )}
    </Page>
  )
}
