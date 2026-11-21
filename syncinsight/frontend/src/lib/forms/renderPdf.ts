// 서식 원본 PDF 쪽을 그림(data URL)으로 바꾼다. 한 번 그린 것은 다시 쓰기 위해 보관한다.
import { DOC_OPTIONS, pdfjs } from '../pdfjs'

const cache = new Map<string, Promise<string[]>>()
const SCALE = 2.5        // 화면·인쇄 모두 선명하도록 (A4 → 약 1490px 너비)

export function renderPdfPages(url: string, pages: readonly number[]): Promise<string[]> {
  const key = `${url}#${pages.join(',')}`
  if (!cache.has(key)) {
    const job = (async () => {
      const doc = await pdfjs.getDocument({ url, ...DOC_OPTIONS }).promise
      try {
        const out: string[] = []
        for (const n of pages) {
          const page = await doc.getPage(n + 1)
          const viewport = page.getViewport({ scale: SCALE })
          const canvas = document.createElement('canvas')
          canvas.width = Math.round(viewport.width)
          canvas.height = Math.round(viewport.height)
          const ctx = canvas.getContext('2d')!
          ctx.fillStyle = '#fff'
          ctx.fillRect(0, 0, canvas.width, canvas.height)
          await page.render({ canvasContext: ctx, viewport }).promise
          out.push(canvas.toDataURL('image/png'))
        }
        return out
      } finally {
        doc.destroy()
      }
    })()
    job.catch(() => cache.delete(key))
    cache.set(key, job)
  }
  return cache.get(key)!
}
