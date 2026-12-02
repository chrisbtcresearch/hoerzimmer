import { SPEEDS } from '@/lib/time'
import type { Progress } from '@/lib/types'

const PROGRESS_PREFIX = 'hoerzimmer:v1:progress:'
const SPEED_KEY = 'hoerzimmer:v1:speed'

export function readProgress(bookId: string): Progress | null {
  try {
    const raw = localStorage.getItem(PROGRESS_PREFIX + bookId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Progress>
    if (typeof parsed.chapterIndex !== 'number' || typeof parsed.time !== 'number') return null
    return {
      chapterIndex: parsed.chapterIndex,
      time: parsed.time,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    }
  } catch {
    return null
  }
}

export function writeProgress(bookId: string, progress: Progress): void {
  localStorage.setItem(PROGRESS_PREFIX + bookId, JSON.stringify(progress))
}

export function readSpeed(): number {
  const value = Number(localStorage.getItem(SPEED_KEY))
  return SPEEDS.some((speed) => speed === value) ? value : 1
}

export function writeSpeed(speed: number): void {
  localStorage.setItem(SPEED_KEY, String(speed))
}
