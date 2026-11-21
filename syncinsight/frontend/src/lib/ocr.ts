// 서식 PDF(병적증명서, 직접 쓴 개인사유서)를 이 브라우저 안에서 읽는다. 파일과 글자는 서버로 보내지 않는다.
// 1) PDF에 글자가 들어 있으면 그대로 읽고, 2) 그림으로만 되어 있으면(정부24에서 「PDF로 저장」한 파일, 스캔 등)
//    글자 인식(tesseract.js)으로 읽는다. 글자 인식 데이터는 처음 한 번 내려받아 브라우저에 보관된다.
// 이 파일은 PDF·글자 인식 라이브러리를 쓰므로 필요할 때만 불러온다 (import('./ocr')).
import { DOC_OPTIONS, pdfjs } from './pdfjs'
import { groupItems, parseCertificateLines, type CertificateValues, type TextItem } from './certificate'
import { parseStatementItems, type StatementValues } from './statementParse'
import type { PDFPageProxy } from 'pdfjs-dist'

export type ReadMethod = 'text' | 'ocr'
type Progress = (message: string) => void

const MAX_BYTES = 10 * 1024 * 1024
const RENDER_WIDTH = 2200       // 글자 인식용 그림 너비(px). 작으면 숫자를 잘못 읽는다

function checkFile(file: File | null | undefined): asserts file is File {
  if (!file) throw new Error('파일이 없어요.')
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) throw new Error('PDF 파일만 올릴 수 있어요.')
  if (file.size > MAX_BYTES) throw new Error('파일이 너무 커요 (10MB 이하).')
}

/**
 * 첫 쪽의 글자 조각을 위치와 함께 읽는다. 위치는 쪽 크기에 대한 비율(0~1), y는 위에서부터.
 * enough = 글자 층에서 읽은 결과로 충분한지 (아니면 글자 인식)
 */
export async function readPdfItems(
  file: File,
  onProgress: Progress = () => {},
  enough: (items: TextItem[]) => boolean = (items) => items.length > 5,
): Promise<{ items: TextItem[]; method: ReadMethod }> {
  checkFile(file)
  onProgress('PDF 여는 중…')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), ...DOC_OPTIONS }).promise
  try {
    const page = await doc.getPage(1)
    const vp = page.getViewport({ scale: 1 })
    const textItems: TextItem[] = (await page.getTextContent()).items
      .filter((it) => 'str' in it && (it.str || '').trim())
      .map((it) => it as { str: string; transform: number[]; height?: number })
      .map((it) => ({ str: it.str, x: it.transform[4] / vp.width, y: 1 - (it.transform[5] + (it.height || 0)) / vp.height }))
    if (enough(textItems)) return { items: textItems, method: 'text' }

    const canvas = await renderPage(page)
    try {
      return { items: await recognize(canvas, onProgress), method: 'ocr' }
    } finally {
      canvas.width = 0                    // 그림 메모리 비우기
      canvas.height = 0
    }
  } finally {
    doc.destroy()
  }
}

/** 병적증명서 → {isCertificate, values, method} */
export async function readCertificate(file: File, onProgress?: Progress): Promise<{ isCertificate: boolean; values: CertificateValues; method: ReadMethod }> {
  const enough = (items: TextItem[]) => Object.keys(parseCertificateLines(groupItems(items)).values).length >= 3
  const { items, method } = await readPdfItems(file, onProgress, enough)
  return { ...parseCertificateLines(groupItems(items)), method }
}

/** 직접 쓴 개인사유서 → {isStatement, values, method} */
export async function readStatement(file: File, onProgress?: Progress): Promise<{ isStatement: boolean; values: StatementValues; method: ReadMethod }> {
  const enough = (items: TextItem[]) => parseStatementItems(items).isStatement
  const { items, method } = await readPdfItems(file, onProgress, enough)
  return { ...parseStatementItems(items), method }
}

async function renderPage(page: PDFPageProxy): Promise<HTMLCanvasElement> {
  const base = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: RENDER_WIDTH / base.width })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: ctx, viewport }).promise
  return canvas
}

async function recognize(canvas: HTMLCanvasElement, onProgress: Progress): Promise<TextItem[]> {
  onProgress('글자 인식 준비 중… (처음 한 번은 데이터를 내려받느라 시간이 걸려요)')
  const { createWorker } = await import('tesseract.js')
  const base = `${import.meta.env.BASE_URL}tesseract/`   // vite.config.js가 내려주는 파일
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
    const W = canvas.width
    const H = canvas.height
    return (data.lines || [])
      .filter((l) => l.text.trim())
      .map((l) => ({ str: l.text.trim(), x: l.bbox.x0 / W, y: l.bbox.y0 / H }))
  } finally {
    await worker.terminate()
  }
}
