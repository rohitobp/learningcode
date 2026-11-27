import { useSyncExternalStore } from 'react'

interface InstallEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

let ev: InstallEvent | null = null
const subs = new Set<() => void>()
const emit = () => subs.forEach(s => s())

addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  ev = e as InstallEvent
  emit()
})
addEventListener('appinstalled', () => {
  ev = null
  emit()
})

export const useInstall = () =>
  useSyncExternalStore(
    l => {
      subs.add(l)
      return () => subs.delete(l)
    },
    () => ev,
  )

export async function install() {
  if (!ev) return
  await ev.prompt()
  await ev.userChoice
  ev = null
  emit()
}

export const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
