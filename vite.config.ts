import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// These two headers switch on the browser's "fast shared-memory mode".
// The emulator needs it to run. Cloudflare Pages gets the same headers from public/_headers.
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

export default defineConfig({
  plugins: [react()],
  // Keep Vite from pre-processing the emulator so its .wasm / .data files load cleanly.
  optimizeDeps: {
    exclude: ['@thenick775/mgba-wasm'],
  },
  server: {
    headers: isolationHeaders,
    host: true, // lets other devices on your Wi-Fi reach the dev server
  },
  preview: {
    headers: isolationHeaders,
  },
})
