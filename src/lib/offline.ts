import { useCallback, useEffect, useRef, useState } from 'react'
import type { Book } from '@/lib/types'

export const AUDIO_CACHE = 'book-audio-v2'

/** Prefix a root-absolute asset path with the Vite base (`/hoerzimmer/`). */
export function withBase(path: string): string {
  if (/^https?:\/\//.test(path)) return path
  const suffix = path.replace(/^\//, '')
  return `${import.meta.env.BASE_URL}${suffix}`
}

export function audioUrl(path: string): string {
  return new URL(withBase(path), window.location.origin).href
}

export async function downloadedIds(books: Book[]): Promise<Set<string>> {
  if (!('caches' in window)) return new Set()
  const cache = await caches.open(AUDIO_CACHE)
  const keys = await cache.keys()
  const have = new Set(keys.map((request) => new URL(request.url).pathname))
  const ids = new Set<string>()
  for (const book of books) {
    if (
      book.chapters.length > 0 &&
      book.chapters.every((chapter) => have.has(new URL(audioUrl(chapter.audio)).pathname))
    ) {
      ids.add(book.id)
    }
  }
  return ids
}

export async function downloadBook(
  book: Book,
  onProgress: (done: number, total: number) => void,
): Promise<void> {
  if (!('caches' in window)) throw new Error('unsupported')
  const cache = await caches.open(AUDIO_CACHE)
  const total = book.chapters.length
  let done = 0
  for (const chapter of book.chapters) {
    const url = audioUrl(chapter.audio)
    const existing = await cache.match(url)
    if (!existing) {
      const response = await fetch(url, { headers: { 'X-Hoerzimmer-Download': '1' } })
      if (!response.ok) throw new Error('network')
      const buffer = await response.arrayBuffer()
      if (buffer.byteLength < 500) throw new Error('network')
      const headers = new Headers()
      headers.set('Content-Type', 'audio/mpeg')
      headers.set('Content-Length', String(buffer.byteLength))
      headers.set('Accept-Ranges', 'bytes')
      try {
        await cache.put(url, new Response(buffer, { status: 200, statusText: 'OK', headers }))
      } catch (error) {
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
          throw new Error('quota')
        }
        throw error
      }
    }
    done += 1
    onProgress(done, total)
  }
}

export async function removeDownload(book: Book): Promise<void> {
  if (!('caches' in window)) return
  const cache = await caches.open(AUDIO_CACHE)
  await Promise.all(book.chapters.map((chapter) => cache.delete(audioUrl(chapter.audio))))
}

export function useOfflineLibrary(books: Book[]) {
  const booksRef = useRef(books)
  const bookKey = books.map((book) => `${book.id}:${book.chapters.length}`).join('|')
  useEffect(() => {
    booksRef.current = books
  }, [books])
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set())
  const [busyId, setBusyId] = useState<string | null>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setDownloaded(await downloadedIds(booksRef.current))
  }, [])

  useEffect(() => {
    let cancelled = false
    downloadedIds(booksRef.current).then((ids) => {
      if (!cancelled) setDownloaded(ids)
    })
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        downloadedIds(booksRef.current).then((ids) => {
          if (!cancelled) setDownloaded(ids)
        })
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [bookKey])

  async function download(book: Book) {
    if (busyId) return
    setBusyId(book.id)
    setMessage(null)
    setProgress({ done: 0, total: book.chapters.length })
    try {
      await downloadBook(book, (done, total) => setProgress({ done, total }))
      await refresh()
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      setMessage(
        code === 'quota'
          ? 'Der Speicher auf diesem Gerät reicht nicht. Entferne ein anderes Buch. iOS kann gespeicherte Audiodaten außerdem von sich aus löschen, wenn der Platz knapp wird.'
          : code === 'unsupported'
            ? 'Dieser Browser kann Bücher nicht für später speichern.'
            : 'Das Buch konnte nicht vollständig geladen werden. Prüfe die Verbindung und versuche es erneut.',
      )
    } finally {
      setBusyId(null)
      setProgress(null)
    }
  }

  async function remove(book: Book) {
    if (busyId) return
    setBusyId(book.id)
    setMessage(null)
    try {
      await removeDownload(book)
      await refresh()
    } finally {
      setBusyId(null)
    }
  }

  return {
    downloaded,
    busyId,
    progress,
    message,
    download,
    remove,
    clearMessage: () => setMessage(null),
  }
}
