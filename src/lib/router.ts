import { useSyncExternalStore } from 'react'

const read = () => decodeURI(location.hash.replace(/^#/, '')) || '/'
const sub = (l: () => void) => {
  addEventListener('hashchange', l)
  return () => removeEventListener('hashchange', l)
}

export const usePath = () => useSyncExternalStore(sub, read)
export const go = (path: string) => {
  location.hash = path
}
export const replace = (path: string) => location.replace(`#${path}`)
