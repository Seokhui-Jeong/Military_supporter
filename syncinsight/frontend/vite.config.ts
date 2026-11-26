import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 싱크인사이트 Frontend 축 (가이드 3.3절: React 18, TypeScript ~5.7, Vite 6, Node 22). 로컬 포트는 샘플과 같게 5174.
// 정적 파일(서식 PDF, 글자 인식 데이터, pdf.js 글꼴)은 코드에서 `?url`로 불러오므로 따로 내려주는 설정이 없다.

/** 화면은 늘 /api/tools/yebigun-helper/... 로 부른다. 개발 서버가 그 요청을 어디로 넘길지 (npm run dev / dev:spring / dev:core) */
const API = '/api/tools/yebigun-helper'
const TARGETS = {
  // 기본(npm run dev): 시연용 기존 FastAPI(:8000, 저장소 루트 backend/·core/)의 /api 로 바로
  fastapi: { target: 'http://localhost:8000', prefix: '/api' },
  // 3축(npm run dev:spring): Spring 중계 서버(:18082, 기본 대상 Core :8010)를 거쳐서 → 응답이 CommonResponse로 감싸져 온다
  spring: { target: 'http://localhost:18082', prefix: API },
  // npm run dev:core: 싱크인사이트 Core(syncinsight/core, :8010)에 Spring 없이 바로
  core: { target: 'http://localhost:8010', prefix: '/tools/yebigun-helper' },
} as const
type Via = keyof typeof TARGETS

export default defineConfig(({ mode }) => {
  // HELPER_API_VIA 환경변수가 있으면 그것, 없으면 --mode 이름 (dev:spring → spring), 그 밖에는 fastapi
  const env = loadEnv(mode, process.cwd(), 'HELPER_')
  const via = ([env.HELPER_API_VIA, mode].find((v) => v && v in TARGETS) ?? 'fastapi') as Via
  const { target, prefix } = TARGETS[via]

  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5174,
      strictPort: true,
      proxy: {
        [API]: { target, changeOrigin: true, rewrite: (p: string) => prefix + p.slice(API.length) },
      },
    },
    build: {
      rollupOptions: {
        output: {
          // tesseract.js는 언어 데이터를 「폴더/kor.traineddata.gz」 이름으로 찾으므로 이 파일만 해시를 붙이지 않는다 (src/lib/tesseractFiles.ts)
          assetFileNames: (info) => (info.names.some((n) => n.endsWith('.traineddata.gz')) ? 'assets/[name][extname]' : 'assets/[name]-[hash][extname]'),
        },
      },
    },
  }
})
