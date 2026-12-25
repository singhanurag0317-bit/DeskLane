import {lazy,Suspense} from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom'
import { useAuth } from './context/useAuth'
import Auth from './pages/Auth'
import ProtectedRoute from './components/ProtectedRoute'
import Dashboard from './pages/Dashboard'
import CreateRoom from './pages/CreateRoom'
import JoinRoom from './pages/JoinRoom'
const Room=lazy(()=>import('./pages/Room'))
const SessionHistory=lazy(()=>import('./pages/SessionHistory'))
const PhoneCapture=lazy(()=>import('./pages/PhoneCapture'))
import { safePhoneReturn } from './utils/stability'

function AuthEntry(){
  const {user}=useAuth();const location=useLocation()
  const from=(location.state as {from?:string}|null)?.from
  const destination=safePhoneReturn(from)
  return user?<Navigate to={destination} replace/>:<Auth/>
}
function RoomRoute(){const {roomId}=useParams();return <Room key={roomId}/> }
export default function App() {
  const { loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full" />
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading…</div>}>
      <Routes>
        <Route path="/auth" element={<AuthEntry />} />
        <Route element={<ProtectedRoute />}>
          <Route index element={<Dashboard />} />
          <Route path="create-room" element={<CreateRoom />} />
          <Route path="join-room" element={<JoinRoom />} />
          <Route path="room/:roomId" element={<RoomRoute />} />
          <Route path="session-history" element={<SessionHistory />} />
          <Route path="phone-capture" element={<PhoneCapture />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
