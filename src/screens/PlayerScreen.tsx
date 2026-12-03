import { ChevronLeft, Download, List, Pause, Play, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bookmarks } from '@/components/Bookmarks'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Transcript } from '@/components/Transcript'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { migrateBookmarksToCues, useBookmarks } from '@/lib/bookmarks'
import { useLibrary } from '@/lib/library'
import { useOfflineLibrary } from '@/lib/offline'
import { usePlayback } from '@/lib/playback'
import { formatClock, formatLength, formatSize, formatSpeed, positionSeconds, SPEEDS } from '@/lib/time'
import type { Book } from '@/lib/types'

export function PlayerScreen() {
  const { bookId } = useParams()
  const { status, data, reload } = useLibrary()
  const book = data?.books.find((item) => item.id === bookId)

  if (status === 'loading') {
    return (
      <main className="mx-auto min-h-dvh max-w-2xl px-5 pt-16">
        <p className="text-muted-foreground">Die Aufnahme wird geladen …</p>
      </main>
    )
  }

  if (status === 'error') {
    return (
      <main className="mx-auto min-h-dvh max-w-2xl px-5 pt-16">
        <p>Die Bibliothek ließ sich nicht laden.</p>
        <Button className="mt-4" onClick={reload}>
          Erneut versuchen
        </Button>
      </main>
    )
  }

  if (!book) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-2xl flex-col px-5 pt-10">
        <Link to="/" className="text-sm text-muted-foreground">
          Zur Bibliothek
        </Link>
        <h1 className="font-display mt-6 text-3xl">Dieses Buch ist nicht in der Bibliothek.</h1>
      </main>
    )
  }

  return <Player book={book} />
}

function Player({ book }: { book: Book }) {
  const playback = usePlayback(book)
  const bookmarks = useBookmarks(book.id)
  const savedBookmarks = bookmarks.bookmarks
  const replaceBookmarks = bookmarks.replace
  const offline = useOfflineLibrary([book])

  useEffect(() => {
    const next = migrateBookmarksToCues(book, savedBookmarks)
    if (next) replaceBookmarks(next)
  }, [book, savedBookmarks, replaceBookmarks])
  const [chaptersOpen, setChaptersOpen] = useState(false)
  const [dragValue, setDragValue] = useState<number | null>(null)
  const shownTime = dragValue ?? playback.currentTime
  const chapter = playback.chapter
  const place = positionSeconds(book, {
    chapterIndex: playback.chapterIndex,
    time: playback.currentTime,
    updatedAt: 0,
  })
  const saved = offline.downloaded.has(book.id)
  const busy = offline.busyId === book.id

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-border bg-background/85 px-3 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <Button variant="ghost" size="icon" asChild>
          <Link to="/" aria-label="Zur Bibliothek">
            <ChevronLeft className="h-5 w-5" />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 py-3">
          <p className="truncate text-sm font-medium">{book.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {book.author}
            {book.language === 'en' ? ' · Englisch' : ''} · Kapitel {playback.chapterIndex + 1} von {book.chapters.length}
          </p>
        </div>
        <ThemeToggle />
      </header>

      <article className="flex-1 px-5 pt-6 pb-8" lang={book.language}>
        <p className="text-xs tracking-[0.16em] text-muted-foreground uppercase">
          Im Buch {formatClock(place)} von {formatLength(book.duration)}
        </p>
        {chapter ? (
          <Transcript
            chapter={chapter}
            time={shownTime}
            marks={bookmarks.bookmarks.filter((item) => item.chapterIndex === chapter.index).map((item) => item.time)}
            onSeek={playback.playFrom}
          />
        ) : null}

        {book.quellenpruefung.trim() ? (
        <details className="mt-10 rounded-3xl border border-border bg-card">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Quellenprüfung
          </summary>
          <div className="px-4 pb-4 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {book.quellenpruefung.replace(/^\s*Quellenprüfung\.?\s*\n/, '').trim()}
          </div>
        </details>
        ) : null}
      </article>

      <div className="sticky bottom-0 z-20 border-t border-border bg-background/92 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-md">
        {playback.error ? (
          <div className="mb-3 flex items-start justify-between gap-3 text-sm">
            <p>{playback.error}</p>
            <Button size="sm" variant="secondary" onClick={playback.retry}>
              Nochmal
            </Button>
          </div>
        ) : null}
        {offline.message ? <p className="mb-3 text-sm">{offline.message}</p> : null}

        <p className="mb-1 text-center text-xs text-muted-foreground">Im Kapitel</p>
        <div className="flex items-center gap-3">
          <span className="w-11 text-xs tabular-nums text-muted-foreground">{formatClock(shownTime)}</span>
          <Slider
            min={0}
            max={Math.max(playback.duration, 0.1)}
            step={0.1}
            value={[Math.min(shownTime, Math.max(playback.duration, 0.1))]}
            onValueChange={([value]) => setDragValue(value ?? 0)}
            onValueCommit={([value]) => {
              setDragValue(null)
              playback.seek(value ?? 0)
            }}
          />
          <span className="w-11 text-right text-xs tabular-nums text-muted-foreground">
            {formatClock(playback.duration)}
          </span>
        </div>

        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] items-center">
          <div className="flex justify-end">
            <Button variant="ghost" className="h-12 px-3" onClick={() => playback.skip(-15)} aria-label="15 Sekunden zurück">
              −15s
            </Button>
          </div>
          <Button
            size="icon"
            className="h-16 w-16"
            onClick={playback.toggle}
            aria-label={playback.playing ? 'Pause' : 'Wiedergabe'}
            aria-pressed={playback.playing}
          >
            {playback.playing ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7 translate-x-0.5" />}
          </Button>
          <div className="flex justify-start">
            <Button variant="ghost" className="h-12 px-3" onClick={() => playback.skip(30)} aria-label="30 Sekunden vor">
              +30s
            </Button>
          </div>
        </div>

        <Bookmarks
          book={book}
          chapterIndex={playback.chapterIndex}
          time={shownTime}
          store={bookmarks}
          onPlayAt={playback.playAt}
        />

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <Dialog open={chaptersOpen} onOpenChange={setChaptersOpen}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm">
                <List className="h-4 w-4" />
                Kapitel
              </Button>
            </DialogTrigger>
            <DialogContent aria-describedby="kapitel-hinweis">
              <div className="px-5 pt-5 pb-2">
                <DialogTitle>Kapitel</DialogTitle>
                <DialogDescription id="kapitel-hinweis" className="mt-1">
                  {book.title}
                </DialogDescription>
              </div>
              <ul className="max-h-[55dvh] overflow-y-auto px-2 pb-4">
                {book.chapters.map((item) => {
                  const active = item.index === playback.chapterIndex
                  return (
                    <li key={item.index}>
                      <button
                        type="button"
                        className={`flex w-full items-baseline gap-3 rounded-2xl px-3 py-3 text-left ${active ? 'bg-accent' : 'hover:bg-accent/60'}`}
                        onClick={() => {
                          playback.goToChapter(item.index)
                          setChaptersOpen(false)
                        }}
                      >
                        <span className="w-6 text-xs text-muted-foreground tabular-nums">{item.index + 1}</span>
                        <span className="flex-1 text-sm">{item.title}</span>
                        <span className="text-xs text-muted-foreground tabular-nums">{formatClock(item.duration)}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </DialogContent>
          </Dialog>

          <div className="flex flex-wrap gap-1" role="group" aria-label="Geschwindigkeit">
            {SPEEDS.map((value) => (
              <Button
                key={value}
                size="sm"
                variant={playback.speed === value ? 'default' : 'ghost'}
                aria-pressed={playback.speed === value}
                onClick={() => playback.setSpeed(value)}
              >
                {formatSpeed(value)}
              </Button>
            ))}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between gap-3 pb-1">
          <p className="text-xs text-muted-foreground">
            {saved ? 'Auf dem Gerät' : `Offline laden, ${formatSize(book.duration)}`}
            {busy && offline.progress ? ` · ${offline.progress.done} von ${offline.progress.total}` : ''}
          </p>
          {saved ? (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => void offline.remove(book)}>
              <Trash2 className="h-4 w-4" />
              Entfernen
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => void offline.download(book)}>
              <Download className="h-4 w-4" />
              {busy ? 'Lädt' : 'Herunterladen'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
