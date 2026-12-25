import { ref, set, get, update, remove, runTransaction } from 'firebase/database'
import { db } from '../lib/firebase'
import type { Room } from '../types'

const MAX_PARTICIPANTS = 6

export function generateInviteCode(): string {
  return Math.random().toString(36).substring(2, 8).toUpperCase()
}

export async function createRoom(
  hostId: string,
  hostName: string,
  data: {
    name: string
    subject: string
    description: string
    studyMode: string
    sessionDuration: number
  }
): Promise<{ roomId: string; inviteCode: string }> {
  const inviteCode = generateInviteCode()
  const roomId = crypto.randomUUID()
  const room: Room = {
    roomId,
    name: data.name,
    subject: data.subject,
    description: data.description,
    hostId,
    participantLimit: MAX_PARTICIPANTS,
    studyMode: data.studyMode,
    sessionDuration: data.sessionDuration,
    theme: 'light',
    boardBackground: 'white',
    status: 'active',
    createdAt: Date.now(),
    endedAt: null,
    inviteCode,
    inviteExpiresAt: Date.now() + 24 * 60 * 60 * 1000,
    currentPresenterId: hostId,
  }

  const roomRef = ref(db, `rooms/${roomId}`)
  await set(roomRef, room)

  // Store invite mapping for join-by-code without exposing all rooms
  await set(ref(db, `roomInvites/${inviteCode}`), {
    code: inviteCode,
    roomId,
    expiresAt: Date.now() + 24 * 60 * 60 * 1000,
  })

  const participantRef = ref(db, `rooms/${roomId}/participants/${hostId}`)
  await set(participantRef, {
    uid: hostId,
    displayName: hostName,
    joinedAt: Date.now(),
    role: 'host',
    isPresenter: true,
    isMuted: false,
    hasVideo: false,
  })

  return { roomId, inviteCode }
}

export async function getRoomByCode(code: string): Promise<string | null> {
  // Look up invite mapping first (secure, doesn't require reading all rooms)
  const inviteSnapshot = await get(ref(db, `roomInvites/${code.toUpperCase()}`))
  if (!inviteSnapshot.exists()) return null

  const inviteData = inviteSnapshot.val()
  if (inviteData.expiresAt < Date.now()) return null

  // Return just the roomId; join flow will join the participant
  return inviteData.roomId
}

export async function joinRoom(roomId: string, uid: string, displayName: string, inviteCode?: string): Promise<boolean> {
  const participantsRef = ref(db, `rooms/${roomId}/participants`)

  try {
    // Atomic capacity check: only write if the participant set has room.
    const result = await runTransaction(participantsRef, (current) => {
      const participants = current || {}
      const keys = Object.keys(participants)
      const limit = 6
      if (keys.includes(uid)) return current // already a member, no-op success
      if (keys.length >= limit) return undefined // full, abort
      return {
        ...participants,
        [uid]: {
          uid,
          displayName,
          joinedAt: Date.now(),
          role: 'participant',
          isPresenter: false,
          isMuted: false,
          hasVideo: false,
          inviteCode: inviteCode || '',
        },
      }
    })

    if (!result.committed) return false

    // participantCount is host-maintained; the authoritative membership is participants.
    return true
  } catch {
    return false
  }
}

export async function leaveRoom(roomId: string, uid: string): Promise<void> {
  const participantRef = ref(db, `rooms/${roomId}/participants/${uid}`)
  await remove(participantRef)

  const countRef = ref(db, `rooms/${roomId}/participantCount`)
  await runTransaction(countRef, (current) => {
    const count = current || 0
    return Math.max(0, count - 1)
  })
}

export async function endRoom(roomId: string): Promise<void> {
  const roomRef = ref(db, `rooms/${roomId}`)
  await update(roomRef, { status: 'closed', endedAt: Date.now() })
}

export async function removeParticipant(roomId: string, targetUid: string): Promise<void> {
  const participantRef = ref(db, `rooms/${roomId}/participants/${targetUid}`)
  await remove(participantRef)

  const countRef = ref(db, `rooms/${roomId}/participantCount`)
  await runTransaction(countRef, (current) => {
    const count = current || 0
    return Math.max(0, count - 1)
  })
}

export async function setPresenter(roomId: string, targetUid: string): Promise<void> {
  const roomRef = ref(db, `rooms/${roomId}`)
  await update(roomRef, { currentPresenterId: targetUid })
}

export async function lockRoom(roomId: string): Promise<void> {
  const roomRef = ref(db, `rooms/${roomId}`)
  await update(roomRef, { status: 'locked' })
}

export async function unlockRoom(roomId: string): Promise<void> {
  const roomRef = ref(db, `rooms/${roomId}`)
  await update(roomRef, { status: 'active' })
}