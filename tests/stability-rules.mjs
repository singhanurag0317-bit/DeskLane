import assert from 'node:assert/strict'
import {emulatorUser} from './emulator-auth.mjs'
const base='http://127.0.0.1:9000',ns='demo-desklane-default-rtdb',now=Date.now()
async function db(path,u,method='GET',value){
 const r=await fetch(base+'/'+path+'.json?ns='+ns+(u==='admin'?'':'&auth='+encodeURIComponent(u.token)),{method,headers:{'Content-Type':'application/json',...(u==='admin'?{Authorization:'Bearer owner'}:{})},body:method==='GET'||value===undefined?undefined:JSON.stringify(value)})
 return{status:r.status,data:await r.json()}
}
let passed=0,failed=0
async function check(name,path,u,method,value,allow){
 const r=await db(path,u,method,value),ok=(r.status===200)===allow
 console.log((ok?'PASS':'FAIL')+' | '+name+' | '+r.status);if(ok)passed++;else failed++;return r
}
const [h,g,unverified]=await Promise.all([emulatorUser('st-host@example.test'),emulatorUser('st-guest@example.test'),emulatorUser('st-unverified@example.test',false)])
const id='stability-room',room='rooms/'+id,code='STABLE'
const member=(u,slot,host=false)=>({uid:u.uid,displayName:'Tester',joinedAt:now,lastSeenAt:now,role:host?'host':'participant',isPresenter:host,isMuted:false,hasVideo:false,slot,...(host?{}:{inviteCode:code})})
const data={roomId:id,name:'Stability',subject:'QA',description:'test',hostId:h.uid,currentPresenterId:h.uid,status:'active',inviteCode:code,inviteExpiresAt:now+3600000,createdAt:now,participantLimit:6,theme:'light',boardBackground:'white',studyMode:'discussion',sessionDuration:25,participants:{[h.uid]:member(h,'0',true)},slots:{0:h.uid}}
await check('verified host create','',h,'PATCH',{[room]:data,['roomInvites/'+code]:{roomId:id,expiresAt:data.inviteExpiresAt},['userRooms/'+h.uid+'/'+id]:true},true)
await check('unverified auth cannot resolve invite','roomInvites/'+code,unverified,'GET',undefined,false)
await check('unverified auth cannot join even with code','',unverified,'PATCH',{[room+'/participants/'+unverified.uid]:member(unverified,'1'),[room+'/slots/1']:unverified.uid,['userRooms/'+unverified.uid+'/'+id]:true},false)
await check('verified guest joins','',g,'PATCH',{[room+'/participants/'+g.uid]:member(g,'1'),[room+'/slots/1']:g.uid,['userRooms/'+g.uid+'/'+id]:true},true)
const heartbeat=room+'/participants/'+g.uid+'/lastSeenAt'
await check('guest updates own recent heartbeat',heartbeat,g,'PUT',{'.sv':'timestamp'},true)
await check('guest cannot fake far-future heartbeat',heartbeat,g,'PUT',now+3600000,false)
await check('host cannot forge guest heartbeat',heartbeat,h,'PUT',now,false)
const fresh=(await db(heartbeat,g)).data
const reclaim=(expected)=>({['participants/'+g.uid]:null,'slots/1':null,['staleReaps/'+g.uid]:{expectedLastSeen:expected,reapedAt:Date.now()}})
await check('fresh seat cannot be automatically reaped',room,h,'PATCH',reclaim(fresh),false)
const stale=now-61000
await db(heartbeat,'admin','PUT',stale)
await check('mismatched stale lease denied',room,h,'PATCH',reclaim(stale-1),false)
await check('matching stale seat reclaimed atomically',room,h,'PATCH',reclaim(stale),true)
await check('room history remains eligible after reclaim','userRooms/'+g.uid+'/'+id,g,'GET',undefined,true)
await check('guest reclaims free seat with valid invite','',g,'PATCH',{[room+'/participants/'+g.uid]:member(g,'1'),[room+'/slots/1']:g.uid,['userRooms/'+g.uid+'/'+id]:true},true)
const snap=await db(room,h);assert.equal(Object.keys(snap.data.participants).length,2);console.log('PASS | two consistent seats after reclaim and rejoin');passed++
console.log('TOTAL',passed,failed);if(failed)process.exitCode=1
