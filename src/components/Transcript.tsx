import { Bookmark } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { cueIndexAt } from '@/lib/cues'
import type { Chapter } from '@/lib/types'

export function Transcript({
  chapter,
  time,
  marks = [],
  onSeek,
}: {
  chapter: Chapter
  time: number
  marks?: number[]
  onSeek: (time: number) => void
}) {
  const activeRef = useRef<HTMLButtonElement | null>(null)
  const lastChapter = useRef<number | null>(null)
  const lastActive = useRef<string | null>(null)
  const cues = chapter.cues ?? []
  const activeIndex = cueIndexAt(cues, time)
  const active = activeIndex >= 0 ? cues[activeIndex] : undefined
  const activeId = active ? `${chapter.index}:${activeIndex}` : ''

  useEffect(() => {
    if (lastChapter.current !== chapter.index) {
      lastChapter.current = chapter.index
      lastActive.current = activeId
      window.scrollTo({ top: 0 })
      return
    }
    if (!activeId || lastActive.current === activeId) return
    lastActive.current = activeId
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    activeRef.current?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  }, [activeId, chapter.index])

  const marked = new Set<number>()
  for (const mark of marks) {
    const index = cueIndexAt(cues, mark)
    if (index >= 0) marked.add(index)
  }

  const titleCue = cues.find((cue) => cue.paragraph < 0)
  const titleIndex = titleCue ? cues.indexOf(titleCue) : -1
  const titleActive = active?.paragraph === -1
  const titleMarked = titleIndex >= 0 && marked.has(titleIndex)

  return (
    <div className="mt-3">
      <h1 className="font-display text-3xl leading-tight tracking-tight">
        {titleCue ? (
          <button
            type="button"
            ref={titleActive ? activeRef : undefined}
            className={`block w-full rounded-2xl border-0 px-2 py-1 text-left scroll-mt-24 scroll-mb-64 ${
              titleActive ? 'bg-primary/15 ring-1 ring-primary/30' : 'bg-transparent'
            }`}
            aria-current={titleActive ? 'true' : undefined}
            onClick={() => onSeek(titleCue.start)}
          >
            {titleMarked ? <BookmarkMark /> : null}
            {chapter.title}
          </button>
        ) : (
          chapter.title
        )}
      </h1>
      <p className="mt-3 text-xs text-muted-foreground">Tippe einen Satz an, um dort weiterzuhören.</p>
      <div className="reading mt-4 space-y-5">
        {chapter.paragraphs.map((paragraph, index) => {
          const sentences = cues.filter((cue) => cue.paragraph === index)
          if (sentences.length === 0) {
            return <p key={index}>{paragraph}</p>
          }
          return (
            <div key={index} className="space-y-1">
              {sentences.map((cue) => {
                const cueKey = `${cue.paragraph}:${cue.start}:${cue.text.slice(0, 24)}`
                const isActive = active === cue
                const isMarked = marked.has(cues.indexOf(cue))
                return (
                  <button
                    key={cueKey}
                    type="button"
                    ref={isActive ? activeRef : undefined}
                    className={`font-serif block w-full rounded-xl border-0 px-2 py-1.5 text-left text-[1.125rem] leading-[1.72] scroll-mt-24 scroll-mb-64 ${
                      isActive ? 'bg-primary/15 ring-1 ring-primary/30' : 'bg-transparent hover:bg-foreground/5'
                    }`}
                    aria-current={isActive ? 'true' : undefined}
                    onClick={() => onSeek(cue.start)}
                  >
                    {isMarked ? <BookmarkMark /> : null}
                    {cue.text}
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function BookmarkMark() {
  return (
    <>
      <span className="sr-only">Lesezeichen. </span>
      <Bookmark className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px fill-current text-primary align-middle" aria-hidden="true" />
    </>
  )
}
