import { loadEnv } from 'vite'
const env=loadEnv('production',process.cwd(),'VITE_')
const required=['VITE_FIREBASE_API_KEY','VITE_FIREBASE_AUTH_DOMAIN','VITE_FIREBASE_DATABASE_URL','VITE_FIREBASE_PROJECT_ID','VITE_FIREBASE_APP_ID']
const problems=required.filter(k=>!env[k]||/^(fake-api-key|your_|demo-)/.test(env[k])).map(k=>'Missing or demo '+k)
if(env.VITE_USE_EMULATORS==='true'||env.VITE_LOCAL_TEST_TURN==='true')problems.push('Demo emulator/relay flags are prohibited in a release build.')
try{
 const db=new URL(env.VITE_FIREBASE_DATABASE_URL||'')
 if(db.protocol!=='https:'||!/(?:\.firebaseio\.com|\.firebasedatabase\.app)$/.test(db.hostname))problems.push('Use the actual HTTPS Firebase database URL.')
}catch{problems.push('Invalid database URL.')}
if(env.VITE_FIREBASE_PROJECT_ID?.startsWith('demo-'))problems.push('Production must not use a demo project.')
if(process.env.DESKLANE_EXPECTED_PROJECT_ID&&env.VITE_FIREBASE_PROJECT_ID!==process.env.DESKLANE_EXPECTED_PROJECT_ID)problems.push('Configured project and intended deployment project do not match.')
if(problems.length){console.error(problems.join('\n'));process.exitCode=1}else console.log('Release configuration validated (no secrets printed). Project:',env.VITE_FIREBASE_PROJECT_ID)
