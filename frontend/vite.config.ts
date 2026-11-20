import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

// `npm run dev` serves the app with hot reload and hands /api to the Lume
// service (`lume run -- serve` on 127.0.0.1:8080); `npm run build` writes
// dist/, which the Lume service serves itself.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': { target: 'http://127.0.0.1:8080', changeOrigin: true },
    },
  },
})
