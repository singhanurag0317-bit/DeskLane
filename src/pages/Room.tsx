import { useState, useEffect, useRef } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth'
import { useRoom } from '../context/useRoom'
import { webrtcService } from '../services/webrtcService'
import { get, ref, onValue, set, serverTimestamp } from 'firebase/database'
import { db } from '../lib/firebase'
import Whiteboard from '../components/Whiteboard'
import PairingQR from '../components/PairingQR'
import { pairingService, type SharedPage } from '../services/pairingService'
import Chat from '../components/Chat'
import SharedTimer from '../components/SharedTimer'
import SolveTogether from '../components/SolveTogether'
import { sessionService } from '../services/sessionService'
import { joinRoom, leaveRoom as leaveMembership, setPresenter, lockRoom, unlockRoom, removeParticipant, reapStaleGuests } from '../services/roomService'
import { HEARTBEAT_MS } from '../utils/stability'
import type { Room, RoomParticipant } from '../types'

export default function Room() {
  const { user } = useAuth()
  const { currentRoom: contextRoom, setCurrentRoom, participants, setParticipants, isHost, setIsHost, setIsPresenter } = useRoom()
  const { roomId } = useParams()
  const [loadedRoomId,setLoadedRoomId]=useState<string|null>(null)
  const currentRoom=loadedRoomId===roomId&&contextRoom?.roomId===roomId?contextRoom:null
  const location = useLocation()
  const inviteCode = (location.state as { inviteCode?: string } | null)?.inviteCode
  const navigate = useNavigate()

  const [lobby, setLobby] = useState(true)
  const [roomStatus, setRoomStatus] = useState<Room['status']>('active')
  const [presenterId, setPresenterId] = useState('')
  const [copied, setCopied] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null)
  const [audioMuted, setAudioMuted] = useState(true)
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({})
  const [connectionStates, setConnectionStates] = useState<Record<string, string>>({})
  const [videoOn, setVideoOn] = useState(false)
  const [callError, setCallError] = useState<string | null>(null)
  const [roomError, setRoomError] = useState<string | null>(null)
  const [showPairing, setShowPairing] = useState(false)
  const [pairingCode, setPairingCode] = useState('')
  const [sharedPages, setSharedPages] = useState<SharedPage[]>([])
  const [showSaveModal, setShowSaveModal] = useState(false)
  const [savingMaterials, setSavingMaterials] = useState<string[]>([])
  const [saving,setSaving]=useState(false)
  const localVideoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    if (!roomId || !user) return
    let cancelled = false
    let cleanups: (() => void)[] = []
    const membershipLost=()=>{
      if(cancelled)return
      setRoomError('You are no longer a member of this room.')
      setLoadedRoomId(null)
      setCurrentRoom(null)
      void webrtcService.leaveCall()
    }
    const loadRoom = async () => {
      try {
        const joined = await joinRoom(roomId, user.uid, user.displayName || 'Anonymous', inviteCode)
        if (!joined) throw new Error('Unable to join. Check your invite code, room availability, and capacity.')
        const snapshot = await get(ref(db, `rooms/${roomId}`))
        if (!snapshot.exists()) throw new Error('Room not found.')
        const data = snapshot.val() as Room
        if (data.status === 'closed') throw new Error('This room has ended.')
        if (cancelled) return
        setCurrentRoom(data)
        setLoadedRoomId(roomId)
        setRoomStatus(data.status)
        setIsHost(data.hostId === user.uid)
        setIsPresenter(data.currentPresenterId === user.uid)
        setPresenterId(data.currentPresenterId)
        cleanups = [
          onValue(ref(db,`rooms/${roomId}/participants/${user.uid}`),snap=>{if(!snap.exists())membershipLost()},membershipLost),
          onValue(ref(db, `rooms/${roomId}/participants`), snap => {
            const members = Object.values(snap.val() || {}) as RoomParticipant[]
            setParticipants(members)
            if (!members.some(p => p.uid === user.uid)) membershipLost()
          }, membershipLost),
          onValue(ref(db, `rooms/${roomId}/currentPresenterId`), snap => {
            setPresenterId(snap.val())
            setIsPresenter(snap.val() === user.uid)
          }, () => {}),
          onValue(ref(db, `rooms/${roomId}/status`), snap => setRoomStatus(snap.val()), () => {}),
        ]
      } catch (err) {
        if (!cancelled) setRoomError(err instanceof Error ? err.message : 'Failed to load room.')
      }
    }
    void loadRoom()
    return () => { cancelled = true; cleanups.forEach(fn => fn()) }
  }, [roomId, user, inviteCode, setCurrentRoom, setParticipants, setIsPresenter, setIsHost])

  useEffect(() => {
    if (!roomId || !currentRoom) return

    webrtcService.setCallbacks({
      onRemoteStream: (uid, stream) => setRemoteStreams(prev => ({ ...prev, [uid]: stream })),
      onPeerLeft: uid => {
        setRemoteStreams(prev => { const next = {...prev}; delete next[uid]; return next })
        setConnectionStates(prev => { const next = {...prev}; delete next[uid]; return next })
      },
      onConnection: (uid, state) => setConnectionStates(prev => ({...prev,[uid]:state})),
      onError: (_uid: string | null, error: string) => {
        setCallError(error)
        setTimeout(() => setCallError(null), 5000)
      },
    })

    // Listen for shared pages from paired phones
    const unsubscribe = pairingService.listenForSharedPages(
      currentRoom.roomId,
      (pages) => {
        setSharedPages(pages)
      }
    )

    return () => {
      unsubscribe()
      void webrtcService.leaveCall()
    }
  }, [roomId, currentRoom])

  useEffect(()=>{
    if(!currentRoom||!user||roomStatus==='closed')return
    const path=ref(db,`rooms/${currentRoom.roomId}/participants/${user.uid}/lastSeenAt`)
    let connected=false,offset=0,reaping=false
    const pulse=()=>{if(connected)void set(path,serverTimestamp()).catch(()=>{})}
    const stopConnected=onValue(ref(db,'.info/connected'),s=>{connected=s.val()===true;pulse()})
    const stopClock=onValue(ref(db,'.info/serverTimeOffset'),s=>{offset=s.val()||0})
    const heartbeat=setInterval(()=>{
      pulse()
      if(connected&&isHost&&!reaping){
        reaping=true
        void reapStaleGuests(currentRoom.roomId,user.uid,Date.now()+offset).catch(()=>{}).finally(()=>{reaping=false})
      }
    },HEARTBEAT_MS)
    return()=>{clearInterval(heartbeat);stopConnected();stopClock()}
  },[currentRoom,user,isHost,roomStatus])

  const joinLobby = async () => {
    try {
      const stream = await webrtcService.initLocalMedia({ video: {width:{ideal:640},height:{ideal:360},frameRate:{ideal:15,max:20}}, audio: true })
      setLocalStream(stream)
      setVideoOn(true)
      setAudioMuted(false)
    } catch (err: unknown) {
      setCallError(err instanceof Error ? err.message : 'Camera/mic access failed')
    }
  }

  const enterRoom = async () => {
    if (!currentRoom || !user) return

    try {
      const stream = localStream ?? new MediaStream()
      setLocalStream(stream)
      await webrtcService.joinCall(currentRoom.roomId, user.uid, stream)
      await webrtcService.muteAudio(!stream.getAudioTracks().some(t=>t.enabled))
      await webrtcService.toggleVideo(stream.getVideoTracks().some(t=>t.enabled))
      setLobby(false)
    } catch (err: unknown) {
      setCallError(err instanceof Error ? err.message : 'Failed to enter call')
    }
  }

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream
      void localVideoRef.current.play().catch(() => {})
    }
  }, [localStream, lobby])

  const leaveRoom = async () => {
    if (!currentRoom || !user || leaving) return
    setLeaving(true)
    try {
      await webrtcService.leaveCall()
      await leaveMembership(currentRoom.roomId, user.uid)
      setCurrentRoom(null)
      navigate('/')
    } catch (err) {
      setCallError(err instanceof Error ? err.message : 'Unable to leave room.')
    } finally { setLeaving(false) }
  }

  const runHostAction = async (action: () => Promise<void>) => {
    try { await action() } catch (err) { setCallError(err instanceof Error ? err.message : 'Room action failed.') }
  }


  const handleMute = async () => {
    const newMuted = !audioMuted
    try {
      await webrtcService.muteAudio(newMuted)
      setAudioMuted(newMuted)
      setLocalStream(webrtcService.getLocalStream())
    } catch(err) {setCallError(err instanceof Error?err.message:'Microphone unavailable')}
  }
  const handleVideo = async () => {
    const newVideo = !videoOn
    try {
      await webrtcService.toggleVideo(newVideo)
      setVideoOn(newVideo)
      setLocalStream(webrtcService.getLocalStream())
    } catch(err) {setCallError(err instanceof Error?err.message:'Camera unavailable')}
  }

  const handlePairPhone = async () => {
    if (!currentRoom || !user) return
    try {
      const code = await pairingService.generatePairingCode(currentRoom.roomId,user.uid)
      setPairingCode(code)
      setShowPairing(true)
    } catch (err: unknown) {
      setCallError(err instanceof Error ? err.message : 'Failed to generate pairing code')
    }
  }

  const handleSaveSession = async (selectedMaterials: string[]) => {
    if (!currentRoom || !user || saving) return
    setSaving(true)
    try {
      await sessionService.saveSession(currentRoom.roomId, selectedMaterials, user.uid)
      setShowSaveModal(false);setSavingMaterials([])
      await leaveRoom()
    } catch(err) {setCallError(err instanceof Error?err.message:'Unable to save session')}
    finally{setSaving(false)}
  }

  const handleLeaveWithSave = () => {
    if (!currentRoom) return
    const materials = sharedPages.map((p) => p.id)
    if (materials.length > 0) {
      setSavingMaterials(materials)
      setShowSaveModal(true)
    } else {
      leaveRoom()
    }
  }

  if (!currentRoom) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          {roomError ? <>
            <p role="alert" className="text-red-600 mb-4">{roomError}</p>
            <button onClick={() => navigate('/')} className="px-4 py-2 rounded bg-blue-600 text-white">Back to dashboard</button>
          </> : <>
            <div className="animate-spin h-12 w-12 border-4 border-blue-600 border-t-transparent rounded-full mb-4" />
            <p className="text-gray-500 dark:text-gray-400">Entering room...</p>
          </>}
        </div>
      </div>
    )
  }

  const muteIcon = audioMuted ? '🔇' : '🎙️'
  const videoIcon = videoOn ? '📹' : '🚫'

  return (
    <div className="min-h-screen bg-gray-900 text-white flex flex-col">
      <header className="bg-gray-800 border-b border-gray-700 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h1 className="text-lg font-bold">{currentRoom.name}</h1>
          <span className="text-xs bg-green-600 px-2 py-1 rounded text-white">
            {roomStatus === 'active' ? 'Live' : roomStatus === 'locked' ? 'Locked' : 'Closed'}
          </span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isHost && <button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(currentRoom.inviteCode); setCopied(true) }
            catch { setCopied(false) }
          }} className="px-3 py-2 rounded border border-gray-600" aria-label="Copy invite code">
            Invite: <span data-testid="invite-code">{currentRoom.inviteCode}</span> {copied ? 'Copied!' : 'Copy'}
          </button>}
          {isHost && roomStatus !== 'closed' && <button onClick={() => void runHostAction(() =>
            roomStatus === 'locked' ? unlockRoom(currentRoom.roomId) : lockRoom(currentRoom.roomId)
          )} className="px-3 py-2 rounded border border-gray-600">{roomStatus === 'locked' ? 'Unlock room' : 'Lock room'}</button>}
          <button
            onClick={handleMute} disabled={lobby} aria-label={audioMuted ? "Unmute microphone" : "Mute microphone"}
            className={`p-2 rounded-lg hover:bg-gray-700 ${audioMuted ? 'text-red-400' : 'text-gray-300'}`}
          >
            {muteIcon}
          </button>
          <button
            onClick={handleVideo} disabled={lobby} aria-label={videoOn ? "Turn camera off" : "Turn camera on"}
            className={`p-2 rounded-lg hover:bg-gray-700 ${videoOn ? 'text-green-400' : 'text-gray-300'}`}
          >
            {videoIcon}
          </button>
          <button
            onClick={handlePairPhone}
            className="text-blue-400 hover:text-blue-300 px-4 py-2 rounded-lg hover:bg-gray-700 font-medium"
          >
            📱 Pair Phone
          </button>
          <button
            onClick={handleLeaveWithSave} disabled={leaving}
            className="text-red-400 hover:text-red-300 px-4 py-2 rounded-lg hover:bg-gray-700 font-medium"
          >
            Leave
          </button>
        </div>
      </header>

      {callError && <p role="alert" className="bg-red-900 px-4 py-2">{callError}</p>}
      {roomStatus === 'closed' && <p role="status" className="bg-gray-800 px-4 py-2">This room has ended. You can leave.</p>}
      <div className="bg-gray-800 px-4 py-2 flex flex-wrap gap-2" aria-label="Room participants">
        <span>{participants.length}/6 participants</span>
        {participants.map(p => <div key={p.uid} className="flex gap-1 border rounded px-2">
          <span>{p.displayName} {p.uid === presenterId ? '(Presenter)' : ''}</span>
          {isHost && p.uid !== user?.uid && <>
            <button onClick={() => void runHostAction(() => setPresenter(currentRoom.roomId, p.uid))}>Make presenter</button>
            <button onClick={() => void runHostAction(() => removeParticipant(currentRoom.roomId, p.uid))}>Remove</button>
          </>}
        </div>)}
      </div>
      {sharedPages.length>0&&<section className="flex items-center gap-2 overflow-x-auto bg-gray-800 p-2" aria-label="Shared notebook pages">
        {sharedPages.map(page=><button key={page.id} disabled={presenterId!==user?.uid} onClick={()=>void runHostAction(()=>set(ref(db,`rooms/${currentRoom.roomId}/boardState/activePage`),page.id))} aria-label={`Open notebook page ${page.id}`}>
          <img src={page.url} alt={`Shared page ${page.id}`} className="w-20 h-24 object-contain bg-white rounded border"/>
        </button>)}
        {presenterId===user?.uid&&<button onClick={()=>void runHostAction(()=>set(ref(db,`rooms/${currentRoom.roomId}/boardState/activePage`),'plain'))}>Blank whiteboard</button>}
      </section>}
      {lobby ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6">
          <div className="max-w-2xl w-full bg-gray-800 rounded-xl shadow-2xl p-8 text-center border border-gray-700">
            <h2 className="text-2xl font-bold mb-2">Check Your Devices</h2>
            <p className="text-gray-400 mb-8">Make sure your camera and microphone are ready before joining.</p>

            <div className="mb-8">
              <h3 className="text-lg font-semibold mb-4">Your Preview</h3>
              <div className="w-64 h-48 bg-black rounded-lg overflow-hidden relative mx-auto mb-4">
                {localStream ? (
                  <video
                    ref={localVideoRef}
                    data-testid="local-video"
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-500">
                    No camera access
                  </div>
                )}
              </div>
              <div className="flex justify-center gap-4">
                <button
                  onClick={joinLobby}
                  disabled={!!localStream}
                  className="px-6 py-3 bg-gray-600 hover:bg-gray-500 rounded-lg font-medium disabled:opacity-50"
                >
                  {localStream ? 'Devices Ready' : 'Start Camera'}
                </button>
              </div>
            </div>

            <div className="space-y-3 text-left">
              <div className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-700">
                <span className="text-sm">Camera</span>
                <span className={`text-xs px-2 py-1 rounded ${localStream ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
                  {localStream ? 'On' : 'Off'}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-900 rounded-lg border border-gray-700">
                <span className="text-sm">Microphone</span>
                <span className={`text-xs px-2 py-1 rounded ${localStream ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
                  {localStream ? 'On' : 'Off'}
                </span>
              </div>
            </div>

            <button
              onClick={enterRoom} disabled={roomStatus === 'closed'}
              className="w-full mt-8 px-8 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-bold text-lg"
            >
              Join Study Room
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-hidden">
          {callError && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-900/90 backdrop-blur text-red-200 px-4 py-2 rounded-lg text-xs border border-red-500/30 z-20">
              {callError}
            </div>
          )}

          <div className="flex h-full">
            {/* Main area: Video grid + Whiteboard */}
            <div className="flex-1 flex flex-col h-full overflow-hidden">
              {localStream && (
                <div className="absolute bottom-6 left-6 w-48 h-36 bg-black rounded-lg overflow-hidden border border-gray-600 z-10 shadow-lg">
                  <video
                    ref={localVideoRef}
                    data-testid="local-video"
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-0 left-0 w-full bg-black/50 px-2 py-1 text-[10px] text-gray-300">
                    You
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {Object.entries(remoteStreams).map(([uid, stream]) => (
                    <div key={uid} className="bg-black rounded-lg overflow-hidden relative group aspect-video">
                      <video
                        id={`remote-video-${uid}`}
                        ref={el => { if(el && el.srcObject!==stream) {el.srcObject=stream; void el.play().catch(()=>{})} }}
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute bottom-0 left-0 w-full bg-black/60 px-2 py-1 text-xs text-gray-300">
                        {participants.find(p=>p.uid===uid)?.displayName || uid} · {connectionStates[uid] || "Connecting"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex-1 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 overflow-hidden">
                <Whiteboard width={1200} height={800} />
              </div>
            </div>

            {/* Right sidebar: Chat + Timer + Solve Together */}
            <div className="w-80 bg-gray-800 border-l border-gray-700 flex flex-col h-full overflow-hidden">
              <div className="p-4 border-b border-gray-700">
                <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-wider">Room Tools</h3>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <SharedTimer roomId={roomId!} isHost={isHost} />
                <SolveTogether roomId={roomId!} isHost={isHost} />
                <div className="border-t border-gray-700 pt-4">
                  <Chat roomId={roomId!} />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pairing Modal */}
      {showPairing && pairingCode && (
        <PairingQR code={pairingCode} onClose={() => setShowPairing(false)} />
      )}

      {/* Save Session Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 text-center max-w-sm w-full border border-gray-200 dark:border-gray-700">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Save Session Materials</h2>
            <p className="text-gray-500 dark:text-gray-400 mb-6">
              Select which shared pages to save for 7-day history:
            </p>
            {callError&&<p role="alert" className="text-red-600">{callError}</p>}
            <div className="space-y-3 mb-6">
              {sharedPages.map((page) => (
                <div key={page.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600">
                  <img
                    src={page.url}
                    alt="page"
                    className="w-12 h-16 object-cover rounded"
                  />
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-gray-700 dark:text-gray-300">
                    <input
                      type="checkbox"
                      checked={savingMaterials.includes(page.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSavingMaterials((prev) => [...prev, page.id])
                        } else {
                          setSavingMaterials((prev) => prev.filter((u) => u !== page.id))
                        }
                      }}
                      className="rounded text-blue-600 focus:ring-blue-500"
                    />
                    Save this page
                  </label>
                </div>
              ))}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setShowSaveModal(false); void leaveRoom() }}
                className="flex-1 py-2 bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg font-medium hover:bg-gray-300 dark:hover:bg-gray-600"
              >
                Discard All
              </button>
              <button
                onClick={() => handleSaveSession(savingMaterials)}
                disabled={saving||savingMaterials.length === 0}
                className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium disabled:opacity-50"
              >
                {saving?'Saving…':'Save Selected'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
