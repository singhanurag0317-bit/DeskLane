import { createContext,useContext } from 'react'
import type { Room, RoomParticipant } from '../types'
interface RoomContextType {
  currentRoom: Room | null
  setCurrentRoom: (room: Room | null) => void
  participants: RoomParticipant[]
  setParticipants: (p: RoomParticipant[]) => void
  isHost: boolean
  setIsHost: (v: boolean) => void
  isPresenter: boolean
  setIsPresenter: (v: boolean) => void
}

export const RoomContext = createContext<RoomContextType | undefined>(undefined)

export function useRoom() {
  const context = useContext(RoomContext)
  if (context === undefined) {
    throw new Error('useRoom must be used within a RoomProvider')
  }
  return context
}
