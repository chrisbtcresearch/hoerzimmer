import { useEffect, useRef, useState } from 'react'
import { audioUrl, withBase } from '@/lib/offline'
import { readProgress, readSpeed, writeProgress, writeSpeed } from '@/lib/progress'
import type { Book } from '@/lib/types'

type Load = (index: number, time: number, shouldPlay: boolean) => void

function sameSource(audio: HTMLAudioElement, src: string): boolean {
  if (!audio.src || audio.src === window.location.href) return false
  try {
    return new URL(audio.src).pathname === new URL(src).pathname
  } catch {
    return false
  }
}

export function usePlayback(book: Book) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const pendingRef = useRef<{ time: number; shouldPlay: boolean } | null>(null)
  const chapterRef = useRef(0)
  const speedRef = useRef(readSpeed())
  const bookRef = useRef(book)
  const playingRef = useRef(false)
  const switchingRef = useRef(false)
  const disposedRef = useRef(false)
  const lastSaveRef = useRef(0)
  const loadRef = useRef<Load>(() => {})
  const skipRef = useRef<(delta: number) => void>(() => {})

  const [chapterIndex, setChapterIndex] = useState(0)
  const [currentTime, setCurrentTime] = useState(0)
  const [mediaDuration, setMediaDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeedState] = useState(readSpeed)
  const [error, setError] = useState<string | null>(null)

  const persist = () => {
    const audio = audioRef.current
    writeProgress(bookRef.current.id, {
      chapterIndex: chapterRef.current,
      time: audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      updatedAt: Date.now(),
    })
  }

  useEffect(() => {
    bookRef.current = book
    loadRef.current = (index, time, shouldPlay) => {
    const current = bookRef.current
    const clamped = Math.max(0, Math.min(current.chapters.length - 1, index))
    const chapter = current.chapters[clamped]
    if (!chapter) return
    chapterRef.current = clamped
    setChapterIndex(clamped)
    setCurrentTime(time)
    setError(null)
    const audio = audioRef.current
    if (!audio) return
    audio.playbackRate = speedRef.current
    const src = audioUrl(chapter.audio)
    pendingRef.current = { time, shouldPlay }
    if (!sameSource(audio, src)) {
      switchingRef.current = shouldPlay
      audio.src = src
      if (shouldPlay) {
        void audio.play().catch((playError: unknown) => {
          switchingRef.current = false
          playingRef.current = false
          setPlaying(false)
          if (playError instanceof DOMException && playError.name === 'AbortError') return
          if (playError instanceof DOMException && playError.name === 'NotAllowedError') {
            setError('Tippe auf Play, damit die Wiedergabe starten kann.')
            return
          }
          setError(
            'Dieses Kapitel lässt sich gerade nicht abspielen. Wenn du offline bist, lade das Buch zuerst auf das Gerät.',
          )
        })
      }
      return
    }
    if (audio.readyState >= 1) {
      const cap = Number.isFinite(audio.duration) ? audio.duration : chapter.duration
      audio.currentTime = Math.min(Math.max(0, time), Math.max(0, cap - 0.15))
      setCurrentTime(audio.currentTime)
      pendingRef.current = null
    }
    if (shouldPlay) {
      void audio.play().catch((playError: unknown) => {
        if (playError instanceof DOMException && playError.name === 'AbortError') return
        playingRef.current = false
        setPlaying(false)
      })
    } else {
      audio.pause()
    }
  }

  skipRef.current = (delta) => {
    const current = bookRef.current
    let index = chapterRef.current
    let time = (audioRef.current?.currentTime ?? 0) + delta
    while (time < 0 && index > 0) {
      index -= 1
      time += current.chapters[index]?.duration ?? 0
    }
    while (index < current.chapters.length - 1 && time >= (current.chapters[index]?.duration ?? 0)) {
      time -= current.chapters[index]?.duration ?? 0
      index += 1
    }
    const cap = current.chapters[index]?.duration ?? 0
    time = Math.max(0, Math.min(time, Math.max(0, cap - 0.1)))
    loadRef.current(index, time, playingRef.current)
    }
  }, [book])

  useEffect(() => {
    disposedRef.current = false
    const audio = new Audio()
    audio.preload = 'auto'
    audioRef.current = audio
    audio.playbackRate = speedRef.current

    const publishPosition = () => {
      if (!('mediaSession' in navigator) || !Number.isFinite(audio.duration) || audio.duration <= 0) return
      try {
        navigator.mediaSession.setPositionState({
          duration: audio.duration,
          playbackRate: audio.playbackRate || 1,
          position: Math.min(audio.currentTime, audio.duration),
        })
      } catch {
        // Some browsers reject a position that lands past the duration.
      }
    }

    const onMeta = () => {
      setMediaDuration(Number.isFinite(audio.duration) ? audio.duration : 0)
      const pending = pendingRef.current
      if (!pending) return
      const cap = Number.isFinite(audio.duration) ? audio.duration : pending.time
      audio.currentTime = Math.min(Math.max(0, pending.time), Math.max(0, cap - 0.15))
      setCurrentTime(audio.currentTime)
      pendingRef.current = null
      publishPosition()
    }
    const onTime = () => {
      setCurrentTime(audio.currentTime)
      const now = Date.now()
      if (now - lastSaveRef.current > 2000) {
        lastSaveRef.current = now
        writeProgress(bookRef.current.id, {
          chapterIndex: chapterRef.current,
          time: audio.currentTime,
          updatedAt: now,
        })
        publishPosition()
      }
    }
    const onPlay = () => {
      switchingRef.current = false
      playingRef.current = true
      setPlaying(true)
      setError(null)
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing'
    }
    const onPause = () => {
      if (disposedRef.current || switchingRef.current) return
      playingRef.current = false
      setPlaying(false)
      if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused'
      writeProgress(bookRef.current.id, {
        chapterIndex: chapterRef.current,
        time: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        updatedAt: Date.now(),
      })
    }
    const onEnded = () => {
      const current = bookRef.current
      if (chapterRef.current < current.chapters.length - 1) {
        loadRef.current(chapterRef.current + 1, 0, true)
        return
      }
      playingRef.current = false
      setPlaying(false)
      writeProgress(current.id, {
        chapterIndex: chapterRef.current,
        time: audio.duration || current.chapters[chapterRef.current]?.duration || 0,
        updatedAt: Date.now(),
      })
    }
    const onError = () => {
      if (disposedRef.current) return
      if (!audio.src || audio.src === window.location.href) return
      setError(
        'Dieses Kapitel lässt sich gerade nicht abspielen. Wenn du offline bist, lade das Buch zuerst auf das Gerät.',
      )
      playingRef.current = false
      setPlaying(false)
    }

    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)

    const saved = readProgress(book.id)
    const index = saved ? Math.min(Math.max(0, saved.chapterIndex), book.chapters.length - 1) : 0
    const time = saved && saved.chapterIndex === index ? saved.time : 0
    loadRef.current(index, time, false)

    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        writeProgress(bookRef.current.id, {
          chapterIndex: chapterRef.current,
          time: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
          updatedAt: Date.now(),
        })
      }
    }
    window.addEventListener('pagehide', onHide)
    document.addEventListener('visibilitychange', onHide)

    return () => {
      disposedRef.current = true
      writeProgress(bookRef.current.id, {
        chapterIndex: chapterRef.current,
        time: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        updatedAt: Date.now(),
      })
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
      window.removeEventListener('pagehide', onHide)
      document.removeEventListener('visibilitychange', onHide)
      audioRef.current = null
    }
  }, [book.id, book.chapters.length])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const chapter = book.chapters[chapterIndex]
    if (!chapter) return
    const origin = window.location.origin
    navigator.mediaSession.metadata = new MediaMetadata({
      title: chapter.title,
      artist: book.author,
      album: book.title,
      artwork: [
        { src: new URL(withBase('/icons/icon-192.png'), origin).href, sizes: '192x192', type: 'image/png' },
        { src: new URL(withBase('/icons/icon-512.png'), origin).href, sizes: '512x512', type: 'image/png' },
      ],
    })
    const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try {
        navigator.mediaSession.setActionHandler(action, handler)
      } catch {
        // iOS only implements some of the actions.
      }
    }
    bind('play', () => loadRef.current(chapterRef.current, audioRef.current?.currentTime ?? 0, true))
    bind('pause', () => audioRef.current?.pause())
    bind('seekbackward', (details) => skipRef.current(-(details.seekOffset || 15)))
    bind('seekforward', (details) => skipRef.current(details.seekOffset || 30))
    bind('previoustrack', () => loadRef.current(Math.max(0, chapterRef.current - 1), 0, true))
    bind('nexttrack', () => loadRef.current(chapterRef.current + 1, 0, true))
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
  }, [book, chapterIndex, playing])

  const chapter = book.chapters[chapterIndex]
  const duration = mediaDuration || chapter?.duration || 0

  return {
    chapterIndex,
    chapter,
    currentTime,
    duration,
    playing,
    speed,
    error,
    toggle: () => {
      const audio = audioRef.current
      if (!audio) return
      if (playingRef.current) audio.pause()
      else loadRef.current(chapterRef.current, audio.currentTime || 0, true)
    },
    skip: (delta: number) => skipRef.current(delta),
    seek: (time: number) => loadRef.current(chapterRef.current, time, playingRef.current),
    playFrom: (time: number) => loadRef.current(chapterRef.current, time, true),
    goToChapter: (index: number) => loadRef.current(index, 0, true),
    playAt: (index: number, time: number) => loadRef.current(index, time, true),
    setSpeed: (next: number) => {
      speedRef.current = next
      setSpeedState(next)
      writeSpeed(next)
      if (audioRef.current) audioRef.current.playbackRate = next
    },
    retry: () => loadRef.current(chapterRef.current, audioRef.current?.currentTime ?? 0, true),
    flush: persist,
  }
}
