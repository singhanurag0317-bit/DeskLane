import { ref,set,get,onValue,update,serverTimestamp } from 'firebase/database'
import { db } from '../lib/firebase'
import { getServerNow, DEADLINE_SAFETY_MS } from '../lib/serverClock'
export interface PairingCode {roomId:string;ownerUid:string;createdAt:number;expiresAt:number;used:boolean}
export interface SharedPage {id:string;roomId:string;url:string;uploadedBy:string;uploadedAt:number;pairingCode:string}
export class PairingService {
  async generatePairingCode(roomId:string,ownerUid:string){
    const code=crypto.randomUUID(),createdAt=await getServerNow()
    await set(ref(db,`pairingCodes/${code}`),{roomId,ownerUid,createdAt,expiresAt:createdAt+600000-DEADLINE_SAFETY_MS,used:false})
    return code
  }
  async validatePairingCode(code:string):Promise<PairingCode|null>{
    if(!/^[a-f0-9-]{36}$/.test(code))return null
    try{const snap=await get(ref(db,`pairingCodes/${code}`));const data=snap.val() as PairingCode|null;return data&&!data.used?data:null}catch{return null}
  }
  async sharePage(code:string,uid:string,url:string){
    const pairing=await this.validatePairingCode(code)
    if(!pairing)throw new Error('Invalid, expired or already used pairing link.')
    for(let i=1;i<=8;i++){
      const pageId=String(i)
      try{
        await update(ref(db),{
          [`rooms/${pairing.roomId}/sharedPages/${pageId}`]:{roomId:pairing.roomId,url,uploadedBy:uid,uploadedAt:serverTimestamp(),pairingCode:code},
          [`pairingCodes/${code}/used`]:true,
          [`pairingCodes/${code}/usedBy`]:uid,
          [`pairingCodes/${code}/pageId`]:pageId,
        })
        return pageId
      }catch{
        if(!await this.validatePairingCode(code))throw new Error('Pairing link expired or has already been used.')
      }
    }
    throw new Error('Unable to share: room is full (8 pages) or no longer available.')
  }
  listenForSharedPages(roomId:string,callback:(pages:SharedPage[])=>void){
    return onValue(ref(db,`rooms/${roomId}/sharedPages`),snap=>{
      const pages:SharedPage[]=[];snap.forEach(s=>{pages.push({...s.val(),id:s.key!})});callback(pages)
    },()=>callback([]))
  }
}
export const pairingService=new PairingService()
