import { Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

function applyTheme(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark)
  localStorage.setItem('hoerzimmer:v1:theme', dark ? 'dark' : 'light')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#12110f' : '#f4efe6')
}

export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={dark ? 'Switch to light appearance' : 'Switch to dark appearance'}
      onClick={() => {
        const next = !document.documentElement.classList.contains('dark')
        applyTheme(next)
        setDark(next)
      }}
    >
      {dark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
    </Button>
  )
}
