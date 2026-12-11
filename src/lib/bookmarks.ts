import { useCallback, useEffect, useRef, useState } from 'react'
import { cueIndexAt } from '@/lib/cues'
import { formatClock } from '@/lib/time'
import type { Book, Chapter } from '@/lib/types'

/** Bookmarks aligned to the Snap chapter wording carry this revision. */
export const AUDIO_REV = 3

const BOOKMARKS_PREFIX = 'hoerzimmer:v1:bookmarks:'

export type Bookmark = {
  id: string
  bookId: string
  chapterIndex: number
  time: number
  label: string
  note: string
  createdAt: number
  cueIndex?: number
  audioRev?: number
}

export type NewBookmark = {
  chapterIndex: number
  time: number
  label: string
  note: string
  cueIndex?: number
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
  const title = chapter?.title.trim() || 'Chapter'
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
        ...(typeof item.cueIndex === 'number' && Number.isInteger(item.cueIndex) && item.cueIndex >= 0
          ? { cueIndex: item.cueIndex }
          : {}),
        ...(typeof item.audioRev === 'number' ? { audioRev: item.audioRev } : {}),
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
        setStorageError('Bookmarks can’t be saved on this device right now.')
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
        audioRev: AUDIO_REV,
        ...(typeof input.cueIndex === 'number' ? { cueIndex: input.cueIndex } : {}),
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

  const replace = useCallback((next: Bookmark[]) => commit(next), [commit])

  return { bookmarks: visible, storageError, add, updateNote, remove, replace }
}

function asSnap(text: string): string {
  return text.replace(/\bBlinks\b/g, 'Snaps').replace(/\bBlink\b/g, 'Snap').replace(/\bblinks\b/g, 'snaps').replace(/\bblink\b/g, 'snap')
}

function sentenceFromLabel(label: string): string | null {
  const stampAt = label.lastIndexOf(' · ')
  if (stampAt < 0) return null
  const stamp = label.slice(stampAt + 3)
  if (!/^\d+:\d{2}(?::\d{2})?$/.test(stamp)) return null
  const rest = label.slice(0, stampAt)
  const titleAt = rest.lastIndexOf(' · ')
  if (titleAt <= 0) return null
  return rest.slice(0, titleAt)
}

/** Move a bookmark onto the same sentence after a re-narration, including Blink → Snap. */
export function migrateBookmarksToCues(book: Book, bookmarks: Bookmark[]): Bookmark[] | null {
  let changed = false
  const next = bookmarks.map((bookmark) => {
    if (bookmark.audioRev === AUDIO_REV) return bookmark
    changed = true
    const chapter = book.chapters[bookmark.chapterIndex]
    const cues = chapter?.cues ?? []
    const sentence = sentenceFromLabel(bookmark.label)
    const wanted = sentence ? asSnap(sentence) : ''
    const matches = wanted
      ? cues.map((cue, cueIndex) => ({ cue, cueIndex })).filter((item) => asSnap(item.cue.text) === wanted)
      : []
    if (!chapter || matches.length === 0) return { ...bookmark, audioRev: AUDIO_REV }
    const chosen = matches[0]
    const time = chosen.cue.start
    return {
      ...bookmark,
      time,
      cueIndex: chosen.cueIndex,
      audioRev: AUDIO_REV,
      label: bookmark.note.trim() ? bookmark.label : defaultBookmarkLabel(chapter, time),
    }
  })
  return changed ? next : null
}

export type BookmarkStore = ReturnType<typeof useBookmarks>
