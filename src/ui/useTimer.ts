import { useEffect, useState } from 'react'
import { load, save } from '../profiles/session'

const readSeconds = () => {
  const stored = load('seconds')
  return typeof stored === 'number' && Number.isFinite(stored) && stored >= 0 ? Math.floor(stored) : 0
}

/** Zählt nur, solange gespielt wird und die Seite sichtbar ist. */
export function useTimer(running: boolean) {
  const [seconds, setSeconds] = useState(readSeconds)
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      if (!document.hidden) setSeconds((s) => s + 1)
    }, 1000)
    return () => clearInterval(id)
  }, [running])
  useEffect(() => save('seconds', seconds), [seconds])
  return { seconds, reset: () => setSeconds(0) }
}

export function formatTime(seconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const h = Math.floor(seconds / 3600)
  const m = Math.floor(seconds / 60) % 60
  return h > 0 ? `${h}:${two(m)}:${two(seconds % 60)}` : `${m}:${two(seconds % 60)}`
}
