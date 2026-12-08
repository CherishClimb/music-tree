import { useSyncExternalStore } from 'react'
import { seasonOf, type Season } from '../../domain/season'
import { localCalendarDate } from '../../domain/localCalendarDate'

const currentSeason = () => seasonOf(localCalendarDate())

// An app left open re-reads the date at local midnight, and on return to the app
// (timers sleep with the device, and the time zone may have changed meanwhile).
const subscribe = (onChange: () => void) => {
  let timer: ReturnType<typeof setTimeout>
  const schedule = () => {
    const now = new Date()
    timer = setTimeout(check, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime())
  }
  const check = () => {
    clearTimeout(timer)
    onChange()
    schedule()
  }
  const onVisible = () => { if (document.visibilityState === 'visible') check() }
  window.addEventListener('focus', check)
  document.addEventListener('visibilitychange', onVisible)
  schedule()
  return () => {
    clearTimeout(timer)
    window.removeEventListener('focus', check)
    document.removeEventListener('visibilitychange', onVisible)
  }
}
const subscribeToNothing = () => () => {}

/** Today's season on this device, kept current; a fixed season starts no timer or listener. */
export function useSeason(fixed?: Season): Season {
  const read = () => fixed ?? currentSeason()
  return useSyncExternalStore(fixed ? subscribeToNothing : subscribe, read, read)
}
