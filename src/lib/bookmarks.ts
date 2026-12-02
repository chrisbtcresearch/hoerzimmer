import { useCallback, useEffect, useRef, useState } from 'react'
import { cueIndexAt } from '@/lib/cues'
import { formatClock } from '@/lib/time'
import type { Chapter } from '@/lib/types'

const BOOKMARKS_PREFIX = 'hoerzimmer:v1:bookmarks:'

export type Bookmark = {
  id: string
  bookId: string
  chapterIndex: number
  time: number
  label: string
  note: string
  createdAt: number
}

export type NewBookmark = {
  chapterIndex: number
  time: number
  label: string
  note: string
}

function compareBookmarks(a: Bookmark, b: Bookmark): number {
  if (a.chapterIndex !== b.chapterIndex) return a.chapterIndex - b.chapterIndex
  if (a.time !== b.time) return a.time - b.time
  return a.createdAt - b.createdAt
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function isBookmark(value: unknown, bookId: string): value is Bookmark {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<Bookmark>
  if (typeof item.bookId === 'string' && item.bookId !== bookId) return false
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.chapterIndex === 'number' &&
    Number.isInteger(item.chapterIndex) &&
    item.chapterIndex >= 0 &&
    typeof item.time === 'number' &&
    Number.isFinite(item.time) &&
    item.time >= 0 &&
    typeof item.label === 'string'
  )
}

export function bookmarkKey(bookId: string): string {
  return BOOKMARKS_PREFIX + bookId
}

export function defaultBookmarkLabel(chapter: Chapter | undefined, time: number): string {
  const title = chapter?.title.trim() || 'Kapitel'
  const stamp = formatClock(time)
  const cues = chapter?.cues ?? []
  const index = cueIndexAt(cues, time)
  const sentence = index >= 0 ? cues[index]?.text.trim() : ''
  return sentence ? `${sentence} · ${title} · ${stamp}` : `${title} · ${stamp}`
}

export function readBookmarks(bookId: string): Bookmark[] {
  try {
    const raw = localStorage.getItem(bookmarkKey(bookId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => isBookmark(item, bookId))
      .map((item) => ({
        id: item.id,
        bookId,
        chapterIndex: item.chapterIndex,
        time: item.time,
        label: item.label,
        note: typeof item.note === 'string' ? item.note : '',
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
      }))
      .sort(compareBookmarks)
  } catch {
    return []
  }
}

export function writeBookmarks(bookId: string, bookmarks: Bookmark[]): boolean {
  try {
    localStorage.setItem(bookmarkKey(bookId), JSON.stringify(bookmarks))
    return true
  } catch {
    return false
  }
}

export function useBookmarks(bookId: string) {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(() => readBookmarks(bookId))
  const [storageError, setStorageError] = useState('')
  const [trackedBookId, setTrackedBookId] = useState(bookId)
  const bookmarksRef = useRef(bookmarks)

  if (trackedBookId !== bookId) {
    setTrackedBookId(bookId)
    setBookmarks(readBookmarks(bookId))
    setStorageError('')
  }

  const visible = trackedBookId === bookId ? bookmarks : readBookmarks(bookId)

  useEffect(() => {
    bookmarksRef.current = visible
  }, [visible])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== bookmarkKey(bookId)) return
      const next = readBookmarks(bookId)
      bookmarksRef.current = next
      setBookmarks(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [bookId])

  const commit = useCallback(
    (next: Bookmark[]) => {
      const sorted = [...next].sort(compareBookmarks)
      if (!writeBookmarks(bookId, sorted)) {
        setStorageError('Die Lesezeichen lassen sich auf diesem Gerät gerade nicht speichern.')
        return false
      }
      bookmarksRef.current = sorted
      setStorageError('')
      setBookmarks(sorted)
      return true
    },
    [bookId],
  )

  const add = useCallback(
    (input: NewBookmark) => {
      const bookmark: Bookmark = {
        id: createId(),
        bookId,
        chapterIndex: input.chapterIndex,
        time: input.time,
        label: input.label,
        note: input.note.trim(),
        createdAt: Date.now(),
      }
      return commit([...bookmarksRef.current, bookmark])
    },
    [bookId, commit],
  )

  const updateNote = useCallback(
    (id: string, note: string) =>
      commit(bookmarksRef.current.map((item) => (item.id === id ? { ...item, note: note.trim() } : item))),
    [commit],
  )

  const remove = useCallback(
    (id: string) => commit(bookmarksRef.current.filter((item) => item.id !== id)),
    [commit],
  )

  return { bookmarks: visible, storageError, add, updateNote, remove }
}

export type BookmarkStore = ReturnType<typeof useBookmarks>
