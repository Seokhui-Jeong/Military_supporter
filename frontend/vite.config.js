import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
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
// 서식 원본 PDF (data/forms) → /forms/ 짧은 이름으로 내려준다. 칸 위치는 src/forms/layouts.js
const FORMS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/forms')
const FORM_FILES = {
  'statement.pdf': '[별표 8] 개인 사유서(예비군 교육훈련 훈령).pdf',
  'defer.pdf': '[별지 제103호의2서식] 병역이행일 등 연기신청서(병역법 시행규칙).pdf',
  'confirm.pdf': '[별지 제12호서식] 직계 존비속 위독, 재난 등 연기사유별 확인서(병력동원훈련소집 및 전시근로소집점검 규정).pdf',
  'basic-defer.pdf': '[별지 제19호서식] 예비군 동원 및 교육훈련 연기원서(향토예비군 설치법 시행규칙).pdf',
}

/** 정해진 파일만 /<prefix>/<이름> 으로 내려주고, 빌드할 때 dist/<prefix>/ 에 복사한다 */
function staticFiles(prefix, files, resolve) {
  return {
    name: `static-${prefix}`,
    configureServer(server) {
      server.middlewares.use(`/${prefix}`, (req, res, next) => {
        const name = decodeURIComponent((req.url || '').split('?')[0].replace(/^\//, ''))
        if (!files[name]) return next()
        const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'  // .bcmap·글꼴은 바이너리
        res.setHeader('Content-Type', type)
        res.setHeader('Cache-Control', 'public, max-age=3600')
        fs.createReadStream(resolve(name)).pipe(res)
      })
    },
    generateBundle() {
      for (const name of Object.keys(files)) {
        this.emitFile({ type: 'asset', fileName: `${prefix}/${name}`, source: fs.readFileSync(resolve(name)) })
      }
    },
  }
}

/** 폴더 안 파일을 /<prefix>/… 로 내려주고 빌드할 때 복사한다 (pdf.js 글꼴·문자표: 글꼴이 안 들어 있는 PDF를 읽을 때 필요) */
function staticDir(prefix, dir) {
  const files = Object.fromEntries(fs.readdirSync(dir).map((n) => [n, n]))
  return staticFiles(prefix, files, (name) => path.join(dir, name))
}
const PDFJS_DIR = path.dirname(require.resolve('pdfjs-dist/package.json'))

// 개발 중 /api 요청을 FastAPI(8000번)로 넘긴다. 백엔드를 먼저 켜 둘 것: uvicorn backend.app.main:app --reload
export default defineConfig({
  plugins: [
    react(),
    staticFiles('tesseract', TESSERACT_FILES, (name) => require.resolve(TESSERACT_FILES[name])),
    staticFiles('forms', FORM_FILES, (name) => path.join(FORMS_DIR, FORM_FILES[name])),
    staticDir('pdfjs/cmaps', path.join(PDFJS_DIR, 'cmaps')),
    staticDir('pdfjs/standard_fonts', path.join(PDFJS_DIR, 'standard_fonts')),
  ],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:8000' },
  },
})
