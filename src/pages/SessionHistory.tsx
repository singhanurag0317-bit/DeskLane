import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { sessionService } from '../services/sessionService'
import type { SessionSnapshot } from '../types'

export default function SessionHistory() {
  const { user } = useAuth()
  const [sessions, setSessions] = useState<SessionSnapshot[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    setLoading(true)
    const unsubscribe = sessionService.listenForSessions(user.uid, (sessions) => {
      setSessions(sessions)
      setLoading(false)
    })
    return unsubscribe
  }, [user])

  const formatDuration = (seconds: number): string => {
    const m = Math.floor(seconds / 60)
    const s = seconds % 60
    return `${m}m ${s}s`
  }

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const daysRemaining = (expiresAt: number): number => {
    return Math.ceil((expiresAt - Date.now()) / (1000 * 60 * 60 * 24))
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="animate-spin h-6 w-6 border-4 border-blue-600 border-t-transparent rounded-full" />
      </div>
    )
  }

  if (sessions.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center p-8">
        <div className="w-16 h-16 bg-gray-200 dark:bg-gray-700 rounded-full flex items-center justify-center mb-4">
          📚
        </div>
        <h3 className="text-lg font-medium text-gray-900 dark:text-white">No saved sessions</h3>
        <p className="text-gray-500 dark:text-gray-400 mt-2">
          Saved study materials will appear here after a session ends.
        </p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-6 border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">Session History</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Saved materials are available for {daysRemaining(sessions[0].expiresAt)} more days.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {sessions.map((session) => (
          <div
            key={session.sessionId}
            className="bg-white dark:bg-gray-800 rounded-xl shadow p-5 border border-gray-100 dark:border-gray-600"
          >
            <div className="flex justify-between items-start mb-3">
              <div>
                <h4 className="font-semibold text-gray-900 dark:text-white">
                  Study Session
                </h4>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {formatDate(session.endedAt)} • {formatDuration(session.durationSeconds)}
                </p>
              </div>
              <span className={`text-xs font-medium px-2 py-1 rounded ${
                daysRemaining(session.expiresAt) <= 1
                  ? 'bg-orange-100 text-orange-700 dark:bg-orange-900 dark:text-orange-300'
                  : 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
              }`}>
                {daysRemaining(session.expiresAt)} days left
              </span>
            </div>

            <div className="space-y-3">
              {session.materials.map((material) => (
                <div key={material.url} className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-100 dark:border-gray-600">
                  <span className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase tracking-tighter mt-0.5">
                    {material.type}
                  </span>
                  <div className="flex-1">
                    <p className="text-sm text-gray-900 dark:text-white truncate">
                      {material.url}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Saved by {material.savedBy} • {new Date(material.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
