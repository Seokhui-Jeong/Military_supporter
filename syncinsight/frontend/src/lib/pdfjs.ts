// pdf.js 설정을 한 곳에서 (글자 인식·서식 미리보기가 같이 씀). 이 파일은 필요할 때만 import()로 불러온다.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export { pdfjs }

// 글꼴이 안 들어 있는 PDF(한글 기본 글꼴 등)를 읽을 때 쓰는 문자표(cMap)와 기본 글꼴.
// `?url`로 모아 두면 빌드할 때 dist/assets/ 에 함께 들어간다 (vite.config 설정 없이). 파일 이름에 해시가 붙으므로
// 폴더 주소 대신 pdf.js에 「이름 → 주소」로 찾는 읽기 도구를 넘긴다.
const CMAP_DIR = '/node_modules/pdfjs-dist/cmaps/'
const FONT_DIR = '/node_modules/pdfjs-dist/standard_fonts/'
const CMAPS = import.meta.glob<string>('/node_modules/pdfjs-dist/cmaps/*.bcmap', { query: '?url&no-inline', import: 'default', eager: true })
const FONTS = import.meta.glob<string>('/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}', { query: '?url&no-inline', import: 'default', eager: true })

async function fetchBytes(url: string | undefined, what: string): Promise<Uint8Array> {
  if (!url) throw new Error(`pdf.js 파일 없음: ${what}`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`pdf.js 파일을 받지 못함: ${what} (${res.status})`)
  return new Uint8Array(await res.arrayBuffer())
}

class CMapReader {
  async fetch({ name }: { name: string }) {
    return { cMapData: await fetchBytes(CMAPS[`${CMAP_DIR}${name}.bcmap`], name), isCompressed: true }
  }
}
class StandardFontReader {
  async fetch({ filename }: { filename: string }) {
    return fetchBytes(FONTS[`${FONT_DIR}${filename}`], filename)
  }
}

/** getDocument에 함께 넘길 옵션 */
export const DOC_OPTIONS = {
  CMapReaderFactory: CMapReader,
  StandardFontDataFactory: StandardFontReader,
  cMapPacked: true,
  useWorkerFetch: false,
}
