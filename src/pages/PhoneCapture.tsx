import { useState, useEffect, useRef } from 'react'
import { ref, set } from 'firebase/database'
import { db } from '../lib/firebase'
import { storage } from '../lib/firebase'
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage'
import { pairingService } from '../services/pairingService'

export default function PhoneCapture() {
  const [roomId, setRoomId] = useState('')
  const [code, setCode] = useState('')
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search)
    const codeParam = urlParams.get('code')
    if (codeParam) {
      setCode(codeParam)
    }
  }, [])

  useEffect(() => {
    if (!code) return
    const validate = async () => {
      try {
        const pairing = await pairingService.validatePairingCode(code)
        if (!pairing) {
          setError('Invalid or expired pairing code')
          return
        }
        setRoomId(pairing.roomId)
      } catch {
        setError('Failed to validate pairing code')
      }
    }
    validate()
  }, [code])

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true })
      setCameraStream(stream)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setCapturing(true)
    } catch {
      setError('Camera access denied. Please allow camera permission.')
    }
  }

  const capturePhoto = async () => {
    if (!cameraStream || !canvasRef.current || !roomId) return

    const video = videoRef.current
    if (!video) return

    // Wait for the video element to report real dimensions (metadata loaded)
    if (!video.videoWidth || !video.videoHeight) {
      setError('Camera not ready. Please wait a moment and try again.')
      return
    }

    const canvas = canvasRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, 0, 0)

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.9)
    })
    if (!blob) return

    try {
      const id = crypto.randomUUID()
      const fileStorageRef = storageRef(storage, `rooms/${roomId}/uploads/${id}.jpg`)
      await uploadBytes(fileStorageRef, blob)
      const url = await getDownloadURL(fileStorageRef)

      await set(ref(db, `rooms/${roomId}/sharedPages/${id}`), {
        id,
        roomId,
        url,
        uploadedBy: 'phone',
        uploadedAt: Date.now(),
        perspectiveCorrected: false,
      })
      // Mark the pairing code used so it cannot be reused
      await pairingService.markCodeUsed(code)
    } catch {
      setError('Failed to upload photo')
    }
  }

  if (!code || !roomId) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-4">
        <div className="text-center">
          <div className="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full mb-4 mx-auto" />
          <p className="text-gray-500 dark:text-gray-400">Validating pairing code...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-900 p-4">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4 text-center">Pair Device</h1>
      {error && <p className="text-red-500 text-center mb-4">{error}</p>}
      {!capturing && !cameraStream && (
        <div className="flex justify-center">
          <button
            onClick={startCamera}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium"
          >
            Start Camera
          </button>
        </div>
      )}
      {capturing && cameraStream && (
        <div className="max-w-2xl mx-auto">
          <video
            ref={videoRef}
            autoPlay
            muted
            className="w-full max-w-md rounded-lg mb-4 border border-gray-300"
          />
          <div className="flex justify-center gap-4">
            <button
              onClick={capturePhoto}
              className="px-6 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg font-medium"
            >
              Capture & Upload
            </button>
            <button
              onClick={() => setCapturing(false)}
              className="px-6 py-2 bg-gray-300 hover:bg-gray-400 text-gray-900 rounded-lg font-medium"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <canvas ref={canvasRef} className="hidden" />
    </div>
  )
}
