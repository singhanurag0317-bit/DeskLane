import { useState, useEffect } from 'react'
import { ref, onValue, set } from 'firebase/database'
import { db } from '../lib/firebase'
import { getServerNow, DEADLINE_SAFETY_MS } from '../lib/serverClock'
import { useServerClock } from '../hooks/useServerClock'
import { remainingTime } from '../utils/stability'

type Timer = {mode:'none'|'pomodoro'|'break';remainingMs:number;endsAt:number}
const empty:Timer={mode:'none',remainingMs:0,endsAt:0}
export default function SharedTimer({roomId,isHost}:{roomId:string;isHost:boolean}){
  const [timer,setTimer]=useState<Timer>(empty)
  const [error,setError]=useState('')
  const now=useServerClock()
  useEffect(()=>onValue(ref(db,`rooms/${roomId}/timer`),s=>setTimer(s.val()||empty),()=>setError('Timer unavailable')), [roomId])
  const remaining=remainingTime(timer.endsAt,timer.remainingMs,now)
  const timeLeft=Math.ceil(remaining/1000)
  const running=timer.endsAt>now
  const write=async(value:Timer)=>{try{await set(ref(db,`rooms/${roomId}/timer`),value);setError('')}catch{setError('Timer change denied')}}
  const start=async(min:number,mode:Timer['mode'])=>{try{const serverNow=await getServerNow();await write({mode,remainingMs:min*60000,endsAt:Math.floor(serverNow+min*60000-DEADLINE_SAFETY_MS)})}catch{setError('Unable to sync timer. Try again.')}}
  return <section className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4 text-gray-900 dark:text-white">
    <p className="text-sm">Shared timer · {timer.mode}</p>
    <div data-testid="shared-timer" className="text-2xl font-mono">{String(Math.floor(timeLeft/60)).padStart(2,'0')}:{String(timeLeft%60).padStart(2,'0')}</div>
    {isHost&&<div className="flex flex-wrap gap-2 mt-2">
      <button onClick={()=>void start(25,'pomodoro')}>25 min</button>
      <button onClick={()=>void start(5,'break')}>5 min</button>
      {running?<button onClick={()=>void write({...timer,remainingMs:Math.floor(remaining),endsAt:0})}>Pause</button>:
      timeLeft>0&&<button onClick={()=>void (async()=>{try{await write({...timer,endsAt:Math.floor(await getServerNow()+Math.max(1,remaining-DEADLINE_SAFETY_MS))})}catch{setError('Unable to sync timer. Try again.')}})()}>Resume</button>}
      <button onClick={()=>void write(empty)}>Reset</button>
    </div>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
