import { useAuth } from '../context/AuthContext'
import { Link } from 'react-router-dom'

export default function Dashboard() {
  const { user, logout } = useAuth()

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <nav className="bg-white dark:bg-gray-800 shadow px-6 py-4 flex items-center justify-between">
        <Link to="/" className="text-xl font-bold text-gray-900 dark:text-white hover:text-blue-600">
          DeskLane
        </Link>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-500">
            Hello, {user?.displayName || user?.email}
          </span>
          <Link to="/session-history" className="text-sm text-blue-600 hover:underline dark:text-blue-400">
            History
          </Link>
          <button
            onClick={logout}
            className="text-sm text-red-500 hover:underline"
          >
            Sign out
          </button>
        </div>
      </nav>
      <main className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6">
          <h2 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">Your Dashboard</h2>
          <div className="grid grid-cols-2 gap-4">
            <Link to="/create-room">
              <button className="bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-lg font-medium w-full">
                Create Room
              </button>
            </Link>
            <Link to="/join-room">
              <button className="bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-900 dark:text-white py-3 rounded-lg font-medium w-full">
                Join by Code
              </button>
            </Link>
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6">
          <h2 className="text-lg font-semibold mb-2 text-gray-900 dark:text-white">Active Rooms</h2>
          <p className="text-gray-500 text-sm">No active rooms yet.</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-6">
          <h2 className="text-lg font-semibold mb-2 text-gray-900 dark:text-white">Session History</h2>
          <Link to="/session-history" className="text-blue-600 hover:underline dark:text-blue-400 text-sm">
            View saved sessions →
          </Link>
        </div>
      </main>
    </div>
  )
}
