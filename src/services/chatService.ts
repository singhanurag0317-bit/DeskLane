import {ref,push,onValue,serverTimestamp} from 'firebase/database'
import {db} from '../lib/firebase'
import type {ChatMessage} from '../types'
export const chatService={
  subscribe(roomId:string,callback:(messages:ChatMessage[])=>void,onError:()=>void){
    return onValue(ref(db,`rooms/${roomId}/chat`),snap=>{
      const messages:ChatMessage[]=[]
      snap.forEach(s=>{messages.push({...s.val(),id:s.key!})})
      callback(messages)
    },onError)
  },
  async sendMessage(roomId:string,uid:string,displayName:string,text:string){
    await push(ref(db,`rooms/${roomId}/chat`),{uid,displayName,text,timestamp:serverTimestamp()})
  },
}
