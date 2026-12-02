import type { Book, Progress } from '@/lib/types'

export const SPEEDS = [0.8, 1, 1.25, 1.5, 2] as const

export function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0
  const whole = Math.floor(seconds)
  const hours = Math.floor(whole / 3600)
  const minutes = Math.floor((whole % 3600) / 60)
  const secs = whole % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

export function formatLength(seconds: number): string {
  const minutes = Math.round(seconds / 60)
  if (minutes < 1) return 'unter 1 Min.'
  if (minutes < 60) return `${minutes} Min.`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} Std. ${rest} Min.` : `${hours} Std.`
}

export function formatSize(seconds: number): string {
  const megabytes = (seconds * 6000) / (1024 * 1024)
  if (megabytes < 0.1) return 'unter 1 MB'
  const digits = megabytes < 10 ? 1 : 0
  return `etwa ${megabytes.toFixed(digits).replace('.', ',')} MB`
}

export function formatSpeed(speed: number): string {
  return `${speed.toLocaleString('de-DE')}×`
}

export function positionSeconds(book: Book, progress: Progress | null): number {
  if (!progress) return 0
  const index = Math.min(Math.max(progress.chapterIndex, 0), book.chapters.length)
  let total = 0
  for (let i = 0; i < index; i += 1) total += book.chapters[i]?.duration ?? 0
  return total + Math.max(0, progress.time)
}

export function listenedRatio(book: Book, progress: Progress | null): number {
  if (!progress || book.duration <= 0) return 0
  return Math.min(1, positionSeconds(book, progress) / book.duration)
}
