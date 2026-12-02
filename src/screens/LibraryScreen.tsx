import { Check, Download, Headphones } from 'lucide-react'
import { Link } from 'react-router-dom'
import { InstallHint } from '@/components/InstallHint'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useLibrary } from '@/lib/library'
import { useOfflineLibrary } from '@/lib/offline'
import { readProgress } from '@/lib/progress'
import { formatClock, formatLength, formatSize, listenedRatio, positionSeconds } from '@/lib/time'
import type { Book, Progress as ListenProgress } from '@/lib/types'

export function LibraryScreen() {
  const { status, data, reload } = useLibrary()
  const books = data?.books ?? []
  const offline = useOfflineLibrary(books)

  const resume = books
    .map((book) => ({ book, progress: readProgress(book.id) }))
    .filter((item): item is { book: Book; progress: ListenProgress } => {
      if (!item.progress) return false
      const heard = positionSeconds(item.book, item.progress)
      return heard > 1 && listenedRatio(item.book, item.progress) < 0.98
    })
    .sort((a, b) => b.progress.updatedAt - a.progress.updatedAt)[0]

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-16">
      <header className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs tracking-[0.22em] text-muted-foreground uppercase">Zum Hören</p>
          <h1 className="font-display mt-1 text-4xl tracking-tight sm:text-5xl">Hörzimmer</h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Zusammenfassungen, gelesen von einer Stimme. Lade ein Buch auf das Gerät, dann läuft es auch ohne Netz.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <div className="mt-6">
        <InstallHint />
      </div>

      {offline.message ? (
        <p className="mt-4 rounded-2xl border border-border bg-card px-4 py-3 text-sm" role="status">
          {offline.message}
        </p>
      ) : null}

      {status === 'loading' ? <LibrarySkeleton /> : null}
      {status === 'error' ? (
        <div className="mt-10 rounded-3xl border border-border bg-card px-5 py-8">
          <p className="font-display text-2xl">Die Bibliothek ließ sich nicht laden.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Prüfe die Verbindung. Wenn du die Seite schon einmal geöffnet hast, sollte sie danach auch offline da sein.
          </p>
          <Button className="mt-5" onClick={reload}>
            Erneut versuchen
          </Button>
        </div>
      ) : null}

      {status === 'ready' && books.length === 0 ? (
        <p className="mt-10 text-muted-foreground">Noch keine Zusammenfassungen in dieser Bibliothek.</p>
      ) : null}

      {resume ? (
        <Link
          to={`/buch/${resume.book.id}`}
          className="mt-6 block rounded-3xl border border-primary/40 bg-card px-5 py-4 transition-colors hover:bg-accent"
        >
          <p className="text-xs tracking-[0.16em] text-primary uppercase">Weiterhören</p>
          <p className="font-display mt-1 text-2xl tracking-tight">{resume.book.title}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            bei {formatClock(positionSeconds(resume.book, resume.progress))} von {formatLength(resume.book.duration)}
          </p>
        </Link>
      ) : null}

      <ul className="mt-6 grid gap-3 sm:grid-cols-2">
        {books.map((book) => (
          <li key={book.id}>
            <BookCard
              book={book}
              downloaded={offline.downloaded.has(book.id)}
              busy={offline.busyId === book.id}
              progressLabel={
                offline.busyId === book.id && offline.progress
                  ? `${offline.progress.done} von ${offline.progress.total}`
                  : null
              }
              onDownload={() => void offline.download(book)}
              onRemove={() => void offline.remove(book)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function BookCard({
  book,
  downloaded,
  busy,
  progressLabel,
  onDownload,
  onRemove,
}: {
  book: Book
  downloaded: boolean
  busy: boolean
  progressLabel: string | null
  onDownload: () => void
  onRemove: () => void
}) {
  const progress = readProgress(book.id)
  const heard = positionSeconds(book, progress)
  const ratio = listenedRatio(book, progress)
  const status =
    ratio >= 0.98 ? 'Gehört' : heard > 1 ? `Weiter bei ${formatClock(heard)}` : 'Noch nicht begonnen'

  return (
    <article className="flex h-full flex-col rounded-3xl border border-border bg-card p-4">
      <Link to={`/buch/${book.id}`} className="block min-h-11 flex-1 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <div className="flex items-center gap-2 text-xs tracking-[0.14em] text-muted-foreground uppercase">
          <Headphones className="h-3.5 w-3.5" aria-hidden />
          <span>{formatLength(book.duration)}</span>
          {book.language === 'en' ? <span>Englisch</span> : null}
          {downloaded ? <span>Auf dem Gerät</span> : null}
        </div>
        <h2 className="font-display mt-3 text-2xl leading-tight tracking-tight">{book.title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{book.author}</p>
        <p className="mt-4 text-sm">{status}</p>
        {heard > 1 ? (
          <Progress className="mt-2" value={Math.max(2, Math.round(ratio * 100))} aria-label="Fortschritt" />
        ) : (
          <div className="mt-3 h-1" />
        )}
      </Link>
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{downloaded ? 'Bereit ohne Netz' : formatSize(book.duration)}</p>
        <Button
          variant={downloaded ? 'secondary' : 'outline'}
          size="sm"
          disabled={busy}
          onClick={downloaded ? onRemove : onDownload}
        >
          {downloaded ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
          {busy ? (progressLabel ?? 'Lädt') : downloaded ? 'Entfernen' : 'Herunterladen'}
        </Button>
      </div>
    </article>
  )
}

function LibrarySkeleton() {
  return (
    <div className="mt-8 grid gap-3 sm:grid-cols-2" aria-hidden>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className="h-44 animate-pulse rounded-3xl bg-card" />
      ))}
    </div>
  )
}
