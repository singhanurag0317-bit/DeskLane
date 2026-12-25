import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { sendEmailVerification } from 'firebase/auth'

export default function ProtectedRoute() {
  const { user, loading } = useAuth()
  const location=useLocation()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full" />
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{from:location.pathname+location.search}} />
  }

  if (user.providerData[0]?.providerId === 'password' && !user.emailVerified) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4">
        <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center space-y-4">
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Verify your email</h2>
          <p className="text-gray-500 text-sm">
            We sent a verification link to {user.email}. Please verify to continue.
          </p>
          <button
            onClick={() => sendEmailVerification(user)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium"
          >
            Resend verification email
          </button>
        </div>
      </div>
    )
  }

  return <Outlet />
}
