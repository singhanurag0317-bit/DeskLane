export interface User {
  uid: string
  email: string | null
  displayName: string | null
}

export interface Room {
  roomId: string
  name: string
  subject: string
  description: string
  hostId: string
  participantLimit: number
  studyMode: string
  sessionDuration: number
  theme: 'light' | 'dark'
  boardBackground: 'white' | 'dark' | 'dotted'
  status: 'active' | 'locked' | 'closed'
  createdAt: number
  endedAt: number | null
  inviteCode: string
  inviteExpiresAt: number
  currentPresenterId: string
}

export interface RoomParticipant {
  uid: string
  displayName: string
  joinedAt: number
  slot: string
  role: 'host' | 'participant'
  isPresenter: boolean
  isMuted: boolean
  hasVideo: boolean
}

export interface Stroke {
  id: string
  x: number
  y: number
  color: string
  width: number
  tool: 'pen' | 'eraser' | 'shape' | 'text'
  timestamp: number
}

export interface BoardState {
  background: string
  strokes: Stroke[]
  version: number
}

export interface ChatMessage {
  id: string
  uid: string
  displayName: string
  text: string
  timestamp: number
}

export interface SessionSnapshot {
  sessionId: string
  roomId: string
  startedAt: number
  endedAt: number
  durationSeconds: number
  savedBy: string[]
  participants: Record<string, true>
  expiresAt: number
  materials: {
    type: 'boardSnapshot' | 'solvedAnswer' | 'sharedResource'
    url: string
    savedBy: string
    savedAt: number
  }[]
}
