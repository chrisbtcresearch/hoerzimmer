import type { Cue } from '@/lib/types'

export function cueIndexAt(cues: Cue[], time: number): number {
  if (cues.length === 0) return -1
  let found = 0
  for (let index = 0; index < cues.length; index += 1) {
    if (cues[index].start <= time + 0.08) found = index
  }
  return found
}
