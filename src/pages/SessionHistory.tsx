import { useEffect,useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { sessionService } from '../services/sessionService'
import type { SessionSnapshot } from '../types'
export default function SessionHistory(){
  const {user}=useAuth()
  const [sessions,setSessions]=useState<SessionSnapshot[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('')
  const [now,setNow]=useState(Date.now())
  useEffect(()=>{
    if(!user)return
    return sessionService.listenForSessions(user.uid,items=>{setSessions(items);setLoading(false)},()=>{setLoading(false);setError('Unable to load session history.')})
  },[user])
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[])
  const remove=async(s:SessionSnapshot)=>{
    try{await sessionService.deleteSession(s.roomId,s.savedBy)}catch{setError('You cannot delete this saved session.')}
  }
  return <main className="min-h-screen p-6 bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white">
    <Link to="/">Back to dashboard</Link>
    <h1 className="text-2xl font-bold my-4">Session History</h1>
    {error&&<p role="alert">{error}</p>}
    {loading?<p>Loading saved sessions…</p>:sessions.length===0?<p>No saved sessions</p>:sessions.filter(s=>s.expiresAt>now).map(s=><article key={s.sessionId} className="border rounded-xl p-4 mb-4">
      <h2 className="font-semibold">{s.roomName}</h2>
      <p>{Math.floor(s.durationSeconds/60)}m {s.durationSeconds%60}s · {Math.ceil((s.expiresAt-now)/86400000)} days left</p>
      <div className="flex flex-wrap gap-4 my-3">
        {Object.values(s.materials).map(m=><div key={m.pageId}>
          <img src={m.url} alt={`Saved notebook page ${m.pageId}`} className="w-72 max-w-full rounded border"/>
          <a href={m.url} download={`DeskLane-page-${m.pageId}.jpg`}>Download page</a>
        </div>)}
      </div>
      {s.savedBy===user?.uid&&<button onClick={()=>void remove(s)} className="text-red-600">Delete saved session</button>}
    </article>)}
  </main>
}
