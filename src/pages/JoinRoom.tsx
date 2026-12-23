import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { getRoomByCode, joinRoom } from '../services/roomService'

export default function JoinRoom() {
  const { user } = useAuth()
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [room, setRoom] = useState<any>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (!user) throw new Error('Not authenticated')
      const found = await getRoomByCode(code)
      if (!found) {
        setError('Invalid or expired room code')
        return
      }
      const joined = await joinRoom(found.roomId, user.uid, user.displayName || 'Anonymous')
      if (!joined) {
        setError('Room is full (max 6 participants)')
        return
      }
      setRoom(found)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to join room')
    } finally {
      setLoading(false)
    }
  }

  if (room) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center p-4">
        <div className="max-w-md mx-auto bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Joined Room</h2>
          <p className="text-gray-500 mb-4">{room.name}</p>
          <p className="text-gray-600 dark:text-gray-400 text-sm mb-6">
            You are participant {room.participantCount || 1} of 6
          </p>
          <button
            onClick={() => { window.location.href = `/room/${room.roomId}` }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium"
          >
            Enter Room
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 px-4 py-8">
      <div className="max-w-md mx-auto bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Join Study Room</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Room Code</label>
            <input
              type="text"
              placeholder="ABCDEF"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white uppercase tracking-widest"
              maxLength={6}
              required
            />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-medium disabled:opacity-50"
          >
            {loading ? 'Joining...' : 'Join Room'}
          </button>
        </form>
      </div>
    </div>
  )
}
