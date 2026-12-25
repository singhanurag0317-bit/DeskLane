import { useEffect,useRef,useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { pairingService,type PairingCode } from '../services/pairingService'
import { encodeJpeg } from '../services/notebookImage'
export default function PhoneCapture(){
  const {user}=useAuth();const [params]=useSearchParams();const code=params.get('code')||''
  const [pair,setPair]=useState<PairingCode|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('')
  const [stream,setStream]=useState<MediaStream|null>(null),[preview,setPreview]=useState(''),[busy,setBusy]=useState(false),[shared,setShared]=useState(false)
  const video=useRef<HTMLVideoElement>(null)
  useEffect(()=>{let alive=true;void pairingService.validatePairingCode(code).then(data=>{if(alive){setPair(data);setLoading(false);if(!data)setError('Invalid, expired or already used pairing link.')}});return()=>{alive=false}},[code])
  useEffect(()=>{if(video.current&&stream){video.current.srcObject=stream;void video.current.play().catch(()=>{})}return()=>{stream?.getTracks().forEach(t=>t.stop())}},[stream])
  const start=async()=>{try{setError('');setStream(await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false}))}catch{setError('Camera permission denied or device unavailable.')}}
  const capture=()=>{
    const v=video.current;if(!v||!v.videoWidth||!v.videoHeight){setError('Camera not ready. Try again in a moment.');return}
    try{const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d')!.drawImage(v,0,0);setPreview(encodeJpeg(c));setError('')}catch(e){setError(e instanceof Error?e.message:'Capture failed')}
  }
  const share=async()=>{
    if(!user||!preview)return;setBusy(true)
    try{await pairingService.sharePage(code,user.uid,preview);setShared(true);setStream(null);setError('')}catch(e){setError(e instanceof Error?e.message:'Share failed')}finally{setBusy(false)}
  }
  return <main className="min-h-screen bg-gray-100 p-4 flex flex-col items-center gap-4 text-gray-900">
    <h1 className="text-2xl font-bold">Pair Device</h1>
    {loading&&<p>Validating pairing link…</p>}
    {error&&<p role="alert">{error}</p>}
    {shared?<p role="status">Page shared successfully. Return to your study room.</p>:pair&&<>
      {!stream&&<button onClick={()=>void start()}>Start Camera</button>}
      {stream&&<video ref={video} autoPlay muted playsInline hidden={!!preview} className="max-w-full rounded" data-testid="phone-preview"/>}
      {stream&&!preview&&<button onClick={capture}>Capture Page</button>}
      {preview&&<><img src={preview} alt="Captured page preview" className="max-w-full max-h-96"/><button onClick={()=>setPreview('')}>Retake</button><button disabled={busy} onClick={()=>void share()}>{busy?'Sharing…':'Share Page'}</button></>}
    </>}
  </main>
}
