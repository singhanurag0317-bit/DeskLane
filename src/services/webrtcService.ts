import { ref, onValue, set } from 'firebase/database'
import { db } from '../lib/firebase'

interface WebRTCServiceState {
  localStream?: MediaStream | null
  remoteStreams?: Map<string, MediaStream>
  peerConnections?: Map<string, RTCPeerConnection>
  onRemoteStream?: (uid: string, stream: MediaStream) => void
  onPeerLeft?: (uid: string) => void
  onError?: (uid: string | null, error: string) => void
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
]

export class WebRTCService {
  private localStream: MediaStream | null = null
  private remoteStreams = new Map<string, MediaStream>()
  private peerConnections = new Map<string, RTCPeerConnection>()
  private callbacks: WebRTCServiceState | null = null
  private roomId = ''
  private localUid = ''

  async initLocalMedia(mediaConstraints: MediaStreamConstraints = { video: true, audio: true }): Promise<MediaStream> {
    try {
      this.localStream = await navigator.mediaDevices.getUserMedia(mediaConstraints)
      return this.localStream
    } catch (err) {
      throw new Error(err instanceof Error ? err.message : 'Failed to access camera/microphone')
    }
  }

  async audioOnlyMode(): Promise<void> {
    if (!this.localStream) return
    const videoTrack = this.localStream.getVideoTracks()[0]
    if (videoTrack) videoTrack.enabled = false
  }

  async videoOn(): Promise<void> {
    if (!this.localStream) return
    const videoTrack = this.localStream.getVideoTracks()[0]
    if (videoTrack) videoTrack.enabled = true
  }

  setCallbacks(callbacks: Partial<WebRTCServiceState>): void {
    this.callbacks = { ...this.callbacks, ...callbacks }
  }

  private getConfiguration(): RTCConfiguration {
    return { iceServers: ICE_SERVERS }
  }

  async joinCall(roomId: string, uid: string, localStream: MediaStream): Promise<void> {
    this.roomId = roomId
    this.localUid = uid
    this.localStream = localStream

    // Set up signaling listener: each slot holds messages exchanged with that peer.
    const signalingRef = ref(db, `rooms/${roomId}/signaling`)
    onValue(signalingRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) return

      for (const [peerUid, peerData] of Object.entries(data)) {
        if (peerUid === uid) continue
        const peerDataObj = peerData as Record<string, unknown>
        if (peerDataObj.type === 'offer') {
          this.handleOffer(peerUid, peerDataObj as unknown as RTCSessionDescriptionInit)
        } else if (peerDataObj.type === 'answer') {
          this.handleAnswer(peerUid, peerDataObj as unknown as RTCSessionDescriptionInit)
        } else if (peerDataObj.type === 'candidate') {
          this.handleCandidate(peerUid, peerDataObj as RTCIceCandidateInit)
        }
      }
    })

    // Listen for participants: create a PC with the deterministic initiator role.
    const participantsRef = ref(db, `rooms/${roomId}/participants`)
    onValue(participantsRef, (snapshot) => {
      const participants = snapshot.val()
      if (!participants) return
      for (const peerUid of Object.keys(participants)) {
        if (peerUid === uid) continue
        if (!this.peerConnections.has(peerUid)) {
          // Deterministic initiator: the smaller uid offers, the larger answers.
          // This avoids glare when both sides react to the same participant list.
          const isInitiator = uid < peerUid
          this.createPeerConnection(peerUid, isInitiator)
        }
      }
      // Clean up peers who left
      for (const peerUid of Array.from(this.peerConnections.keys())) {
        if (!participants[peerUid]) {
          this.removePeer(peerUid)
        }
      }
    })
  }

  private async createPeerConnection(peerUid: string, isInitiator: boolean): Promise<RTCPeerConnection> {
    const pc = new RTCPeerConnection(this.getConfiguration())

    // Add local tracks
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!)
      })
    }

    // Handle incoming remote stream
    pc.ontrack = (event) => {
      const [remoteStream] = event.streams
      if (remoteStream) {
        this.remoteStreams.set(peerUid, remoteStream)
        this.callbacks?.onRemoteStream?.(peerUid, remoteStream)
      }
    }

    // Handle ICE connection state
    pc.oniceconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.callbacks?.onError?.(peerUid, `Connection ${pc.connectionState}`)
      }
    }

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate) {
        set(ref(db, `rooms/${this.roomId}/signaling/${peerUid}`), {
          type: 'candidate',
          from: this.localUid,
          candidate: event.candidate,
          timestamp: Date.now(),
        })
      }
    }

    this.peerConnections.set(peerUid, pc)

    if (isInitiator) {
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)

      set(ref(db, `rooms/${this.roomId}/signaling/${peerUid}`), {
        type: 'offer',
        from: this.localUid,
        sdp: offer.sdp,
        timestamp: Date.now(),
      })
    }

    return pc
  }

  private async handleOffer(peerUid: string, offer: RTCSessionDescriptionInit): Promise<void> {
    let pc = this.peerConnections.get(peerUid)
    if (!pc) {
      pc = await this.createPeerConnection(peerUid, false)
    }

    // Only accept an offer if we are not already stable with a pending negotiation.
    // If stable and we are the answerer (larger uid), set remote and answer.
    if (pc.signalingState === 'stable') {
      await pc.setRemoteDescription(offer)
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      set(ref(db, `rooms/${this.roomId}/signaling/${peerUid}`), {
        type: 'answer',
        from: this.localUid,
        sdp: answer.sdp,
        timestamp: Date.now(),
      })
    } else if (pc.signalingState === 'have-remote-offer') {
      // Already answering; ignore duplicate
      return
    } else {
      // Robust: roll back local description if we were the initiator receiving an offer
      try {
        await pc.setRemoteDescription(offer)
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        set(ref(db, `rooms/${this.roomId}/signaling/${peerUid}`), {
          type: 'answer',
          from: this.localUid,
          sdp: answer.sdp,
          timestamp: Date.now(),
        })
      } catch {
        // Ignore negotiation conflicts; deterministic initiator should prevent these
      }
    }
  }

  private async handleAnswer(peerUid: string, answer: RTCSessionDescriptionInit): Promise<void> {
    const pc = this.peerConnections.get(peerUid)
    if (!pc) return
    if (pc.signalingState === 'stable') {
      // Answer arrived but we are stable (e.g. duplicate or late). Ignore safely.
      return
    }
    try {
      await pc.setRemoteDescription(answer)
    } catch {
      // Ignore if already set / out of order
    }
  }

  private async handleCandidate(peerUid: string, candidate: RTCIceCandidateInit): Promise<void> {
    const pc = this.peerConnections.get(peerUid)
    if (pc) {
      await pc.addIceCandidate(candidate)
    }
  }

  async muteAudio(muted: boolean): Promise<void> {
    if (!this.localStream) return
    const audioTrack = this.localStream.getAudioTracks()[0]
    if (audioTrack) audioTrack.enabled = !muted
  }

  async toggleVideo(enabled: boolean): Promise<void> {
    if (!this.localStream) return
    const videoTrack = this.localStream.getVideoTracks()[0]
    if (videoTrack) videoTrack.enabled = enabled
  }

  async switchCamera(): Promise<void> {
    if (!this.localStream) return
    const videoTrack = this.localStream.getVideoTracks()[0]
    if (!videoTrack) return

    const currentSettings = videoTrack.getSettings()
    const facingMode = currentSettings.facingMode
    const newFacingMode = facingMode === 'user' ? 'environment' : 'user'

    const newStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { exact: newFacingMode } },
      audio: false,
    })

    const newVideoTrack = newStream.getVideoTracks()[0]
    if (!newVideoTrack) return

    // Replace track on all peer connections
    for (const pc of this.peerConnections.values()) {
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video')
      if (sender) {
        await sender.replaceTrack(newVideoTrack)
      }
    }

    // Update local stream
    const audioTrack = this.localStream.getAudioTracks()[0]
    this.localStream = new MediaStream([newVideoTrack, ...(audioTrack ? [audioTrack] : [])])

    this.callbacks?.onRemoteStream?.('local', this.localStream)
  }

  getRemoteStream(uid: string): MediaStream | undefined {
    return this.remoteStreams.get(uid)
  }

  getRemoteStreams(): [string, MediaStream][] {
    return Array.from(this.remoteStreams.entries())
  }

  getLocalStream(): MediaStream | null {
    return this.localStream
  }

  async leaveCall(): Promise<void> {
    // Close all peer connections
    for (const [uid, pc] of this.peerConnections) {
      pc.close()
      this.callbacks?.onPeerLeft?.(uid)
    }
    this.peerConnections.clear()
    this.remoteStreams.clear()

    // Stop local tracks
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => track.stop())
      this.localStream = null
    }

    // Clean up signaling
    if (this.roomId) {
      try {
        set(ref(db, `rooms/${this.roomId}/signaling/${this.localUid}`), null)
      } catch {
        // Ignore cleanup errors
      }
    }

    this.roomId = ''
    this.localUid = ''
  }

  removePeer(uid: string): void {
    const pc = this.peerConnections.get(uid)
    if (pc) {
      pc.close()
      this.peerConnections.delete(uid)
    }
    this.remoteStreams.delete(uid)
    this.callbacks?.onPeerLeft?.(uid)
  }
}

export const webrtcService = new WebRTCService()
