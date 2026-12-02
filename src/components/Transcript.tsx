import { useEffect, useRef } from 'react'
import type { Chapter, Cue } from '@/lib/types'

function cueIndexAt(cues: Cue[], time: number): number {
  if (cues.length === 0) return -1
  let found = 0
  for (let index = 0; index < cues.length; index += 1) {
    if (cues[index].start <= time + 0.08) found = index
  }
  return found
}

export function Transcript({
  chapter,
  time,
  onSeek,
}: {
  chapter: Chapter
  time: number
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

  const titleCue = cues.find((cue) => cue.paragraph < 0)
  const titleActive = active?.paragraph === -1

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
