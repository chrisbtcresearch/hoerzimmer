export type Cue = {
  text: string
  start: number
  end: number
  paragraph: number
}

export type Chapter = {
  index: number
  title: string
  paragraphs: string[]
  audio: string
  duration: number
  cues: Cue[]
}

export type Book = {
  id: string
  title: string
  author: string
  language: 'de' | 'en'
  voice: string
  duration: number
  quellenpruefung: string
  chapters: Chapter[]
}

export type Library = {
  generatedAt: string
  books: Book[]
}

export type Progress = {
  chapterIndex: number
  time: number
  updatedAt: number
}
