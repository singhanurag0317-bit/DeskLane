import assert from 'node:assert/strict'
const base='http://127.0.0.1:9000',ns='demo-desklane-default-rtdb',now=Date.now()
async function user(n){const r=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'g3-'+n+'@example.test',password:'AuditTest123!',returnSecureToken:true})});const u=await r.json();assert.ok(u.localId);return{uid:u.localId,token:u.idToken}}
async function db(path,u,method='GET',value){const url=base+'/'+path+'.json?ns='+ns+(u==='admin'?'':'&auth='+encodeURIComponent(u.token));const r=await fetch(url,{method,headers:{'Content-Type':'application/json',...(u==='admin'?{Authorization:'Bearer owner'}:{})},body:method==='GET'||value===undefined?undefined:JSON.stringify(value)});return{status:r.status,data:await r.json()}}
let pass=0,fail=0
async function check(name,path,u,method,value,allow){const r=await db(path,u,method,value),ok=(r.status===200)===allow;console.log((ok?'PASS':'FAIL')+' | '+name+' | '+r.status+(ok?'':' '+JSON.stringify(r.data)));if(ok)pass++;else fail++;return r}
const [h,g,o,phone]=await Promise.all(['host','guest','outsider','phone'].map(user))
const id='gate3-room',room='rooms/'+id,code='GATE33',pair=crypto.randomUUID()
const member=(u,slot,host=false)=>({uid:u.uid,displayName:'Tester',joinedAt:now,role:host?'host':'participant',isPresenter:host,isMuted:false,hasVideo:false,slot,...(host?{}:{inviteCode:code})})
const data={roomId:id,name:'Notebook Test',subject:'QA',description:'test',hostId:h.uid,currentPresenterId:h.uid,status:'active',inviteCode:code,inviteExpiresAt:now+3600000,createdAt:now,participantLimit:6,theme:'light',boardBackground:'white',studyMode:'discussion',sessionDuration:25,participants:{[h.uid]:member(h,'0',true)},slots:{0:h.uid}}
await check('host creates room and own history index','',h,'PATCH',{[room]:data,['roomInvites/'+code]:{roomId:id,expiresAt:data.inviteExpiresAt},['userRooms/'+h.uid+'/'+id]:true},true)
await check('guest joins and history eligibility created','',g,'PATCH',{[room+'/participants/'+g.uid]:member(g,'1'),[room+'/slots/1']:g.uid,['userRooms/'+g.uid+'/'+id]:true},true)
await check('outsider cannot forge room history index','userRooms/'+o.uid+'/'+id,o,'PUT',true,false)
await check('outsider cannot read member history index','userRooms/'+h.uid,o,'GET',undefined,false)
const pairing={roomId:id,ownerUid:h.uid,createdAt:now,expiresAt:now+590000,used:false}
await check('outsider cannot create pairing for private room','pairingCodes/'+pair,o,'PUT',{...pairing,ownerUid:o.uid},false)
await check('member creates high-entropy pairing','pairingCodes/'+pair,h,'PUT',pairing,true)
await check('no pairing code enumeration','pairingCodes',phone,'GET',undefined,false)
await check('authenticated phone with token reads pairing','pairingCodes/'+pair,phone,'GET',undefined,true)
await check('phone cannot read private room',room,phone,'GET',undefined,false)
const jpeg='data:image/jpeg;base64,/9j/2Q=='
const page={roomId:id,url:jpeg,uploadedBy:phone.uid,uploadedAt:now,pairingCode:pair}
const share=(p,key,url=jpeg)=>({[room+'/sharedPages/'+key]:{...page,pairingCode:p,url},['pairingCodes/'+p+'/used']:true,['pairingCodes/'+p+'/usedBy']:phone.uid,['pairingCodes/'+p+'/pageId']:key})
await check('phone cannot publish without atomic consume',room+'/sharedPages/1',phone,'PUT',page,false)
await check('phone cannot consume without page','pairingCodes/'+pair,phone,'PATCH',{used:true,usedBy:phone.uid,pageId:'1'},false)
await check('phone cannot publish oversized image','',phone,'PATCH',share(pair,'1','data:image/jpeg;base64,'+'A'.repeat(262145)),false)
await check('phone cannot publish SVG','',phone,'PATCH',share(pair,'1','data:image/svg+xml;base64,eA=='),false)
await check('phone atomically shares image and consumes code','',phone,'PATCH',share(pair,'1'),true)
await check('used pairing inaccessible','pairingCodes/'+pair,phone,'GET',undefined,false)
await check('used pairing replay denied','',phone,'PATCH',share(pair,'2'),false)
await check('outsider cannot read page',room+'/sharedPages/1',o,'GET',undefined,false)
await check('phone cannot read room page after share',room+'/sharedPages/1',phone,'GET',undefined,false)
await check('eligible room member reads page',room+'/sharedPages/1',g,'GET',undefined,true)
const second=crypto.randomUUID()
const expiredPair=crypto.randomUUID()
await db('pairingCodes/'+expiredPair,'admin','PUT',{...pairing,createdAt:now-700000,expiresAt:now-1000})
await check('expired pairing cannot be read','pairingCodes/'+expiredPair,phone,'GET',undefined,false)
await check('expired pairing cannot publish page','',phone,'PATCH',share(expiredPair,'3'),false)
await check('host creates second token','pairingCodes/'+second,h,'PUT',pairing,true)
await check('phone cannot invent ninth slot','',phone,'PATCH',share(second,'9'),false)
await check('phone cannot overwrite prior page','',phone,'PATCH',share(second,'1'),false)
await check('phone shares second page','',phone,'PATCH',share(second,'2'),true)
await check('presenter selects page and annotates',room+'/boardState',h,'PUT',{activePage:'1',pageStrokes:{1:{stroke:{tool:'pen',color:'#000000',width:3,points:[{x:10,y:10},{x:20,y:20}]}}}},true)
await check('viewer cannot write annotations',room+'/boardState/pageStrokes/1',g,'PUT',{bad:true},false)
await check('original guest leaves room',room,g,'PATCH',{['participants/'+g.uid]:null,'slots/1':null},true)
await check('guest retains own eligibility entry','userRooms/'+g.uid+'/'+id,g,'GET',undefined,true)
const endedAt=Date.now(),expiresAt=endedAt+604800000
const session={roomId:id,roomName:data.name,savedBy:h.uid,startedAt:now,endedAt,expiresAt,durationSeconds:Math.round((endedAt-now)/1000),materials:{1:{pageId:'1',url:jpeg}}}
const sessionPath='sessions/'+id+'/'+h.uid,indexPath='sessionIndex/'+id+'/'+h.uid
await check('cannot create snapshot without index',sessionPath,h,'PUT',session,false)
await check('cannot fake longer retention','',h,'PATCH',{[sessionPath]:{...session,expiresAt:expiresAt+1},[indexPath]:{expiresAt:expiresAt+1}},false)
await check('save selected snapshot and index atomically','',h,'PATCH',{[sessionPath]:session,[indexPath]:{expiresAt}},true)
await check('host reads snapshot',sessionPath,h,'GET',undefined,true)
await check('original guest discovers session index','sessionIndex/'+id,g,'GET',undefined,true)
await check('original guest reads snapshot after leaving',sessionPath,g,'GET',undefined,true)
await check('outsider cannot view session index','sessionIndex/'+id,o,'GET',undefined,false)
await check('outsider cannot view snapshot',sessionPath,o,'GET',undefined,false)
await check('original guest cannot delete host snapshot','',g,'PATCH',{[sessionPath]:null,[indexPath]:null},false)
await check('outsider cannot modify snapshot',sessionPath,o,'PUT',{...session,savedBy:o.uid},false)
await check('host closes and removes unsaved live content',room,h,'PATCH',{status:'closed',endedAt:Date.now(),sharedPages:null,boardState:null},true)
const closed=await db(room,'admin');const deleted=!closed.data?.sharedPages&&!closed.data?.boardState;console.log((deleted?'PASS':'FAIL')+' | closed live page data physically removed');if(deleted)pass++;else fail++
await check('closed room original page inaccessible',room+'/sharedPages/1',h,'GET',undefined,false)
await check('saved snapshot still accessible',sessionPath,g,'GET',undefined,true)
// Admin is used only to simulate passage of time in the emulator; no production data.
await db(sessionPath,'admin','PUT',{...session,endedAt:now-604800001,expiresAt:now-1})
await db(indexPath,'admin','PUT',{expiresAt:now-1})
await check('expired snapshot denied to host',sessionPath,h,'GET',undefined,false)
await check('expired snapshot denied to original guest',sessionPath,g,'GET',undefined,false)
await check('saver can delete expired data + index','',h,'PATCH',{[sessionPath]:null,[indexPath]:null},true)
console.log('TOTAL',pass,fail);if(fail)process.exitCode=1
