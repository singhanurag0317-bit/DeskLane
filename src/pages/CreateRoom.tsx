import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { createRoom } from '../services/roomService'

export default function CreateRoom() {
  const { user } = useAuth()
  const [formData, setFormData] = useState({
    name: '',
    subject: '',
    description: '',
    studyMode: 'discussion',
    sessionDuration: 60,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<{ roomId: string; inviteCode: string } | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      if (!user) throw new Error('Not authenticated')
      const { roomId, inviteCode } = await createRoom(user.uid, user.displayName || 'Anonymous', formData)
      setCreated({ roomId, inviteCode })
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create room')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 px-4 py-8">
      {created ? (
        <div className="max-w-md mx-auto bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Room Created!</h2>
          <p className="text-gray-500 mb-6">Share this code with your friend:</p>
          <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4 mb-6 font-mono text-lg font-bold text-center text-blue-600 border border-blue-200 dark:border-blue-500">
            {created.inviteCode}
          </div>
          <button
            onClick={() => { setCreated(null); setFormData({ name: '', subject: '', description: '', studyMode: 'discussion', sessionDuration: 60 }); }}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg font-medium"
          >
            Create Another Room
          </button>
        </div>
      ) : (
        <div className="max-w-md mx-auto bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Create Study Room</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Room Name</label>
              <input
                type="text"
                placeholder="e.g., Physics Study Group"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Subject</label>
              <input
                type="text"
                placeholder="e.g., Thermodynamics"
                value={formData.subject}
                onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
              <textarea
                placeholder="What are you studying today?"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Study Mode</label>
              <select
                value={formData.studyMode}
                onChange={(e) => setFormData({ ...formData, studyMode: e.target.value })}
                className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
              >
                <option value="discussion">Discussion</option>
                <option value="teaching">Teaching</option>
                <option value="silent-library">Silent Library</option>
                <option value="exam-practice">Exam Practice</option>
                <option value="individual-focus">Individual Focus</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Session Duration (minutes)</label>
              <input
                type="number"
                value={formData.sessionDuration}
                onChange={(e) => setFormData({ ...formData, sessionDuration: parseInt(e.target.value) || 60 })}
                className="w-full px-4 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                required
              />
            </div>
            {error && <p className="text-red-500 text-sm">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-medium disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Room'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
