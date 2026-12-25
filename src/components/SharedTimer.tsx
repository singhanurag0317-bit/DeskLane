import { useState, useEffect } from 'react'
import { ref, onValue, set } from 'firebase/database'
import { db } from '../lib/firebase'

type Timer = {mode:'none'|'pomodoro'|'break';remainingMs:number;endsAt:number}
const empty:Timer={mode:'none',remainingMs:0,endsAt:0}
export function useServerClock(){
  const [offset,setOffset]=useState(0),[now,setNow]=useState(Date.now())
  useEffect(()=>onValue(ref(db,'.info/serverTimeOffset'),s=>setOffset(s.val()||0)),[])
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),200);return()=>clearInterval(t)},[])
  return now+offset
}
export default function SharedTimer({roomId,isHost}:{roomId:string;isHost:boolean}){
  const [timer,setTimer]=useState<Timer>(empty)
  const [error,setError]=useState('')
  const now=useServerClock()
  useEffect(()=>onValue(ref(db,`rooms/${roomId}/timer`),s=>setTimer(s.val()||empty),()=>setError('Timer unavailable')), [roomId])
  const remaining=Math.max(0,timer.endsAt?timer.endsAt-now:timer.remainingMs)
  const timeLeft=Math.ceil(remaining/1000)
  const running=timer.endsAt>now
  const write=async(value:Timer)=>{try{await set(ref(db,`rooms/${roomId}/timer`),value);setError('')}catch{setError('Timer change denied')}}
  const start=(min:number,mode:Timer['mode'])=>void write({mode,remainingMs:min*60000,endsAt:Math.floor(now+min*60000)})
  return <section className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4 text-gray-900 dark:text-white">
    <p className="text-sm">Shared timer · {timer.mode}</p>
    <div data-testid="shared-timer" className="text-2xl font-mono">{String(Math.floor(timeLeft/60)).padStart(2,'0')}:{String(timeLeft%60).padStart(2,'0')}</div>
    {isHost&&<div className="flex flex-wrap gap-2 mt-2">
      <button onClick={()=>start(25,'pomodoro')}>25 min</button>
      <button onClick={()=>start(5,'break')}>5 min</button>
      {running?<button onClick={()=>void write({...timer,remainingMs:Math.floor(remaining),endsAt:0})}>Pause</button>:
      timeLeft>0&&<button onClick={()=>void write({...timer,endsAt:Math.floor(now+remaining)})}>Resume</button>}
      <button onClick={()=>void write(empty)}>Reset</button>
    </div>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
