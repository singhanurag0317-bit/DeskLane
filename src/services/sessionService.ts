import { ref,get,onValue,update } from 'firebase/database'
import { db } from '../lib/firebase'
import type { SessionSnapshot } from '../types'
import { compositeNotebook,type Mark } from './notebookImage'

class SessionService {
  async saveSession(roomId:string,pageIds:string[],uid:string){
    if(!pageIds.length)throw new Error('Select at least one notebook page.')
    const snap=await get(ref(db,`rooms/${roomId}`))
    if(!snap.exists())throw new Error('Room no longer available.')
    const room=snap.val()
    const materials:SessionSnapshot['materials']={}
    for(const pageId of new Set(pageIds)){
      const page=room.sharedPages?.[pageId]
      if(!page?.url)throw new Error('Selected page is no longer available.')
      const marks=Object.values(room.boardState?.pageStrokes?.[pageId]||{}) as Mark[]
      materials[pageId]={pageId,url:await compositeNotebook(page.url,marks)}
    }
    // Use the emulator/server clock offset, not an invented duration.
    const offset=await new Promise<number>(resolve=>{
      const timer=setTimeout(()=>resolve(0),1000)
      onValue(ref(db,'.info/serverTimeOffset'),s=>{clearTimeout(timer);resolve(s.val()||0)},()=>{clearTimeout(timer);resolve(0)},{onlyOnce:true})
    })
    const endedAt=Date.now()+offset,startedAt=room.createdAt
    const expiresAt=endedAt+7*86400000
    const session={roomId,roomName:room.name,savedBy:uid,startedAt,endedAt,
      durationSeconds:Math.max(0,Math.round((endedAt-startedAt)/1000)),expiresAt,materials}
    await update(ref(db),{
      [`sessions/${roomId}/${uid}`]:session,
      [`sessionIndex/${roomId}/${uid}`]:{expiresAt},
    })
  }
  async deleteSession(roomId:string,saver:string){
    await update(ref(db),{[`sessions/${roomId}/${saver}`]:null,[`sessionIndex/${roomId}/${saver}`]:null})
  }
  listenForSessions(uid:string,callback:(sessions:SessionSnapshot[])=>void,onError:()=>void){
    let closed=false
    const indexUnsubs=new Map<string,()=>void>()
    const found=new Map<string,SessionSnapshot[]>()
    const generation=new Map<string,number>()
    const emit=()=>{if(!closed)callback([...found.values()].flat().filter(s=>s.expiresAt>Date.now()).sort((a,b)=>b.endedAt-a.endedAt))}
    const unsub=onValue(ref(db,`userRooms/${uid}`),snapshot=>{
      const roomIds=Object.keys(snapshot.val()||{})
      for(const [roomId,stop] of indexUnsubs)if(!roomIds.includes(roomId)){stop();indexUnsubs.delete(roomId);found.delete(roomId)}
      for(const roomId of roomIds)if(!indexUnsubs.has(roomId)){
        const stop=onValue(ref(db,`sessionIndex/${roomId}`),async index=>{
          const token=(generation.get(roomId)||0)+1;generation.set(roomId,token)
          const results=await Promise.all(Object.entries(index.val()||{}).map(async([saver,meta])=>{
            if((meta as {expiresAt:number}).expiresAt<=Date.now())return null
            try{
              const snap=await get(ref(db,`sessions/${roomId}/${saver}`))
              return snap.exists()?{...snap.val(),sessionId:roomId+'/'+saver} as SessionSnapshot:null
            }catch{return null}
          }))
          if(!closed&&generation.get(roomId)===token){found.set(roomId,results.filter((s):s is SessionSnapshot=>s!==null));emit()}
        },()=>{found.delete(roomId);emit();onError()})
        indexUnsubs.set(roomId,stop)
      }
      emit()
    },onError)
    const ticker=setInterval(emit,1000)
    return()=>{closed=true;unsub();indexUnsubs.forEach(stop=>stop());clearInterval(ticker)}
  }
}
export const sessionService=new SessionService()
