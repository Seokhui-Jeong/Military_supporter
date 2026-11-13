import fs from 'node:fs'
import { createRequire } from 'node:module'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// 글자 인식(병적증명서 읽기)에 필요한 파일을 외부 CDN 대신 이 사이트에서 /tesseract/ 로 내려준다.
// (학교망·발표장에서 CDN이 막혀도 동작하도록. 파일은 node_modules에 있고 git에는 올리지 않는다)
const require = createRequire(import.meta.url)
const TESSERACT_FILES = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'kor.traineddata.gz': '@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz',
}
const resolveFile = (name) => require.resolve(TESSERACT_FILES[name])

function tesseractAssets() {
  return {
    name: 'tesseract-assets',
    configureServer(server) {
      server.middlewares.use('/tesseract', (req, res, next) => {
        const name = (req.url || '').split('?')[0].replace(/^\//, '')
        if (!TESSERACT_FILES[name]) return next()
        res.setHeader('Content-Type', name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        res.setHeader('Cache-Control', 'public, max-age=86400')
        fs.createReadStream(resolveFile(name)).pipe(res)
      })
    },
    generateBundle() {
      for (const name of Object.keys(TESSERACT_FILES)) {
        this.emitFile({ type: 'asset', fileName: `tesseract/${name}`, source: fs.readFileSync(resolveFile(name)) })
      }
    },
  }
}

// 개발 중 /api 요청을 FastAPI(8000번)로 넘긴다. 백엔드를 먼저 켜 둘 것: uvicorn backend.app.main:app --reload
export default defineConfig({
  plugins: [react(), tesseractAssets()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8000' },
  },
})
