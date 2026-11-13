// 병적증명서 PDF를 이 브라우저 안에서 읽는다. 파일과 글자는 서버로 보내지 않는다.
// 1) PDF에 글자가 들어 있으면 그대로 읽고, 2) 그림으로만 되어 있으면(정부24에서 「PDF로 저장」한 파일 등)
//    글자 인식(tesseract.js)으로 읽는다. 글자 인식 데이터는 처음 한 번 내려받아 브라우저에 보관된다.
// 이 파일은 PDF·글자 인식 라이브러리를 쓰므로 필요할 때만 불러온다 (import('./ocr.js')).
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { groupTextItems, parseCertificateLines } from './certificate.js'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const MAX_BYTES = 10 * 1024 * 1024
const RENDER_WIDTH = 2200       // 글자 인식용 그림 너비(px). 작으면 숫자를 잘못 읽는다

/**
 * @param {File} file PDF 파일
 * @param {(msg:string)=>void} onProgress 진행 상황 문구
 * @returns {Promise<{isCertificate:boolean, values:Object, method:'text'|'ocr'}>}
 */
export async function readCertificate(file, onProgress = () => {}) {
  if (!file) throw new Error('파일이 없어요.')
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error('PDF 파일만 올릴 수 있어요.')
  if (file.size > MAX_BYTES) throw new Error('파일이 너무 커요 (10MB 이하).')

  onProgress('PDF 여는 중…')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  try {
    const page = await doc.getPage(1)
    const textLines = groupTextItems((await page.getTextContent()).items)
    const textResult = parseCertificateLines(textLines)
    if (Object.keys(textResult.values).length >= 3) return { ...textResult, method: 'text' }

    const canvas = await renderPage(page)
    try {
      const lines = await recognize(canvas, onProgress)
      return { ...parseCertificateLines(lines), method: 'ocr' }
    } finally {
      canvas.width = 0                    // 그림 메모리 비우기
      canvas.height = 0
    }
  } finally {
    doc.destroy()
  }
}

async function renderPage(page) {
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: RENDER_WIDTH / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return canvas
}

async function recognize(canvas, onProgress) {
  onProgress('글자 인식 준비 중… (처음 한 번은 데이터를 내려받느라 시간이 걸려요)')
  const { createWorker } = await import('tesseract.js')
  const base = `${import.meta.env.BASE_URL}tesseract/`   // vite.config.js의 tesseractAssets가 내려주는 파일
  const worker = await createWorker('kor', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: base.replace(/\/$/, ''),
    workerBlobURL: false,
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(`글자 읽는 중… ${Math.round(m.progress * 100)}%`)
    },
  })
  try {
    const { data } = await worker.recognize(canvas)
    return data.lines?.length ? data.lines.map((l) => l.text) : String(data.text || '').split('\n')
  } finally {
    await worker.terminate()
  }
}
