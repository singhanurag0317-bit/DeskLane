import { useEffect, useRef, useCallback, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useRoom } from '../context/RoomContext'
import { whiteboardService } from '../services/whiteboardService'
import type { Stroke } from '../types'

interface WhiteboardProps {
  width?: number
  height?: number
}

export default function Whiteboard({ width = 1200, height = 800 }: WhiteboardProps) {
  const { user } = useAuth()
  const { currentRoom, isPresenter, setIsPresenter } = useRoom()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [background, setBackground] = useState<'white' | 'dark' | 'dotted'>('white')
  const [isDrawing, setIsDrawing] = useState(false)
  const [tool, setTool] = useState<'pen' | 'eraser' | 'shape' | 'text'>('pen')
  const [color, setColor] = useState('#000000')
  const [lineWidth, setLineWidth] = useState(3)

  const drawStroke = useCallback((ctx: CanvasRenderingContext2D, stroke: Stroke) => {
    ctx.save()
    ctx.strokeStyle = stroke.color
    ctx.lineWidth = stroke.width
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    if (stroke.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out'
    }

    ctx.beginPath()
    ctx.moveTo(stroke.x, stroke.y)

    // For simplicity, draw a dot for single-point strokes
    ctx.lineTo(stroke.x + 0.1, stroke.y + 0.1)
    ctx.stroke()

    ctx.restore()
  }, [])

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Draw background based on theme
    if (background === 'dark') {
      ctx.fillStyle = '#1f2937'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
    } else if (background === 'dotted') {
      ctx.fillStyle = '#f9fafb'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.strokeStyle = '#e5e7eb'
      ctx.lineWidth = 1
      for (let x = 0; x < canvas.width; x += 40) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, canvas.height)
        ctx.stroke()
      }
      for (let y = 0; y < canvas.height; y += 40) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(canvas.width, y)
        ctx.stroke()
      }
    }

    strokes.forEach((stroke) => drawStroke(ctx, stroke))
  }, [strokes, background, drawStroke])

  useEffect(() => {
    if (!currentRoom) return

    whiteboardService.init(currentRoom.roomId, {
      onStrokeReceived: (stroke) => {
        setStrokes((prev) => [...prev, stroke])
      },
      onBoardCleared: () => {
        setStrokes([])
      },
      onBackgroundChanged: (bg: string) => {
        setBackground(bg as 'white' | 'dark' | 'dotted')
      },
      onPresenterChanged: (presenterId: string) => {
        setIsPresenter(presenterId === user?.uid)
      },
    })

    return () => {
      whiteboardService.destroy()
    }
  }, [currentRoom, user?.uid, setIsPresenter])

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isPresenter) return
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      setIsDrawing(true)

      const stroke: Omit<Stroke, 'id' | 'timestamp'> = {
        x,
        y,
        color,
        width: lineWidth,
        tool,
      }
      whiteboardService.sendStroke(stroke)
      setStrokes((prev) => [...prev, { ...stroke, id: 'temp', timestamp: Date.now() }])
    },
    [isPresenter, color, lineWidth, tool]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (!isDrawing || !isPresenter) return
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top

      const stroke: Omit<Stroke, 'id' | 'timestamp'> = {
        x,
        y,
        color,
        width: lineWidth,
        tool,
      }
      whiteboardService.sendStroke(stroke)
      setStrokes((prev) => [...prev, { ...stroke, id: 'temp', timestamp: Date.now() }])
    },
    [isDrawing, isPresenter, color, lineWidth, tool]
  )

  const handleMouseUp = useCallback(() => {
    setIsDrawing(false)
    // Clean up temp strokes
    setStrokes((prev) => prev.filter((s) => s.id !== 'temp'))
  }, [])

  useEffect(() => {
    redraw()
  }, [redraw])

  if (!currentRoom) {
    return <div className="flex h-full items-center justify-center text-gray-400">Loading board...</div>
  }

  return (
    <div className="relative flex h-full w-full bg-gray-100 dark:bg-gray-900">
      {/* Toolbar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex gap-2 bg-white dark:bg-gray-800 p-2 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-10">
        <div className="flex items-center gap-2 px-3 py-1 text-xs font-medium text-gray-600 dark:text-gray-300">
          {isPresenter ? 'Presenter' : 'Viewer'} • {background}
        </div>
        <div className="h-6 w-px bg-gray-300 dark:bg-gray-600" />
        <div className="flex gap-1">
          {['pen', 'eraser', 'shape'].map((t) => (
            <button
              key={t}
              onClick={() => setTool(t as 'pen' | 'eraser' | 'shape')}
              className={`w-8 h-8 rounded-full flex items-center justify-center ${
                tool === t ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
              title={t}
            >
              {t === 'pen' ? '✏️' : t === 'eraser' ? '🧹' : '◻️'}
            </button>
          ))}
        </div>
        <div className="h-6 w-px bg-gray-300 dark:bg-gray-600" />
        <div className="flex gap-1">
          {['#000000', '#ef4444', '#3b82f6', '#10b981', '#f59e0b'].map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className={`w-6 h-6 rounded-full border border-gray-300 ${
                color === c ? 'ring-2 ring-blue-500' : ''
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
        <div className="h-6 w-px bg-gray-300 dark:bg-gray-600" />
        <div className="flex items-center gap-1">
          <span className="text-xs text-gray-500">Width</span>
          <input
            type="range"
            min="1"
            max="10"
            value={lineWidth}
            onChange={(e) => setLineWidth(parseInt(e.target.value))}
            className="w-20 accent-blue-600"
          />
        </div>
        {!isPresenter && (
          <span className="px-2 py-1 text-xs bg-blue-600/20 text-blue-400 rounded">
            View-only mode
          </span>
        )}
      </div>

      {/* Canvas */}
      <div className="flex-1 flex items-center justify-center overflow-auto relative">
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="bg-white dark:bg-gray-800 shadow-lg rounded-lg border border-gray-300 dark:border-gray-600 cursor-crosshair"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          style={{
            backgroundImage:
              background === 'dotted'
                ? `linear-gradient(#e5e7eb 1px, transparent 1px), linear-gradient(90deg, #e5e7eb 1px, transparent 1px)`
                : 'none',
            backgroundSize: background === 'dotted' ? '40px 40px' : 'none',
          }}
        />
      </div>

      {/* Background toggle */}
      <div className="absolute bottom-4 right-4 flex gap-1 bg-white dark:bg-gray-800 p-2 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 z-10">
        {['white', 'dark', 'dotted'].map((bg) => (
          <button
            key={bg}
            onClick={() => whiteboardService.setBackground(bg as 'white' | 'dark' | 'dotted')}
            className={`w-8 h-8 rounded-full flex items-center justify-center ${
              background === bg ? 'ring-2 ring-blue-500' : ''
            }`}
            title={bg}
          >
            {bg === 'white' ? '⬜' : bg === 'dark' ? '⬛' : '🔲'}
          </button>
        ))}
      </div>
    </div>
  )
}
