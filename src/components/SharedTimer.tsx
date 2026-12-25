import { useEffect, useMemo, useState, useCallback } from 'react'
import { ref, onValue, set } from 'firebase/database'
import { db } from '../lib/firebase'

interface SharedTimerProps {
  roomId: string
  isHost: boolean
}

export default function SharedTimer({ roomId, isHost }: SharedTimerProps) {
  const [timeLeft, setTimeLeft] = useState(0)
  const [isRunning, setIsRunning] = useState(false)
  const [mode, setMode] = useState<'pomodoro' | 'break' | 'none'>('none')

  const timerRef = useMemo(() => ref(db, `rooms/${roomId}/timer`), [roomId])

  useEffect(() => {
    const unsubscribe = onValue(timerRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) return
      setTimeLeft(data.timeLeft || 0)
      setIsRunning(data.isRunning || false)
      setMode(data.mode || 'none')
    })
    return unsubscribe
  }, [timerRef])

  const startTimer = useCallback((minutes: number, timerMode: 'pomodoro' | 'break') => {
    set(timerRef, {
      timeLeft: minutes * 60,
      isRunning: true,
      mode: timerMode,
      startedAt: Date.now(),
    })
    setMode(timerMode)
    setIsRunning(true)
  }, [timerRef])

  const pauseTimer = useCallback(() => {
    set(timerRef, { timeLeft, isRunning: false, mode })
  }, [timerRef, timeLeft, mode])

  const resetTimer = useCallback(() => {
    set(timerRef, { timeLeft: 0, isRunning: false, mode: 'none' })
    setMode('none')
    setTimeLeft(0)
  }, [timerRef])

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>
    if (isRunning && timeLeft > 0) {
      interval = setInterval(() => {
        set(timerRef, { timeLeft: timeLeft - 1, isRunning: true, mode })
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [isRunning, timeLeft, mode, timerRef])

  const minutes = Math.floor(timeLeft / 60)
  const seconds = timeLeft % 60

  return (
    <div className="bg-gray-100 dark:bg-gray-700 rounded-lg p-4 border border-gray-200 dark:border-gray-600">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-gray-600 dark:text-gray-300 capitalize">
          {mode === 'none' ? 'No timer' : mode}
        </span>
        {isHost && mode === 'none' && (
          <div className="flex gap-1">
            <button
              onClick={() => startTimer(25, 'pomodoro')}
              className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              25 min
            </button>
            <button
              onClick={() => startTimer(5, 'break')}
              className="text-xs px-2 py-1 bg-green-600 text-white rounded hover:bg-green-700"
            >
              5 min
            </button>
          </div>
        )}
      </div>
      <div className="text-2xl font-mono font-bold text-gray-900 dark:text-white">
        {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
      </div>
      <div className="flex gap-2 mt-2">
        {isHost && isRunning ? (
          <button
            onClick={pauseTimer}
            className="flex-1 py-2 bg-yellow-600 text-white rounded-lg font-medium text-sm hover:bg-yellow-700"
          >
            Pause
          </button>
        ) : (
          <>
            {isHost && timeLeft > 0 && (
              <button
                onClick={pauseTimer}
                className="flex-1 py-2 bg-yellow-600 text-white rounded-lg font-medium text-sm hover:bg-yellow-700"
              >
                Resume
              </button>
            )}
            {isHost && (
              <button
                onClick={resetTimer}
                className="flex-1 py-2 bg-gray-500 text-white rounded-lg font-medium text-sm hover:bg-gray-600"
              >
                Reset
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
