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

    // Measure actual session duration from the room's creation time (server-ish clock)
    // to the moment of saving, instead of a hard-coded value.
    const roomSnap = await get(ref(db, `rooms/${roomId}`))
    const roomData = roomSnap.exists() ? roomSnap.val() as { createdAt?: number } : null
    const startedAt = roomData?.createdAt ?? Date.now()
    const endedAt = Date.now()
    const durationSeconds = Math.max(0, Math.round((endedAt - startedAt) / 1000))

    const session: SessionSnapshot = {
      sessionId,
      roomId,
      startedAt,
      endedAt,
      durationSeconds,
      savedBy: [materials[0]?.savedBy || ''],
      participants: Object.fromEntries(participants.map((p) => [p, true])),
      expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000, // 7 days
      materials,
    }

    await set(sessionRef, session)
    // Mirror to a per-user index so history reads are scoped per user
    const uid = materials[0]?.savedBy || ''
    if (uid) {
      await set(ref(db, `users/${uid}/sessions/${sessionId}`), session)
    }
    return sessionId
  }

  async getUserSessions(uid: string): Promise<SessionSnapshot[]> {
    const snapshot = await get(ref(db, `users/${uid}/sessions`))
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
        participants: v.participants as Record<string, true>,
        expiresAt: v.expiresAt as number,
        materials: v.materials as SessionSnapshot['materials'],
      }
    })

    // Filter: user is an eligible participant, and not expired
    const now = Date.now()
    return allSessions.filter(
      (s) => !!s.participants[uid] && s.expiresAt > now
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
    const sessionsRef = ref(db, `users/${uid}/sessions`)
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
        participants: v.participants as Record<string, true>,
          expiresAt: v.expiresAt as number,
          materials: v.materials as SessionSnapshot['materials'],
        }
      }).filter((s) => !!s.participants[uid] && s.expiresAt > now)

      callback(sessions)
    })

    return () => off(sessionsRef)
  }

  async deleteSession(sessionId: string, uid: string): Promise<void> {
    const session = await this.getSession(sessionId)
    if (!session) return
    if (!session.participants || !session.participants[uid]) return

    await remove(ref(db, `sessions/${sessionId}`))
  }
}

export const sessionService = new SessionService()
