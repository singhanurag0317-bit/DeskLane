import { ref, onValue, set, push, remove, onDisconnect, serverTimestamp, type Unsubscribe } from 'firebase/database'
import { db } from '../lib/firebase'

type Signal = { fromSession: string; type: 'offer'|'answer'|'candidate'; payload: string; sentAt: number }
type Peer = { pc: RTCPeerConnection; session: string; candidates: RTCIceCandidateInit[]; chain: Promise<void>; stream: MediaStream; senders: Map<string, RTCRtpSender> }
type Callbacks = { onRemoteStream?: (uid:string,stream:MediaStream)=>void; onPeerLeft?: (uid:string)=>void; onError?: (uid:string|null,error:string)=>void; onConnection?: (uid:string,state:RTCPeerConnectionState)=>void }
const emulatorMode = import.meta.env.VITE_USE_EMULATORS === 'true'
// Optional isolated local relay for CI environments that expose no network
// interfaces to Chromium. These demo credentials are never used in production.
const configuration: RTCConfiguration = emulatorMode
  ? import.meta.env.VITE_LOCAL_TEST_TURN === 'true'
    ? {iceServers:[{urls:'turn:127.0.0.1:3478',username:'test',credential:'test'}],iceTransportPolicy:'relay'}
    : {iceServers:[]}
  : {iceServers:[{urls:'stun:stun.l.google.com:19302'}]}

export class WebRTCService {
  private localStream: MediaStream | null = null
  private peers = new Map<string, Peer>()
  private remoteSessions = new Map<string,string>()
  private memberUids: Set<string> | null = null
  private callbacks: Callbacks = {}
  private roomId = ''
  private uid = ''
  private session = ''
  private subscriptions: Unsubscribe[] = []
  private processed = new Set<string>()

  setCallbacks(callbacks: Callbacks) { this.callbacks = callbacks }
  async initLocalMedia(constraints: MediaStreamConstraints = {video:true,audio:true}) {
    this.localStream?.getTracks().forEach(t=>t.stop())
    this.localStream = await navigator.mediaDevices.getUserMedia(constraints)
    return this.localStream
  }
  async joinCall(roomId:string,uid:string,stream:MediaStream) {
    if(this.session) await this.leaveCall(false)
    this.roomId=roomId; this.uid=uid; this.session=crypto.randomUUID(); this.localStream=stream
    const callSession=this.session
    const presence=ref(db,`rooms/${roomId}/callPresence/${uid}/${callSession}`)
    const mailbox=ref(db,`signals/${roomId}/${uid}/${callSession}`)
    const publish=async()=>{
      if(this.session!==callSession)return
      await onDisconnect(presence).remove()
      await set(presence,{joinedAt:serverTimestamp()})
    }
    this.subscriptions.push(onValue(ref(db,'.info/connected'), snap=>{
      if(snap.val()===true) void publish().catch(err=>this.error(null,err))
    }))
    await publish()
    this.subscriptions.push(onValue(ref(db,`rooms/${roomId}/callPresence`), snap=>{
      if(this.session!==callSession)return
      const next=new Map<string,string>()
      for(const [id, sessions] of Object.entries(snap.val()||{})){
        if(id===uid)continue
        const list=Object.entries(sessions as Record<string,{joinedAt:number}>).sort((a,b)=>b[1].joinedAt-a[1].joinedAt || b[0].localeCompare(a[0]))
        if(list[0])next.set(id,list[0][0])
      }
      this.remoteSessions=next
      this.reconcilePeers()
    },err=>this.error(null,err)))
    this.subscriptions.push(onValue(ref(db,`rooms/${roomId}/participants`),snap=>{
      if(this.session!==callSession)return
      this.memberUids=new Set(Object.keys(snap.val()||{}))
      this.reconcilePeers()
    },err=>{this.error(null,err);void this.leaveCall()}))
    this.subscriptions.push(onValue(ref(db,`rooms/${roomId}/status`),snap=>{
      if(this.session===callSession && snap.val()==='closed')void this.leaveCall()
    },()=>{void this.leaveCall()}))
    this.subscriptions.push(onValue(mailbox,snap=>{
      if(this.session!==callSession)return
      snap.forEach(senderSnap=>{
        const sender=senderSnap.key!
        senderSnap.forEach(messageSnap=>{
          const key=sender+'/'+messageSnap.key
          if(this.processed.has(key))return
          this.processed.add(key)
          const message=messageSnap.val() as Signal
          if(this.memberUids && !this.memberUids.has(sender)){void remove(messageSnap.ref).catch(()=>{});return}
          const expected=this.remoteSessions.get(sender)
          if(expected && expected!==message.fromSession){void remove(messageSnap.ref).catch(()=>{});return}
          const peer=this.peers.get(sender) || this.createPeer(sender,message.fromSession)
          if(peer.session!==message.fromSession){void remove(messageSnap.ref).catch(()=>{});return}
          peer.chain=peer.chain.then(()=>this.consume(sender,peer,message)).catch(err=>this.error(sender,err)).finally(()=>{void remove(messageSnap.ref).catch(()=>{})})
        })
      })
    },err=>this.error(null,err)))
  }
  private reconcilePeers(){
    for(const [id,peer] of this.peers) if(this.remoteSessions.get(id)!==peer.session || (this.memberUids&&!this.memberUids.has(id)))this.removePeer(id)
    for(const [id,sid] of this.remoteSessions) if(!this.peers.has(id)&&(!this.memberUids||this.memberUids.has(id)))this.createPeer(id,sid)
  }
  private error(uid:string|null,error:unknown){
    this.callbacks.onError?.(uid,error instanceof Error?error.message:String(error))
  }
  private async send(to:string,peer:Peer,type:Signal['type'],payload:unknown){
    if(!this.session || this.peers.get(to)!==peer)return
    await push(ref(db,`signals/${this.roomId}/${to}/${peer.session}/${this.uid}`),{fromSession:this.session,type,payload:JSON.stringify(payload),sentAt:serverTimestamp()})
  }
  private createPeer(uid:string,session:string):Peer{
    const pc=new RTCPeerConnection(configuration)
    const peer:Peer={pc,session,candidates:[],chain:Promise.resolve(),stream:new MediaStream(),senders:new Map()}
    this.peers.set(uid,peer)
    if(this.uid<uid)for(const kind of ['audio','video'] as const){
      const track=this.localStream?.getTracks().find(t=>t.kind===kind)
      const transceiver=pc.addTransceiver(track||kind,{direction:'sendrecv',...(track&&this.localStream?{streams:[this.localStream]}:{})})
      peer.senders.set(kind,transceiver.sender)
    }
    pc.ontrack=event=>{
      if(this.peers.get(uid)!==peer)return
      if(!peer.stream.getTracks().some(t=>t.id===event.track.id))peer.stream.addTrack(event.track)
      this.callbacks.onRemoteStream?.(uid,peer.stream)
    }
    pc.onicecandidate=event=>{
      if(event.candidate)void this.send(uid,peer,'candidate',event.candidate.toJSON()).catch(err=>this.error(uid,err))
    }
    pc.onconnectionstatechange=()=>{
      if(this.peers.get(uid)!==peer)return
      this.callbacks.onConnection?.(uid,pc.connectionState)
      if(pc.connectionState==='failed'&&this.uid<uid){
        peer.chain=peer.chain.then(()=>this.offer(uid,peer,true)).catch(err=>this.error(uid,err))
      }
    }
    if(this.uid<uid)peer.chain=peer.chain.then(()=>this.offer(uid,peer)).catch(err=>this.error(uid,err))
    return peer
  }
  private async offer(uid:string,peer:Peer,restart=false){
    if(peer.pc.signalingState!=='stable'||this.peers.get(uid)!==peer)return
    await peer.pc.setLocalDescription(await peer.pc.createOffer({iceRestart:restart}))
    await this.send(uid,peer,'offer',peer.pc.localDescription)
  }
  private async consume(uid:string,peer:Peer,message:Signal){
    if(this.peers.get(uid)!==peer)return
    const pc=peer.pc
    if(message.type==='candidate'){
      const candidate=JSON.parse(message.payload) as RTCIceCandidateInit
      if(!pc.remoteDescription)peer.candidates.push(candidate)
      else await pc.addIceCandidate(candidate)
      return
    }
    const description=JSON.parse(message.payload) as RTCSessionDescriptionInit
    if(message.type==='offer'){
      if(this.uid<uid || pc.signalingState!=='stable')return
      await pc.setRemoteDescription(description)
      // Answer the transceivers created by the offer. Creating separate
      // transceivers before receiving an offer can produce recv-only answers
      // (one-way media), even when ICE is connected.
      for(const transceiver of pc.getTransceivers()){
        const kind=transceiver.receiver.track.kind
        const track=this.localStream?.getTracks().find(t=>t.kind===kind)
        transceiver.direction='sendrecv'
        if(track){
          await transceiver.sender.replaceTrack(track)
          if(this.localStream)transceiver.sender.setStreams(this.localStream)
        }
        peer.senders.set(kind,transceiver.sender)
      }
      for(const candidate of peer.candidates.splice(0))await pc.addIceCandidate(candidate)
      await pc.setLocalDescription(await pc.createAnswer())
      await this.send(uid,peer,'answer',pc.localDescription)
    }else if(pc.signalingState==='have-local-offer'){
      await pc.setRemoteDescription(description)
      for(const candidate of peer.candidates.splice(0))await pc.addIceCandidate(candidate)
    }
  }
  async muteAudio(muted:boolean){
    await this.setTrack('audio',!muted)
    if(this.roomId&&this.uid)await set(ref(db,`rooms/${this.roomId}/participants/${this.uid}/isMuted`),muted)
  }
  async toggleVideo(enabled:boolean){
    await this.setTrack('video',enabled)
    if(this.roomId&&this.uid)await set(ref(db,`rooms/${this.roomId}/participants/${this.uid}/hasVideo`),enabled)
  }
  private async setTrack(kind:'audio'|'video',enabled:boolean){
    if(!this.localStream)this.localStream=new MediaStream()
    let track=this.localStream.getTracks().find(t=>t.kind===kind&&t.readyState==='live')
    if(!track&&enabled){
      const acquired=await navigator.mediaDevices.getUserMedia({audio:kind==='audio',video:kind==='video'})
      track=acquired.getTracks()[0]
      if(!track)throw new Error('No media device available')
      this.localStream.addTrack(track)
      await Promise.all(Array.from(this.peers.values()).map(p=>p.senders.get(kind)?.replaceTrack(track!)))
    }
    if(track)track.enabled=enabled
  }
  getLocalStream(){return this.localStream}
  private removePeer(uid:string){
    const peer=this.peers.get(uid)
    if(peer){this.peers.delete(uid);peer.pc.close();peer.stream.getTracks().forEach(t=>t.stop());this.callbacks.onPeerLeft?.(uid)}
  }
  async leaveCall(stopTracks=true){
    const room=this.roomId,uid=this.uid,session=this.session
    this.session='';this.roomId='';this.uid=''
    this.subscriptions.splice(0).forEach(unsub=>unsub())
    for(const id of this.peers.keys())this.removePeer(id)
    this.remoteSessions.clear();this.memberUids=null;this.processed.clear()
    if(stopTracks){this.localStream?.getTracks().forEach(t=>t.stop());this.localStream=null}
    if(session&&room&&uid){
      const presence=ref(db,`rooms/${room}/callPresence/${uid}/${session}`)
      await Promise.allSettled([remove(presence),remove(ref(db,`signals/${room}/${uid}/${session}`)),onDisconnect(presence).cancel()])
    }
  }
}
export const webrtcService=new WebRTCService()
