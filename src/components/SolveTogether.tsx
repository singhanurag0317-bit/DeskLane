import { useState, useEffect, useMemo } from 'react'
import { ref, onValue, set, push } from 'firebase/database'
import { db } from '../lib/firebase'
import { useAuth } from '../context/AuthContext'

interface SolveTogetherProps {
  roomId: string
  isHost: boolean
}

interface Submission {
  id: string
  uid: string
  displayName: string
  answer: string
  answerType: 'text' | 'image'
  submittedAt: number
}

export default function SolveTogether({ roomId, isHost }: SolveTogetherProps) {
  const { user } = useAuth()
  const [roundActive, setRoundActive] = useState(false)
  const [timeLeft, setTimeLeft] = useState(0)
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [answer, setAnswer] = useState('')
  const [answerType, setAnswerType] = useState<'text' | 'image'>('text')
  const [revealed, setRevealed] = useState(false)

  const roundRef = useMemo(() => ref(db, `rooms/${roomId}/solveTogether`), [roomId])
  const submissionsRef = useMemo(
    () => ref(db, `rooms/${roomId}/solveTogether/submissions`),
    [roomId]
  )

  useEffect(() => {
    const unsubscribeRound = onValue(roundRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) return
      setRoundActive(data.active || false)
      setTimeLeft(data.timeLeft || 0)
      setRevealed(data.revealed || false)
    })

    const unsubscribeSubmissions = onValue(submissionsRef, (snapshot) => {
      const data = snapshot.val()
      if (!data) {
        setSubmissions([])
        return
      }
      const subs: Submission[] = Object.entries(data).map(([id, val]) => {
        const v = val as Record<string, unknown>
        return {
          id,
          uid: v.uid as string,
          displayName: v.displayName as string,
          answer: v.answer as string,
          answerType: v.answerType as 'text' | 'image',
          submittedAt: v.submittedAt as number,
        }
      })
      setSubmissions(subs)
    })

    return () => {
      unsubscribeRound()
      unsubscribeSubmissions()
    }
  }, [roundRef, submissionsRef])

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>
    if (roundActive && timeLeft > 0) {
      interval = setInterval(() => {
        set(roundRef, { active: true, timeLeft: timeLeft - 1, revealed })
      }, 1000)
    }
    return () => clearInterval(interval)
  }, [roundActive, timeLeft, revealed, roundRef])

  const startRound = async (minutes: number) => {
    await set(roundRef, {
      active: true,
      timeLeft: minutes * 60,
      revealed: false,
      startedAt: Date.now(),
    })
    setRevealed(false)
  }

  const submitAnswer = async () => {
    if (!answer.trim() || !user) return
    await push(submissionsRef, {
      uid: user.uid,
      displayName: user.displayName || 'Anonymous',
      answer,
      answerType,
      submittedAt: Date.now(),
    })
    setAnswer('')
  }

  const revealAnswers = async () => {
    if (!isHost) return
    await set(roundRef, { active: false, timeLeft: 0, revealed: true })
    setRevealed(true)
  }

  const minutes = Math.floor(timeLeft / 60)
  const seconds = timeLeft % 60

  if (!roundActive && !revealed) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">Solve Together</h3>
        <p className="text-gray-500 dark:text-gray-400 mb-4">
          Start a timed question round. Everyone works independently and submits their answer.
        </p>
        {isHost && (
          <button
            onClick={() => startRound(10)}
            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg font-medium"
          >
            Start Round (10 min)
          </button>
        )}
      </div>
    )
  }

  if (revealed) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">Solutions Revealed</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {submissions.map((sub) => (
            <div
              key={sub.id}
              className="bg-gray-50 dark:bg-gray-700 p-4 rounded-lg border border-gray-100 dark:border-gray-600"
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  {sub.displayName}
                </span>
                <span className="text-xs text-gray-500">
                  {new Date(sub.submittedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <div className="text-sm text-gray-900 dark:text-white whitespace-pre-wrap break-words">
                {sub.answer}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">Solve Together</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Timed round — submit your answer
          </p>
        </div>
        <div className="text-2xl font-mono font-bold text-blue-600">
          {minutes.toString().padStart(2, '0')}:{seconds.toString().padStart(2, '0')}
        </div>
      </div>

      <div className="space-y-3">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
          Your Answer
        </label>
        <div className="flex gap-2">
          <button
            onClick={() => setAnswerType('text')}
            className={`px-3 py-2 rounded-lg border ${answerType === 'text' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 dark:border-gray-600 dark:bg-gray-700'} text-sm font-medium`}
          >
            Text
          </button>
          <button
            onClick={() => setAnswerType('image')}
            className={`px-3 py-2 rounded-lg border ${answerType === 'image' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 dark:border-gray-600 dark:bg-gray-700'} text-sm font-medium`}
          >
            Image
          </button>
        </div>
        <textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          rows={3}
          className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 dark:bg-gray-700 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder="Type your answer or describe your solution..."
        />
        <button
          onClick={submitAnswer}
          disabled={!answer.trim()}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-2 rounded-lg font-medium disabled:opacity-50"
        >
          Submit Answer
        </button>
      </div>

      <div className="mt-4 pt-4 border-t border-gray-100 dark:border-gray-600">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {submissions.length} submission{submissions.length !== 1 ? 's' : ''} so far
        </span>
        {isHost && (
          <button
            onClick={revealAnswers}
            className="ml-4 text-sm font-medium text-green-600 hover:underline"
          >
            Reveal All Answers
          </button>
        )}
      </div>
    </div>
  )
}
