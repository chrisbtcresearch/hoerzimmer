import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LibraryScreen } from '@/screens/LibraryScreen'
import { PlayerScreen } from '@/screens/PlayerScreen'

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <Routes>
        <Route path="/" element={<LibraryScreen />} />
        <Route path="/buch/:bookId" element={<PlayerScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
