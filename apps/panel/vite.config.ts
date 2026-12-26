import { defineConfig } from 'vite'
import { breakpoints } from '@rive/shared/breakpoints'
import react from '@vitejs/plugin-react'

const local = { host: '127.0.0.1', port: 5173, strictPort: true }

export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [breakpoints] } },
  server: local,
  preview: local,
  build: { rolldownOptions: { input: ['index.html', 'catalog.html'] } },
})
