import assert from 'node:assert/strict'
const BASE='http://127.0.0.1:9000', NS='demo-desklane-default-rtdb', now=Date.now()
async function user(role) {
  const res=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:role+'@example.test',password:'AuditTest123!',returnSecureToken:true})})
  const u=await res.json(); assert.ok(u.localId,JSON.stringify(u)); return {uid:u.localId,token:u.idToken}
}
async function db(path,u,method='GET',value){
  const res=await fetch(BASE+'/'+path+'.json?ns='+NS+'&auth='+encodeURIComponent(u.token),{method,headers:{'Content-Type':'application/json'},body:method==='GET'||value===undefined?undefined:JSON.stringify(value)})
  return {status:res.status,data:await res.json()}
}
let pass=0,fail=0
async function check(name,path,u,method,value,allow) {
  const r=await db(path,u,method,value);const ok=(r.status===200)===allow
  console.log((ok?'PASS':'FAIL')+' | '+name+' | '+r.status+(ok?'':' '+JSON.stringify(r.data)));if(ok) pass++; else fail++;return r
}
const [h,g,o,x,y,z,w]=await Promise.all(['host','guest','outsider','fourth','fifth','sixth','seventh'].map(user))
const id='rules-test-room', code='TEST12'
const member=(u,slot,host=false,invite=code)=>({uid:u.uid,displayName:host?'Host':'Guest',joinedAt:now,role:host?'host':'participant',isPresenter:host,isMuted:false,hasVideo:false,slot,...(host?{}:{inviteCode:invite})})
const room={roomId:id,name:'Rules test',subject:'QA',description:'synthetic',hostId:h.uid,currentPresenterId:h.uid,status:'active',inviteCode:code,inviteExpiresAt:now+3600000,createdAt:now,participantLimit:6,theme:'light',boardBackground:'white',studyMode:'discussion',sessionDuration:25,participants:{[h.uid]:member(h,'0',true)},slots:{0:h.uid}}
const path='rooms/'+id
const join=(u,s,invite=code)=>({[path+'/participants/'+u.uid]:member(u,s,false,invite),[path+'/slots/'+s]:u.uid,['userRooms/'+u.uid+'/'+id]:true})
await check('atomic room + invite creation','',h,'PATCH',{[path]:room,['roomInvites/'+code]:{roomId:id,expiresAt:room.inviteExpiresAt},['userRooms/'+h.uid+'/'+id]:true},true)
await check('guest invite lookup','roomInvites/'+code,g,'GET',null,true)
await check('outsider private room read',path,o,'GET',null,false)
await check('outsider known member read',path+'/participants/'+h.uid,o,'GET',null,false)
await check('outsider board read',path+'/boardState',o,'GET',null,false)
await check('outsider chat read',path+'/chat',o,'GET',null,false)
await check('outsider signaling read',path+'/signaling',o,'GET',null,false)
await check('guest own absent membership read',path+'/participants/'+g.uid,g,'GET',null,true)
await check('wrong invite join','',o,'PATCH',join(o,'1','WRONG'),false)
await check('member-only direct write (no slot)',path+'/participants/'+o.uid,o,'PUT',member(o,'1'),false)
await check('slot-only direct write',path+'/slots/1',o,'PUT',o.uid,false)
await check('legitimate guest atomic join','',g,'PATCH',join(g,'1'),true)
await check('guest room read',path,g,'GET',null,true)
await check('viewer host status write',path+'/status',g,'PUT','closed',false)
await check('viewer draw denied',path+'/boardState',g,'PUT',{test:true},false)
await check('host draws',path+'/boardState',h,'PUT',{test:true},true)
await check('host sends chat',path+'/chat/m1',h,'PUT',{uid:h.uid,displayName:'Host',text:'hello',timestamp:now},true)
await check('guest sends chat',path+'/chat/m2',g,'PUT',{uid:g.uid,displayName:'Guest',text:'hi',timestamp:now},true)
await check('guest cannot overwrite host chat',path+'/chat/m1',g,'PUT',{uid:g.uid,displayName:'Guest',text:'edit',timestamp:now},false)
await check('guest cannot spoof host sender',path+'/chat/m3',g,'PUT',{uid:h.uid,displayName:'Host',text:'spoof',timestamp:now},false)
await check('host handover',path+'/currentPresenterId',h,'PUT',g.uid,true)
await check('former presenter cannot draw',path+'/boardState',h,'PUT',{test:false},false)
await check('new presenter draws',path+'/boardState',g,'PUT',{test:false},true)
await check('role / uid spoof denied','',o,'PATCH',{...join(o,'2'),[path+'/participants/'+o.uid]:{...member(o,'2'),uid:h.uid,role:'host'}},false)
await check('cannot reserve extra slot as same user',path+'/slots/2',g,'PUT',g.uid,false)
await check('guest presenter leaves + hands back',path,g,'PATCH',{['participants/'+g.uid]:null,'slots/1':null,currentPresenterId:h.uid},true)
await check('guest rejoin','',g,'PATCH',join(g,'1'),true)
for(const [u,s] of [[o,'2'],[x,'3'],[y,'4']]) await check('admit guest slot '+s,'',u,'PATCH',join(u,s),true)
const race=await Promise.all([db('',z,'PATCH',join(z,'5')),db('',w,'PATCH',join(w,'5'))])
const ok=race.filter(r=>r.status===200).length===1
console.log((ok?'PASS':'FAIL')+' | simultaneous final slot | '+race.map(r=>r.status).join(','));if(ok) pass++; else fail++
const loser=race[0].status===200?w:z
await check('seventh member cannot claim occupied slot','',loser,'PATCH',join(loser,'5'),false)
await check('seventh member cannot invent slot 6','',loser,'PATCH',join(loser,'6'),false)
const snap=await db(path,h);const n=Object.keys(snap.data?.participants||{}).length
console.log((n===6?'PASS':'FAIL')+' | six members exactly | '+n);if(n===6) pass++; else fail++
await check('host closes room',path,h,'PATCH',{status:'closed',endedAt:now},true)
await check('closed invite denied','roomInvites/'+code,loser,'GET',null,false)
console.log('TOTAL',pass,fail)
if(fail) process.exitCode=1
