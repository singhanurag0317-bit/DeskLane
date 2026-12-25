import assert from 'node:assert/strict'
const base='http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:'
const key='?key=fake-api-key'
const password='AuditTest123!'
async function call(endpoint,body){
  const res=await fetch(base+endpoint+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data=await res.json();assert.ok(res.ok,JSON.stringify(data));return data
}
export async function emulatorUser(email,verified=true){
  const u=await call('signUp',{email,password,returnSecureToken:true})
  if(!verified)return{uid:u.localId,token:u.idToken}
  await call('sendOobCode',{requestType:'VERIFY_EMAIL',idToken:u.idToken})
  const response=await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-desklane/oobCodes')
  const codes=(await response.json()).oobCodes
  const entry=codes.find(c=>c.email===email);assert.ok(entry)
  await call('update',{oobCode:entry.oobCode})
  const fresh=await call('signInWithPassword',{email,password,returnSecureToken:true})
  return{uid:fresh.localId,token:fresh.idToken}
}
