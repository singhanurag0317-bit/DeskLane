import { ref, set, push, onValue, off } from 'firebase/database'
import { db } from '../lib/firebase'
import type { Stroke } from '../types'

interface WhiteboardCallbacks {
  onStrokeReceived: (stroke: Stroke) => void
  onBoardCleared: () => void
  onBackgroundChanged: (background: string) => void
  onPresenterChanged: (presenterId: string) => void
}

export class WhiteboardService {
  private roomId = ''
  private callbacks: WhiteboardCallbacks | null = null
  private boardRef: ReturnType<typeof ref> | null = null
  private strokesRef: ReturnType<typeof ref> | null = null

  init(roomId: string, callbacks: WhiteboardCallbacks): void {
    this.roomId = roomId
    this.callbacks = callbacks
    this.boardRef = ref(db, `rooms/${roomId}/boardState`)
    this.strokesRef = ref(db, `rooms/${roomId}/boardState/strokes`)

    // Listen for stroke additions
    onValue(this.strokesRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) return

      const strokes = Object.values(data) as Stroke[]
      // Find the newest stroke not yet processed
      const latest = strokes[strokes.length - 1]
      if (latest) {
        this.callbacks?.onStrokeReceived?.(latest)
      }
    })

    // Listen for background changes
    onValue(ref(db, `rooms/${roomId}/boardBackground`), (snapshot) => {
      const val = snapshot.val()
      if (val && this.callbacks) {
        this.callbacks.onBackgroundChanged(val)
      }
    })

    // Listen for presenter changes
    onValue(ref(db, `rooms/${roomId}/currentPresenterId`), (snapshot) => {
      const val = snapshot.val()
      if (val && this.callbacks) {
        this.callbacks.onPresenterChanged(val)
      }
    })
  }

  async sendStroke(stroke: Omit<Stroke, 'id' | 'timestamp'>): Promise<void> {
    if (!this.strokesRef) throw new Error('Whiteboard not initialized')
    const newStroke: Stroke = {
      ...stroke,
      id: crypto.randomUUID(),
      timestamp: Date.now(),
    }
    await push(this.strokesRef, newStroke)
  }

  async clearBoard(): Promise<void> {
    if (!this.strokesRef) throw new Error('Whiteboard not initialized')
    await set(this.strokesRef, null)
    this.callbacks?.onBoardCleared?.()
  }

  async setBackground(background: string): Promise<void> {
    if (!this.boardRef) throw new Error('Whiteboard not initialized')
    await set(ref(db, `rooms/${this.roomId}/boardBackground`), background)
    this.callbacks?.onBackgroundChanged?.(background)
  }

  destroy(): void {
    if (this.strokesRef) off(this.strokesRef)
    if (this.boardRef) off(this.boardRef)
  }
}

export const whiteboardService = new WhiteboardService()
