import { ref, set, onValue, off, get } from 'firebase/database'
import { db } from '../lib/firebase'

export interface PairingCode {
  code: string
  roomId: string
  createdAt: number
  expiresAt: number
  used: boolean
}

export interface SharedPage {
  id: string
  roomId: string
  url: string
  uploadedBy: string
  uploadedAt: number
  perspectiveCorrected: boolean
}

export class PairingService {
  async generatePairingCode(roomId: string): Promise<string> {
    const code = Math.random().toString(36).substring(2, 8).toUpperCase()
    const pairing: PairingCode = {
      code,
      roomId,
      createdAt: Date.now(),
      expiresAt: Date.now() + 10 * 60 * 1000,
      used: false,
    }

    await set(ref(db, `pairingCodes/${code}`), pairing)
    return code
  }

  async validatePairingCode(code: string): Promise<PairingCode | null> {
    const snapshot = await get(ref(db, `pairingCodes/${code}`))
    if (!snapshot.exists()) return null

    const data = snapshot.val() as PairingCode
    if (data.used || data.expiresAt < Date.now()) return null
    return data
  }

  async markCodeUsed(code: string): Promise<void> {
    await set(ref(db, `pairingCodes/${code}/used`), true)
  }

  listenForPairingCode(
    code: string,
    callback: (data: PairingCode | null) => void
  ): () => void {
    const pairingRef = ref(db, `pairingCodes/${code}`)
    onValue(pairingRef, (snapshot) => {
      const data = snapshot.val() as PairingCode | null
      if (!data) {
        callback(null)
        return
      }
      if (data.used || data.expiresAt < Date.now()) {
        callback(null)
      } else {
        callback(data)
      }
    })
    return () => off(pairingRef)
  }

  listenForSharedPages(
    roomId: string,
    callback: (pages: SharedPage[]) => void
  ): () => void {
    const sharedPagesRef = ref(db, `rooms/${roomId}/sharedPages`)
    onValue(sharedPagesRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) {
        callback([])
        return
      }
      const pages: SharedPage[] = Object.entries(data).map(([id, val]) => {
        const v = val as Record<string, unknown>
        return {
          id,
          roomId,
          url: v.url as string,
          uploadedBy: v.uploadedBy as string,
          uploadedAt: v.uploadedAt as number,
          perspectiveCorrected: (v.perspectiveCorrected as boolean) ?? false,
        }
      })
      callback(pages)
    })
    return () => off(sharedPagesRef)
  }
}

export const pairingService = new PairingService()
