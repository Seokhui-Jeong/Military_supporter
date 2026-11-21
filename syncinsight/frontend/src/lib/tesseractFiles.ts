// 글자 인식(tesseract.js) 파일 주소. 외부 CDN 대신 이 도구와 함께 배포한다 (`?url` → 빌드할 때 dist/assets/).
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import coreSimdUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'
import coreUrlPlain from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import korDataUrl from '@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz?url'

export { workerUrl }

// SIMD 지원 여부 (wasm-feature-detect의 simd 검사와 같은 바이트). 지원하면 빠른 쪽을 쓴다
const SIMD_TEST = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
export function coreUrl(): string {
  try {
    return WebAssembly.validate(SIMD_TEST) ? coreSimdUrl : coreUrlPlain
  } catch {
    return coreUrlPlain
  }
}

// tesseract.js는 언어 데이터를 「폴더/kor.traineddata.gz」로 찾는다. 그래서 이 파일만 이름을 그대로 둔다
// (vite.config.ts build.rollupOptions.output.assetFileNames). 주소에서 파일 이름을 떼어 폴더로 쓴다.
if (!/\/kor\.traineddata\.gz(\?|$)/.test(korDataUrl)) console.warn('[ocr] 언어 데이터 파일 이름이 바뀌었어요:', korDataUrl)
export const langPath = korDataUrl.replace(/\/[^/]*$/, '')
