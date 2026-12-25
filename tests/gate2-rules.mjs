import assert from 'node:assert/strict'
const base='http://127.0.0.1:9000', ns='demo-desklane-default-rtdb', now=Date.now()
async function account(name){
  const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'g2-rule-'+name+'@example.test',password:'AuditTest123!',returnSecureToken:true})})
  const u=await r.json();assert.ok(u.localId);return{uid:u.localId,token:u.idToken}
}
async function db(path,u,method='GET',value){
  const r=await fetch(base+'/'+path+'.json?ns='+ns+'&auth='+encodeURIComponent(u.token),{method,headers:{'Content-Type':'application/json'},body:method==='GET'||value===undefined?undefined:JSON.stringify(value)})
  return {status:r.status,data:await r.json()}
}
let pass=0,fail=0
async function check(name,path,u,method,value,allow){
  const r=await db(path,u,method,value);const ok=(r.status===200)===allow
  console.log((ok?'PASS':'FAIL')+' | '+name+' | '+r.status);if(ok)pass++;else fail++
  return r
}
const [h,g,o]=await Promise.all(['host','guest','outsider'].map(account))
const id='gate2-security',code='S12345',room='rooms/'+id
const member=(u,slot,host=false)=>({uid:u.uid,displayName:'Tester',joinedAt:now,role:host?'host':'participant',isPresenter:host,isMuted:false,hasVideo:false,slot,...(host?{}:{inviteCode:code})})
const data={roomId:id,name:'Gate2 rules',subject:'QA',description:'test',hostId:h.uid,currentPresenterId:h.uid,status:'active',inviteCode:code,inviteExpiresAt:now+3600000,createdAt:now,participantLimit:6,theme:'light',boardBackground:'white',studyMode:'discussion',sessionDuration:25,participants:{[h.uid]:member(h,'0',true)},slots:{0:h.uid}}
await check('host creates room and invite','',h,'PATCH',{[room]:data,['roomInvites/'+code]:{roomId:id,expiresAt:data.inviteExpiresAt},['userRooms/'+h.uid+'/'+id]:true},true)
await check('guest claims seat','',g,'PATCH',{[room+'/participants/'+g.uid]:member(g,'1'),[room+'/slots/1']:g.uid,['userRooms/'+g.uid+'/'+id]:true},true)
await check('host call presence',room+'/callPresence/'+h.uid+'/host1',h,'PUT',{joinedAt:now},true)
await check('guest call presence',room+'/callPresence/'+g.uid+'/guest1',g,'PUT',{joinedAt:now},true)
await check('outsider cannot signal presence',room+'/callPresence/'+o.uid+'/outsider1',o,'PUT',{joinedAt:now},false)
await check('guest cannot spoof host presence',room+'/callPresence/'+h.uid+'/fake',g,'PUT',{joinedAt:now},false)
const box='signals/'+id+'/'+g.uid+'/guest1'
const sig={fromSession:'host1',type:'offer',payload:'{"type":"offer","sdp":"synthetic"}',sentAt:now}
await check('host sends own offer',box+'/'+h.uid+'/m1',h,'PUT',sig,true)
await check('guest reads addressed inbox',box,g,'GET',undefined,true)
await check('host cannot read guest inbox',box,h,'GET',undefined,false)
await check('outsider cannot read guest inbox',box,o,'GET',undefined,false)
await check('guest cannot impersonate host sender',box+'/'+h.uid+'/fake',g,'PUT',sig,false)
await check('host cannot overwrite sent message',box+'/'+h.uid+'/m1',h,'PUT',sig,false)
await check('guest consumes own message',box+'/'+h.uid+'/m1',g,'DELETE',undefined,true)
const timer={mode:'pomodoro',remainingMs:1500000,endsAt:now+1499000}
await check('host sets shared deadline',room+'/timer',h,'PUT',timer,true)
await check('guest cannot edit deadline',room+'/timer',g,'PUT',{...timer,endsAt:now},false)
const round={id:'round1',endsAt:now+590000,revealed:false}
await check('host starts round',room+'/solveTogether',h,'PUT',round,true)
const answers='roundAnswers/'+id+'/round1'
const answer={answer:'synthetic private solution',displayName:'Guest',submittedAt:now}
await check('guest submits own answer',answers+'/'+g.uid,g,'PUT',answer,true)
await check('guest reads own answer',answers+'/'+g.uid,g,'GET',undefined,true)
await check('host cannot read unrevealed guest answer',answers+'/'+g.uid,h,'GET',undefined,false)
await check('host cannot list unrevealed answers',answers,h,'GET',undefined,false)
await check('outsider cannot read answers',answers,o,'GET',undefined,false)
await check('guest cannot overwrite own submission',answers+'/'+g.uid,g,'PUT',{...answer,answer:'changed'},false)
await check('guest cannot reveal round',room+'/solveTogether',g,'PUT',{...round,revealed:true},false)
await check('host reveals round',room+'/solveTogether',h,'PUT',{...round,revealed:true},true)
await check('guest reads revealed submissions',answers,g,'GET',undefined,true)
await check('outsider cannot read revealed submissions',answers,o,'GET',undefined,false)
await check('late submission denied',answers+'/'+h.uid,h,'PUT',answer,false)
console.log('TOTAL',pass,fail);if(fail)process.exitCode=1
