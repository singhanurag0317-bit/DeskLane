import { ref, push, onValue, off } from 'firebase/database'
import { db } from '../lib/firebase'
import type { ChatMessage } from '../types'

export class ChatService {
  private roomId = ''

  init(roomId: string, onMessage: (message: ChatMessage) => void): () => void {
    this.roomId = roomId
    const messagesRef = ref(db, `rooms/${roomId}/chat`)

    onValue(messagesRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) return

      Object.entries(data).forEach(([id, val]) => {
        const v = val as Record<string, unknown>
        onMessage({
          id,
          uid: v.uid as string,
          displayName: v.displayName as string,
          text: v.text as string,
          timestamp: v.timestamp as number,
        })
      })
    })

    return () => off(messagesRef)
  }

  async sendMessage(uid: string, displayName: string, text: string): Promise<void> {
    const messagesRef = ref(db, `rooms/${this.roomId}/chat`)

    const message: Omit<ChatMessage, 'id'> = {
      uid,
      displayName,
      text,
      timestamp: Date.now(),
    }

    await push(messagesRef, message)
  }
}

export const chatService = new ChatService()
