import { useState } from 'react'
import { Button } from '@/components/ui/button'

const DISMISS_KEY = 'hoerzimmer:v1:install-hint'

function isIos() {
  const agent = navigator.userAgent
  return /iPad|iPhone|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function isStandalone() {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

export function InstallHint() {
  const [visible, setVisible] = useState(() => {
    if (localStorage.getItem(DISMISS_KEY) === '1') return false
    return isIos() && !isStandalone()
  })
  if (!visible) return null

  return (
    <aside className="rounded-3xl border border-border bg-card px-4 py-4 text-sm leading-relaxed">
      <p className="font-medium">Add to Home Screen</p>
      <p className="mt-1 text-muted-foreground">
        In Safari, tap the Share button, then “Add to Home Screen.” Playback then continues with the screen locked,
        and downloaded books stay in this app.
      </p>
      <Button
        variant="secondary"
        size="sm"
        className="mt-3"
        onClick={() => {
          localStorage.setItem(DISMISS_KEY, '1')
          setVisible(false)
        }}
      >
        Got it
      </Button>
    </aside>
  )
}
