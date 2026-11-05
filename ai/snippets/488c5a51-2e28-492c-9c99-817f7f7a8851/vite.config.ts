// frontend/vite.config.ts
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

function setTerminalTitle(title: string) {
  process.title = title
  if (process.stdout.isTTY) {
    process.stdout.write(`\x1b]0;${title}\x07`)
  }
}

if (!process.argv.includes('build')) {
  setTerminalTitle('Studio Frontend')
}

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    port: 10010,
    strictPort: true,
    host: '0.0.0.0',
    headers: {
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    },
    allowedHosts: [
      '.loca.lt',
      '.ngrok.io',
      '.ngrok-free.app',
      '.trycloudflare.com'
    ]
  },
  esbuild: {
    drop: process.env.NODE_ENV === 'production' ? ['console', 'debugger'] : []
  }
})