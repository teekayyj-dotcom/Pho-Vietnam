import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// Fonts (architecture §5.3): Montserrat normal axis, Great Vibes 400 latin + vietnamese only, Noto Sans Thai.
import '@fontsource-variable/montserrat'
import '@fontsource/great-vibes/latin-400.css'
import '@fontsource/great-vibes/vietnamese-400.css'
import '@fontsource-variable/noto-sans-thai'
import './index.css'
import './i18n'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
