import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Self-hosted font (bundled by Vite, no CDN) so Hindi renders offline.
import '@fontsource/noto-sans-devanagari/400.css'
import '@fontsource/noto-sans-devanagari/600.css'
import '@fontsource/noto-sans-devanagari/700.css'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')
if (!root) throw new Error('#root element missing in index.html')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
