// pdf.js 설정을 한 곳에서 (글자 인식·서식 미리보기가 같이 씀). 이 파일은 필요할 때만 import()로 불러온다.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export { pdfjs }

/** getDocument에 함께 넘길 옵션: 글꼴이 안 들어 있는 PDF(한글 기본 글꼴 등)도 글자를 읽을 수 있게 */
export const DOC_OPTIONS = {
  cMapUrl: `${import.meta.env.BASE_URL}pdfjs/cmaps/`,
  cMapPacked: true,
  standardFontDataUrl: `${import.meta.env.BASE_URL}pdfjs/standard_fonts/`,
}
