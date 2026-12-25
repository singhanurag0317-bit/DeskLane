import { ref, get, update, serverTimestamp } from 'firebase/database'
import { db } from '../lib/firebase'
import { getServerNow, DEADLINE_SAFETY_MS } from '../lib/serverClock'
import { isStaleMember } from '../utils/stability'
import type { Room, RoomParticipant } from '../types'

const MAX_PARTICIPANTS = 6
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

export function generateInviteCode(): string {
  // Rejection sampling avoids modulo bias. The server also rejects collisions.
  let code = ''
  while (code.length < 6) {
    for (const value of crypto.getRandomValues(new Uint8Array(8))) {
      if (value < 252 && code.length < 6) code += ALPHABET[value % 36]
    }
  }
  return code
}

export async function createRoom(hostId: string, hostName: string, data: {
  name: string; subject: string; description: string; studyMode: string; sessionDuration: number
}): Promise<{ roomId: string; inviteCode: string }> {
  const roomId = crypto.randomUUID()
  const createdAt = await getServerNow()
  const inviteCode = generateInviteCode()
  const expiresAt = createdAt + 24 * 60 * 60 * 1000 - DEADLINE_SAFETY_MS
  const room: Room = {
    ...data, roomId, hostId, participantLimit: MAX_PARTICIPANTS, theme: 'light',
    boardBackground: 'white', status: 'active', createdAt, endedAt: null,
    inviteCode, inviteExpiresAt: expiresAt, currentPresenterId: hostId,
  }
  const host: RoomParticipant = {uid: hostId, displayName: hostName, joinedAt: createdAt,
    role: 'host', isPresenter: true, isMuted: false, hasVideo: false, slot: '0'}
  await update(ref(db), {
    [`rooms/${roomId}`]: {...room, participants: {[hostId]: {...host,lastSeenAt:serverTimestamp()}}, slots: {'0': hostId}},
    [`roomInvites/${inviteCode}`]: {roomId, expiresAt},
    [`userRooms/${hostId}/${roomId}`]: true,
  })
  return {roomId, inviteCode}
}

export async function getRoomByCode(code: string): Promise<string | null> {
  try {
    const snap = await get(ref(db, `roomInvites/${code.trim().toUpperCase()}`))
    if (!snap.exists()) return null // Firebase enforces expiry at read time.
    return snap.val().roomId
  } catch { return null }
}

export async function joinRoom(roomId: string, uid: string, displayName: string, inviteCode?: string): Promise<boolean> {
  const own = ref(db, `rooms/${roomId}/participants/${uid}`)
  if ((await get(own)).exists()) return true
  if (!inviteCode || !/^[A-Z0-9]{6}$/.test(inviteCode)) return false
  // Each atomically claimed slot has a single immutable owner. No outsider
  // needs to read member identities or the entire participant collection.
  const joinedAt = await getServerNow()
  for (let i = 1; i < MAX_PARTICIPANTS; i++) {
    const slot = String(i)
    const member: RoomParticipant & {inviteCode: string} = {
      uid, displayName, joinedAt, role: 'participant',
      isPresenter: false, isMuted: false, hasVideo: false, slot, inviteCode
    }
    try {
      await update(ref(db), {
        [`rooms/${roomId}/participants/${uid}`]: {...member,lastSeenAt:serverTimestamp()},
        [`rooms/${roomId}/slots/${slot}`]: uid,
        [`userRooms/${uid}/${roomId}`]: true,
      })
      return true
    } catch {
      if ((await get(own)).exists()) return true
    }
  }
  return false
}

async function removeMember(roomId: string, uid: string, staleAt?:number): Promise<void> {
  const roomRef = ref(db, `rooms/${roomId}`)
  const [hostSnap,memberSnap,presenterSnap]=await Promise.all([get(ref(db,`rooms/${roomId}/hostId`)),get(ref(db,`rooms/${roomId}/participants/${uid}`)),get(ref(db,`rooms/${roomId}/currentPresenterId`))])
  const hostId=hostSnap.val() as string
  if (hostId === uid) { await endRoom(roomId); return }
  const member = memberSnap.val() as RoomParticipant | undefined
  if (!member) return
  const writes: Record<string, unknown> = {
    [`participants/${uid}`]: null, [`slots/${member.slot}`]: null,
  }
  if (presenterSnap.val() === uid) writes.currentPresenterId = hostId
  if(staleAt!==undefined){
    if(member.lastSeenAt!==staleAt)return
    writes[`staleReaps/${uid}`]={expectedLastSeen:staleAt,reapedAt:serverTimestamp()}
  }
  await update(roomRef, writes)
}
export async function reapStaleGuests(roomId:string,hostId:string,now:number){
  const snap=await get(ref(db,`rooms/${roomId}/participants`))
  const members=Object.values(snap.val()||{}) as RoomParticipant[]
  await Promise.allSettled(members.filter(p=>p.uid!==hostId&&isStaleMember(p.lastSeenAt,now))
    .map(p=>removeMember(roomId,p.uid,p.lastSeenAt)))
}
export const leaveRoom = removeMember
export const removeParticipant = removeMember
export async function endRoom(roomId: string): Promise<void> {
  await update(ref(db, `rooms/${roomId}`), {status: 'closed', endedAt: serverTimestamp(), sharedPages: null, boardState: null})
}
export async function setPresenter(roomId: string, targetUid: string): Promise<void> {
  await update(ref(db, `rooms/${roomId}`), {currentPresenterId: targetUid})
}
export async function lockRoom(roomId: string): Promise<void> {
  await update(ref(db, `rooms/${roomId}`), {status: 'locked'})
}
export async function unlockRoom(roomId: string): Promise<void> {
  await update(ref(db, `rooms/${roomId}`), {status: 'active'})
}
