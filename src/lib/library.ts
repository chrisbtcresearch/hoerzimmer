import { useCallback, useEffect, useState } from 'react'
import type { Library } from '@/lib/types'

let cached: Promise<Library> | null = null

export function resetLibraryCache() {
  cached = null
}

export function loadLibrary(): Promise<Library> {
  if (!cached) {
    cached = fetch(`${import.meta.env.BASE_URL}library.json`, { cache: 'no-cache' }).then((response) => {
      if (!response.ok) throw new Error(String(response.status))
      return response.json() as Promise<Library>
    })
    cached.catch(() => {
      cached = null
    })
  }
  return cached
}

export function useLibrary() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [data, setData] = useState<Library | null>(null)

  useEffect(() => {
    let cancelled = false
    loadLibrary().then(
      (library) => {
        if (cancelled) return
        setData(library)
        setStatus('ready')
      },
      () => {
        if (cancelled) return
        setData(null)
        setStatus('error')
      },
    )
    return () => {
      cancelled = true
    }
  }, [])

  const reload = useCallback(() => {
    resetLibraryCache()
    setStatus('loading')
    loadLibrary().then(
      (library) => {
        setData(library)
        setStatus('ready')
      },
      () => {
        setData(null)
        setStatus('error')
      },
    )
  }, [])

  return { status, data, reload }
}
