import { onValue, ref } from 'firebase/database'
import { db } from './firebase'

// Leave a small cushion for the server-side maximum expiry checks.
// Never extend the allowed lifetime because a client's local clock is fast.
export const DEADLINE_SAFETY_MS = 2000

export function getServerNow(): Promise<number> {
  return new Promise((resolve, reject) => {
    let offset: number | null = null
    let connected = false
    let done = false
    let stopOffset = () => {}
    let stopConnection = () => {}
    const finish = (error?: Error) => {
      if (done) return
      done = true
      clearTimeout(timeout)
      queueMicrotask(() => { stopOffset(); stopConnection() })
      if (error) reject(error)
      else resolve(Date.now() + offset!)
    }
    const maybeResolve = () => {
      if (connected && offset !== null) finish()
    }
    const timeout = setTimeout(() => finish(new Error('Unable to sync with the server. Check your connection and try again.')), 10000)
    // Firebase updates the offset on the handshake before publishing connected.
    stopOffset = onValue(ref(db, '.info/serverTimeOffset'), snap => {
      const value = snap.val()
      offset = typeof value === 'number' && Number.isFinite(value) ? value : null
      maybeResolve()
    }, finish)
    stopConnection = onValue(ref(db, '.info/connected'), snap => {
      connected = snap.val() === true
      maybeResolve()
    }, finish)
  })
}
