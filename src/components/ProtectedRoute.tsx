import { Navigate, Outlet,useLocation } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../context/useAuth'
import { sendEmailVerification } from 'firebase/auth'

export default function ProtectedRoute() {
  const {user,loading,logout}=useAuth()
  const location=useLocation()
  const [status,setStatus]=useState(''),[busy,setBusy]=useState(false)
  if(loading)return <div className="min-h-screen flex items-center justify-center">Loading…</div>
  if(!user)return <Navigate to="/auth" replace state={{from:location.pathname+location.search}}/>
  if(!user.emailVerified){
    const action=async(check:boolean)=>{
      setBusy(true)
      try{
        if(check){await user.reload();await user.getIdToken(true);setStatus(user.emailVerified?'Email verified.':'Email is not verified yet. Check your inbox.')}
        else{await sendEmailVerification(user);setStatus('Verification email sent.')}
      }catch(err){setStatus(err instanceof Error?err.message:'Verification failed.')}
      finally{setBusy(false)}
    }
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 px-4 text-gray-900 dark:text-gray-100">
      <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-xl shadow-lg p-8 text-center space-y-4">
        <h2 className="text-xl font-bold">Verify your email</h2><p>Verify {user.email} to continue. Check your inbox and spam folder, or resend the email.</p>
        <div className="flex flex-col gap-3">
          <button className="rounded-lg bg-blue-700 px-4 py-3 font-medium text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60" disabled={busy} onClick={()=>void action(true)}>I've verified my email</button>
          <button className="rounded-lg border border-gray-400 dark:border-gray-500 px-4 py-3 font-medium hover:bg-gray-100 dark:hover:bg-gray-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-60" disabled={busy} onClick={()=>void action(false)}>Resend verification email</button>
          <button className="rounded-lg px-4 py-3 font-medium text-blue-700 dark:text-blue-300 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500" onClick={()=>void logout()}>Sign out</button>
        </div>
        {status&&<p role="status">{status}</p>}
      </div>
    </div>
  }
  return <Outlet/>
}
