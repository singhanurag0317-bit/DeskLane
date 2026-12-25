import { useState,useEffect } from 'react'
import { ref,onValue } from 'firebase/database'
import { db } from '../lib/firebase'
export function useServerClock(){
  const [offset,setOffset]=useState(0),[now,setNow]=useState(()=>Date.now())
  useEffect(()=>onValue(ref(db,'.info/serverTimeOffset'),s=>setOffset(s.val()||0)),[])
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),200);return()=>clearInterval(t)},[])
  return now+offset
}
