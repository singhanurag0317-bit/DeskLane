import { ref, set, push, onValue, off, get, remove } from 'firebase/database'
import { db } from '../lib/firebase'
import type { SessionSnapshot } from '../types'

export class SessionService {
  async saveSession(
    roomId: string,
    materials: {
      type: 'boardSnapshot' | 'solvedAnswer' | 'sharedResource'
      url: string
      savedBy: string
      savedAt: number
    }[],
    participants: string[]
  ): Promise<string> {
    const sessionRef = push(ref(db, `sessions`))
    const sessionId = sessionRef.key!

    const session: SessionSnapshot = {
      sessionId,
      roomId,
      startedAt: Date.now() - 3600000, // approximate start (1 hour ago)
      endedAt: Date.now(),
      durationSeconds: 3600,
      savedBy: [materials[0]?.savedBy || ''],
      participants,
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
      materials,
    }

    await set(sessionRef, session)
    return sessionId
  }

  async getUserSessions(uid: string): Promise<SessionSnapshot[]> {
    const snapshot = await get(ref(db, `sessions`))
    if (!snapshot.exists()) return []

    const allSessions: SessionSnapshot[] = Object.entries(snapshot.val() as Record<string, unknown>).map(([id, val]) => {
      const v = val as Record<string, unknown>
      return {
        id,
        sessionId: v.sessionId as string,
        roomId: v.roomId as string,
        startedAt: v.startedAt as number,
        endedAt: v.endedAt as number,
        durationSeconds: v.durationSeconds as number,
        savedBy: v.savedBy as string[],
        participants: v.participants as string[],
        expiresAt: v.expiresAt as number,
        materials: v.materials as SessionSnapshot['materials'],
      }
    })

    // Filter: user is in savedBy, and not expired
    const now = Date.now()
    return allSessions.filter(
      (s) => s.participants.includes(uid) && s.expiresAt > now
    )
  }

  async getSession(sessionId: string): Promise<SessionSnapshot | null> {
    const snapshot = await get(ref(db, `sessions/${sessionId}`))
    if (!snapshot.exists()) return null
    return snapshot.val() as SessionSnapshot
  }

  listenForSessions(
    uid: string,
    callback: (sessions: SessionSnapshot[]) => void
  ): () => void {
    const sessionsRef = ref(db, `sessions`)
    onValue(sessionsRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) {
        callback([])
        return
      }

      const now = Date.now()
      const sessions: SessionSnapshot[] = Object.entries(data as Record<string, unknown>).map(([id, val]) => {
        const v = val as Record<string, unknown>
        return {
          id,
          sessionId: v.sessionId as string,
          roomId: v.roomId as string,
          startedAt: v.startedAt as number,
          endedAt: v.endedAt as number,
          durationSeconds: v.durationSeconds as number,
          savedBy: v.savedBy as string[],
        participants: v.participants as string[],
          expiresAt: v.expiresAt as number,
          materials: v.materials as SessionSnapshot['materials'],
        }
      }).filter((s) => s.participants.includes(uid) && s.expiresAt > now)

      callback(sessions)
    })

    return () => off(sessionsRef)
  }

  async deleteSession(sessionId: string, uid: string): Promise<void> {
    const session = await this.getSession(sessionId)
    if (!session) return
    if (!session.participants.includes(uid)) return

    await remove(ref(db, `sessions/${sessionId}`))
  }
}

export const sessionService = new SessionService()
