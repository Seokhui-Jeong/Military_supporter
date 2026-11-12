import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 개발 중 /api 요청을 FastAPI(8000번)로 넘긴다. 백엔드를 먼저 켜 둘 것: uvicorn backend.app.main:app --reload
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8000' },
  },
})
