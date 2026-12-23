import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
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

const RoomContext = createContext<RoomContextType | undefined>(undefined)

export function RoomProvider({ children }: { children: ReactNode }) {
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null)
  const [participants, setParticipants] = useState<RoomParticipant[]>([])
  const [isHost, setIsHost] = useState(false)
  const [isPresenter, setIsPresenter] = useState(false)

  return (
    <RoomContext.Provider
      value={{ currentRoom, setCurrentRoom, participants, setParticipants, isHost, setIsHost, isPresenter, setIsPresenter }}
    >
      {children}
    </RoomContext.Provider>
  )
}

export function useRoom() {
  const context = useContext(RoomContext)
  if (context === undefined) {
    throw new Error('useRoom must be used within a RoomProvider')
  }
  return context
}
