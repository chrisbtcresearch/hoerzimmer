import { Bookmark, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { cueIndexAt } from '@/lib/cues'
import { defaultBookmarkLabel, type Bookmark as SavedBookmark, type BookmarkStore } from '@/lib/bookmarks'
import { formatClock } from '@/lib/time'
import type { Book } from '@/lib/types'

type Draft = {
  chapterIndex: number
  time: number
  label: string
  note: string
}

const NOTE_LIMIT = 200

export function Bookmarks({
  book,
  chapterIndex,
  time,
  store,
  onPlayAt,
}: {
  book: Book
  chapterIndex: number
  time: number
  store: BookmarkStore
  onPlayAt: (chapterIndex: number, time: number) => void
}) {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const count = store.bookmarks.length

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 2500)
    return () => window.clearTimeout(timer)
  }, [notice])

  const beginAdd = () => {
    const chapter = book.chapters[chapterIndex]
    setDraft({
      chapterIndex,
      time,
      label: defaultBookmarkLabel(chapter, time),
      note: '',
    })
  }

  const saveDraft = () => {
    if (!draft) return
    const chapter = book.chapters[draft.chapterIndex]
    const cueIndex = cueIndexAt(chapter?.cues ?? [], draft.time)
    const saved = store.add({
      chapterIndex: draft.chapterIndex,
      time: draft.time,
      label: draft.label,
      note: draft.note.slice(0, NOTE_LIMIT),
      ...(cueIndex >= 0 ? { cueIndex } : {}),
    })
    if (!saved) return
    setDraft(null)
    setNotice('Lesezeichen gespeichert.')
  }

  return (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <Button variant="outline" className="h-12 min-h-12 flex-1" onClick={beginAdd}>
          <Bookmark className="h-4 w-4 fill-current" />
          Lesezeichen setzen
        </Button>
        <Button
          variant="ghost"
          className="h-12 min-h-12 px-3"
          onClick={() => setListOpen(true)}
          aria-label={count === 1 ? '1 Lesezeichen anzeigen' : `${count} Lesezeichen anzeigen`}
        >
          Liste{count > 0 ? ` ${count}` : ''}
        </Button>
      </div>
      <p
        className={`text-center text-xs text-muted-foreground ${notice || store.storageError ? 'mt-1' : 'sr-only'}`}
        role="status"
        aria-live="polite"
      >
        {notice || store.storageError}
      </p>

      <Dialog open={draft !== null} onOpenChange={(open) => { if (!open) setDraft(null) }}>
        <DialogContent aria-describedby="lesezeichen-setzen-hinweis">
          {draft ? (
            <div className="px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
              <DialogTitle>Lesezeichen</DialogTitle>
              <DialogDescription id="lesezeichen-setzen-hinweis" className="mt-1">
                {chapterTitle(book, draft.chapterIndex)} · {formatClock(draft.time)}
              </DialogDescription>
              <p className="mt-4 text-sm leading-relaxed">{draft.label}</p>
              <label className="mt-4 block text-sm font-medium" htmlFor="bookmark-note">
                Notiz
              </label>
              <textarea
                id="bookmark-note"
                value={draft.note}
                maxLength={NOTE_LIMIT}
                rows={3}
                enterKeyHint="done"
                autoComplete="off"
                placeholder="Kurze Notiz (optional)"
                className="mt-2 w-full resize-none rounded-2xl border border-input bg-background px-3 py-3 text-base leading-snug text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onChange={(event) => setDraft({ ...draft, note: event.target.value })}
              />
              <Button className="mt-4 h-12 w-full" onClick={saveDraft}>
                Sichern
              </Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent aria-describedby="lesezeichen-liste-hinweis">
          <div className="px-5 pt-5 pb-2">
            <DialogTitle>Lesezeichen</DialogTitle>
            <DialogDescription id="lesezeichen-liste-hinweis" className="mt-1">
              {book.title}
            </DialogDescription>
          </div>
          {count === 0 ? (
            <p className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-sm text-muted-foreground">
              Noch keine Lesezeichen in diesem Buch.
            </p>
          ) : (
            <ul className="max-h-[55dvh] overflow-y-auto px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {store.bookmarks.map((bookmark) => (
                <BookmarkRow
                  key={bookmark.id}
                  book={book}
                  bookmark={bookmark}
                  onPlay={() => {
                    onPlayAt(bookmark.chapterIndex, bookmark.time)
                    setListOpen(false)
                  }}
                  onUpdateNote={(note) => store.updateNote(bookmark.id, note)}
                  onRemove={() => store.remove(bookmark.id)}
                />
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}

function chapterTitle(book: Book, chapterIndex: number): string {
  return book.chapters[chapterIndex]?.title ?? `Kapitel ${chapterIndex + 1}`
}

function BookmarkRow({
  book,
  bookmark,
  onPlay,
  onUpdateNote,
  onRemove,
}: {
  book: Book
  bookmark: SavedBookmark
  onPlay: () => void
  onUpdateNote: (note: string) => boolean
  onRemove: () => boolean
}) {
  const [editing, setEditing] = useState(false)
  const [note, setNote] = useState(bookmark.note)
  const [confirming, setConfirming] = useState(false)
  const [shift, setShift] = useState(0)
  const shiftRef = useRef(0)
  const drag = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null)
  const text = bookmark.note.trim() ? bookmark.note : bookmark.label

  const moveRow = (value: number) => {
    shiftRef.current = value
    setShift(value)
  }

  const onTouchStart = (event: TouchEvent<HTMLLIElement>) => {
    if (editing) return
    const touch = event.changedTouches[0]
    if (!touch) return
    drag.current = { x: touch.clientX, y: touch.clientY, horizontal: null }
  }

  const onTouchMove = (event: TouchEvent<HTMLLIElement>) => {
    const current = drag.current
    const touch = event.changedTouches[0]
    if (!current || !touch) return
    const dx = touch.clientX - current.x
    const dy = touch.clientY - current.y
    if (current.horizontal === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
      current.horizontal = Math.abs(dx) > Math.abs(dy)
    }
    if (!current.horizontal) return
    moveRow(Math.max(-112, Math.min(0, dx)))
  }

  const onTouchEnd = () => {
    if (drag.current?.horizontal && shiftRef.current <= -64) setConfirming(true)
    drag.current = null
    moveRow(0)
  }

  return (
    <li
      className="overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      <div style={{ transform: shift ? `translateX(${shift}px)` : undefined }}>
        {editing ? (
          <div className="px-3 py-3">
            <label className="text-sm font-medium" htmlFor={`bookmark-note-${bookmark.id}`}>
              Notiz
            </label>
            <textarea
              id={`bookmark-note-${bookmark.id}`}
              value={note}
              maxLength={NOTE_LIMIT}
              rows={3}
              autoComplete="off"
              placeholder="Kurze Notiz (optional)"
              className="mt-2 w-full resize-none rounded-2xl border border-input bg-background px-3 py-3 text-base leading-snug text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onChange={(event) => setNote(event.target.value)}
            />
            <div className="mt-2 flex gap-2">
              <Button
                className="h-12 flex-1"
                onClick={() => {
                  if (onUpdateNote(note.slice(0, NOTE_LIMIT))) setEditing(false)
                }}
              >
                Sichern
              </Button>
              <Button
                variant="ghost"
                className="h-12"
                onClick={() => {
                  setNote(bookmark.note)
                  setEditing(false)
                }}
              >
                Abbrechen
              </Button>
            </div>
          </div>
        ) : confirming ? (
          <div className="px-3 py-3">
            <p className="text-sm">Dieses Lesezeichen entfernen?</p>
            <div className="mt-2 flex gap-2">
              <Button className="h-12 flex-1" onClick={() => onRemove()}>
                Löschen
              </Button>
              <Button variant="ghost" className="h-12" onClick={() => setConfirming(false)}>
                Abbrechen
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex items-stretch gap-1 rounded-2xl">
            <button
              type="button"
              className="min-h-14 flex-1 rounded-2xl px-3 py-3 text-left hover:bg-accent/60"
              onClick={onPlay}
            >
              <p className="line-clamp-2 text-xs text-muted-foreground">
                {chapterTitle(book, bookmark.chapterIndex)} · {formatClock(bookmark.time)}
              </p>
              <p className="mt-1 line-clamp-4 text-sm leading-snug break-words">{text}</p>
            </button>
            <div className="flex shrink-0 items-center">
              <Button
                variant="ghost"
                size="icon"
                className="h-12 w-12"
                aria-label="Notiz bearbeiten"
                onClick={() => {
                  setNote(bookmark.note)
                  setConfirming(false)
                  setEditing(true)
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-12 w-12"
                aria-label="Lesezeichen entfernen"
                onClick={() => setConfirming(true)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>
    </li>
  )
}
