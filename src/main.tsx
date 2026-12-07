import './emu/captureMemory' // must come first: it needs to run before the emulator starts
import { createRoot } from 'react-dom/client'
import '@fontsource/pixelify-sans/400.css'
import '@fontsource/pixelify-sans/700.css'
import '@fontsource-variable/schibsted-grotesk'
import './index.css'
import App from './App.tsx'

// Note: React.StrictMode is left out on purpose. It starts everything twice in development,
// and the emulator must only be started once per screen.
createRoot(document.getElementById('root')!).render(<App />)
