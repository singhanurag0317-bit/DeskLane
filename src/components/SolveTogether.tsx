import { useState, useEffect } from 'react'
import { ref, onValue, set, serverTimestamp } from 'firebase/database'
import { db } from '../lib/firebase'
import { getServerNow, DEADLINE_SAFETY_MS } from '../lib/serverClock'
import { useAuth } from '../context/useAuth'
import { useServerClock } from '../hooks/useServerClock'

type Round={id:string;endsAt:number;revealed:boolean}
type Answer={answer:string;displayName:string;submittedAt:number}
export default function SolveTogether({roomId,isHost}:{roomId:string;isHost:boolean}){
  const {user}=useAuth()
  const [round,setRound]=useState<Round|null>(null)
  const [answer,setAnswer]=useState('')
  const [own,setOwn]=useState<Answer|null>(null)
  const [answers,setAnswers]=useState<Record<string,Answer>>({})
  const [error,setError]=useState('')
  const now=useServerClock()
  useEffect(()=>onValue(ref(db,`rooms/${roomId}/solveTogether`),s=>setRound(s.val())),[roomId])
  const id=round?.id, revealed=round?.revealed
  useEffect(()=>{
    if(!id||!user)return
    return onValue(ref(db,`roundAnswers/${roomId}/${id}/${user.uid}`),s=>setOwn(s.val()),()=>{})
  },[roomId,id,user])
  useEffect(()=>{
    if(!id||!revealed)return
    return onValue(ref(db,`roundAnswers/${roomId}/${id}`),s=>setAnswers(s.val()||{}),()=>setError('Answers unavailable'))
  },[roomId,id,revealed])
  const remaining=round?Math.max(0,Math.ceil((round.endsAt-now)/1000)):0
  const active=!!round&&!revealed&&remaining>0
  const start=async()=>{
    try{await set(ref(db,`rooms/${roomId}/solveTogether`),{id:crypto.randomUUID(),endsAt:Math.floor(await getServerNow()+600000-DEADLINE_SAFETY_MS),revealed:false});setAnswers({});setOwn(null);setAnswer('');setError('')}catch{setError('Cannot start round')}
  }
  const submit=async()=>{
    if(!id||!user||!answer.trim())return
    try{await set(ref(db,`roundAnswers/${roomId}/${id}/${user.uid}`),{answer:answer.trim(),displayName:user.displayName||'Anonymous',submittedAt:serverTimestamp()});setAnswer('');setError('')}catch{setError('Answer denied: round ended or already submitted')}
  }
  const reveal=async()=>{
    if(!round)return
    try{await set(ref(db,`rooms/${roomId}/solveTogether`),{...round,revealed:true});setError('')}catch{setError('Cannot reveal answers')}
  }
  return <section className="bg-white dark:bg-gray-800 rounded-lg p-4 text-gray-900 dark:text-white">
    <h3 className="font-semibold">Solve Together</h3>
    {active&&<p data-testid="round-timer">{String(Math.floor(remaining/60)).padStart(2,'0')}:{String(remaining%60).padStart(2,'0')}</p>}
    {active&&!own&&<><textarea maxLength={4000} placeholder="Type your answer or describe your solution..." value={answer} onChange={e=>setAnswer(e.target.value)} className="w-full border rounded p-2 dark:bg-gray-700"/><button disabled={!answer.trim()} onClick={()=>void submit()}>Submit Answer</button></>}
    {!revealed&&own&&<p>Answer submitted. Waiting for reveal.</p>}
    {round&&!active&&!revealed&&<p>Time is up. Waiting for reveal.</p>}
    {isHost&&round&&!revealed&&<button onClick={()=>void reveal()}>Reveal All Answers</button>}
    {revealed&&<div><h4>Solutions Revealed</h4>{Object.entries(answers).map(([uid,a])=><div key={uid} className="border rounded p-2"><strong>{a.displayName}</strong><p>{a.answer}</p></div>)}</div>}
    {isHost&&(!round||revealed||!active)&&<button onClick={()=>void start()}>Start Round (10 min)</button>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
