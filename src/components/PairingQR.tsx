import { QRCodeSVG } from 'qrcode.react'

interface PairingQRProps {
  code: string
  onClose: () => void
}

export default function PairingQR({ code, onClose }: PairingQRProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-8 text-center max-w-sm w-full border border-gray-200 dark:border-gray-700">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-white"
        >
          ✕
        </button>
        <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Pair Your Phone</h2>
        <p className="text-gray-500 dark:text-gray-400 text-sm mb-6">
          Scan this QR code with your phone to pair it as a notebook camera.
        </p>

        <div className="bg-white p-4 rounded-lg mb-6 shadow-md inline-block">
          <QRCodeSVG
            value={`${window.location.origin}/phone-capture?code=${encodeURIComponent(code)}`}
            size={200}
            level="H"
            style={{ width: '200px', height: '200px' }}
          />
        </div>

        <div className="mb-6">
          <div className="text-xs font-mono text-gray-400 mb-1">Single-use pairing link</div>
          <div className="bg-gray-100 dark:bg-gray-700 px-3 py-2 rounded text-lg font-bold text-center text-blue-600 border border-blue-200 dark:border-blue-500">
            <a data-testid="pairing-link" href={`${window.location.origin}/phone-capture?code=${encodeURIComponent(code)}`} target="_blank" rel="noreferrer">Open phone capture link</a>
          </div>
        </div>

        <p className="text-xs text-gray-500 dark:text-gray-400">
          Code expires in 10 minutes. Sign in on your phone. Camera access requires a reachable HTTPS site.
        </p>
      </div>
    </div>
  )
}
