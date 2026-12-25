import assert from 'node:assert/strict'
import {initializeApp} from 'firebase/app'
import {getStorage,connectStorageEmulator,ref,uploadBytes,getBytes} from 'firebase/storage'
const store=getStorage(initializeApp({projectId:'demo-desklane',storageBucket:'demo-desklane.appspot.com'}))
connectStorageEmulator(store,'127.0.0.1',9199,{mockUserToken:{sub:'synthetic-test',user_id:'synthetic-test'}})
const target=ref(store,'rooms/synthetic/uploads/test.jpg')
for(const [name,action] of [['bucket upload denied',()=>uploadBytes(target,new Uint8Array([255,216,255,217]),{contentType:'image/jpeg'})],['bucket read denied',()=>getBytes(target)]]){
  let denied=false
  try{await action()}catch(err){denied=err.code==='storage/unauthorized';console.log(denied?'PASS':'FAIL',name,err.code)}
  assert.ok(denied,name)
}
