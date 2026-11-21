import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// 싱크인사이트 Frontend 축 (가이드 3.3절: React 18, TypeScript ~5.7, Vite 6, Node 22).
// 지금은 기존 화면과 같은 방식으로 정적 파일을 내려준다. F4에서 `?url` import로 바꿔 이 플러그인을 없앤다.
const require = createRequire(import.meta.url)
const HERE = path.dirname(fileURLToPath(import.meta.url))

// 글자 인식(병적증명서 읽기) 파일: 외부 CDN 대신 이 사이트에서 /tesseract/ 로 내려준다 (node_modules에서)
const TESSERACT_FILES: Record<string, string> = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'kor.traineddata.gz': '@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz',
}
// 서식 원본 PDF: 제출 묶음 안에 두려고 src/assets/forms 에 복사해 둠 → /forms/<이름>
const FORMS_DIR = path.join(HERE, 'src/assets/forms')
const FORM_FILES = Object.fromEntries(fs.readdirSync(FORMS_DIR).map((n) => [n, n]))

/** 정해진 파일만 /<prefix>/<이름> 으로 내려주고, 빌드할 때 dist/<prefix>/ 에 복사한다 */
function staticFiles(prefix: string, files: Record<string, string>, resolve: (name: string) => string): Plugin {
  return {
    name: `static-${prefix}`,
    configureServer(server) {
      server.middlewares.use(`/${prefix}`, (req, res, next) => {
        const name = decodeURIComponent((req.url || '').split('?')[0].replace(/^\//, ''))
        if (!files[name]) return next()
        const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'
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

/** 폴더 안 파일 전부 (pdf.js 글꼴·문자표: 글꼴이 안 들어 있는 PDF를 읽을 때 필요) */
function staticDir(prefix: string, dir: string): Plugin {
  const files = Object.fromEntries(fs.readdirSync(dir).map((n) => [n, n]))
  return staticFiles(prefix, files, (name) => path.join(dir, name))
}
const PDFJS_DIR = path.dirname(require.resolve('pdfjs-dist/package.json'))

// 로컬 포트는 싱크인사이트 샘플과 같게 5174. 지금은 /api 를 기존 FastAPI(8000)로 넘긴다.
// F4에서 /api/tools/yebigun-helper → Backend(18082)로 바꾼다.
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    staticFiles('tesseract', TESSERACT_FILES, (name) => require.resolve(TESSERACT_FILES[name])),
    staticFiles('forms', FORM_FILES, (name) => path.join(FORMS_DIR, name)),
    staticDir('pdfjs/cmaps', path.join(PDFJS_DIR, 'cmaps')),
    staticDir('pdfjs/standard_fonts', path.join(PDFJS_DIR, 'standard_fonts')),
  ],
  server: {
    port: 5174,
    strictPort: true,
    proxy: { '/api': 'http://localhost:8000' },
  },
})
