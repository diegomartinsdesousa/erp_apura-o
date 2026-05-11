import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Desenvolvimento: POST /api/infosimples/consultas/... → api.infosimples.com/api/v2/consultas/...
      '/api/infosimples': {
        target: 'https://api.infosimples.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api\/infosimples/, '/api/v2'),
      },
    },
  },
  preview: {
    proxy: {
      '/api/infosimples': {
        target: 'https://api.infosimples.com',
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/api\/infosimples/, '/api/v2'),
      },
    },
  },
})
