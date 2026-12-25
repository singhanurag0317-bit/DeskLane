import { useState } from 'react'
import type { ReactNode } from 'react'
import type { Room, RoomParticipant } from '../types'

import { RoomContext } from './useRoom'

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
