// 병적증명서(정부24·병무청 발급)에서 「병역사항」 항목만 골라낸다.
// 성명·주민등록번호·주소 같은 인적사항 줄은 읽지 않고 버린다.
// 글자 추출(PDF 글자 또는 글자 인식)은 ocr.js가 하고, 여기는 줄 목록만 다룬다 (테스트 가능).

/** 위치가 있는 글자 조각. x·y는 쪽 크기 비율(0~1), y는 위에서부터 */
export interface TextItem { str: string; x: number; y: number }
export interface TextRow { y: number; parts: { str: string; x: number }[]; text: string }
/** 병적증명서의 병과(특기): 특기번호와 이름 */
export interface MosValue { code: string; name: string }
/** 병적증명서에서 읽은 값. 키는 포털 서식 field_key */
export interface CertificateValues {
  branch?: string
  rank?: string
  mil_number?: string
  reserve_type?: string
  mos?: MosValue
  enlist_date?: string
  discharge_date?: string
  discharge_type?: string
}

const BULLET = /^[\s○◦•·ㅇoO\-–*]+(?=[가-힣])/

/** 날짜 글자 → YYYY-MM-DD (없거나 이상하면 '') */
export function parseDate(text: unknown): string {
  const m = String(text || '').match(/(\d{4})\D{1,3}(\d{1,2})\D{1,3}(\d{1,2})/)
  if (!m) return ''
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (y < 1950 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return ''
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCMonth() !== mo - 1) return ''          // 2월 30일 같은 날짜
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** 「병과(특기)」 값 → {code, name}. 예: 「31413(항공기기체정비)」, 「보병 (111101)」 */
export function parseMos(text: unknown): MosValue | null {
  const t = String(text || '')
  const code = (t.match(/\d{3,6}/) || [])[0] || ''
  const name = t.replace(/\d+/g, ' ').replace(/[()[\]{}:：,.\-_|]/g, ' ').replace(/\s+/g, '').trim()
  if (!code && !name) return null
  return { code, name }
}

const after = (compact: string, re: RegExp): string => compact.replace(re, '').replace(/^[\s:：_\-)\].]+/, '')

/**
 * lines = 문서의 줄 목록 (위에서 아래 순서)
 * values의 키는 포털 서식 field_key. mos는 {code,name}, 날짜는 YYYY-MM-DD
 */
export function parseCertificateLines(lines: readonly unknown[] | null | undefined): { isCertificate: boolean; values: CertificateValues } {
  const values: CertificateValues = {}
  const set = <K extends keyof CertificateValues>(k: K, v: CertificateValues[K] | null | '') => { if (v && !(k in values)) values[k] = v }
  let isCertificate = false

  for (const raw of lines || []) {
    const line = String(raw || '').replace(BULLET, '').trim()
    const c = line.replace(/\s+/g, '')                 // 띄어쓰기 없이 비교
    if (!c) continue
    if (c.includes('병적증명서')) isCertificate = true

    if (/^군별/.test(c)) set('branch', after(c, /^군별/).replace(/[^가-힣()A-Za-z]/g, ''))
    else if (/^계급/.test(c)) set('rank', after(c, /^계급/).replace(/[^가-힣]/g, ''))
    else if (/^군번/.test(c)) {
      const d = after(c, /^군번/).replace(/\D/g, '')
      if (d.length >= 7 && d.length <= 12) set('mil_number', d)
    } else if (/^역종/.test(c)) set('reserve_type', after(c, /^역종/).replace(/[^가-힣]/g, ''))
    else if (/^병과/.test(c)) set('mos', parseMos(after(c, /^병과(\(?특기\)?)?/)))
    else if (/^입영/.test(c) && c.includes('일자')) set('enlist_date', parseDate(c.slice(c.indexOf('일자') + 2)))
    else if (/^전역/.test(c) && c.includes('일자')) set('discharge_date', parseDate(c.slice(c.indexOf('일자') + 2)))
    else if (/^전역/.test(c) && /사유|구분/.test(c)) {
      set('discharge_type', after(c, /^전역.*(사유|구분)\)?/).replace(/[^가-힣]/g, ''))
    }
  }
  return { isCertificate, values }
}

/**
 * PDF 글자 조각(pdf.js getTextContent의 items)을 줄로 묶는다.
 */
export function groupTextItems(items: ReadonlyArray<{ str?: string; transform: number[] }> | null | undefined): string[] {
  const rows = new Map<number, [number, string][]>()
  for (const it of items || []) {
    const s = (it.str || '').trim()
    if (!s) continue
    const y = Math.round(it.transform[5] / 3) * 3     // 같은 줄로 볼 높이 차이
    if (!rows.has(y)) rows.set(y, [])
    rows.get(y)!.push([it.transform[4], s])
  }
  return [...rows.entries()]
    .sort((a, b) => b[0] - a[0])                       // PDF 좌표는 아래가 0
    .map(([, r]) => r.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join(' '))
}

/**
 * 위치가 있는 글자 조각을 줄로 묶는다. x·y는 쪽 크기 비율(0~1), y는 위에서부터.
 * 돌려주는 줄은 위에서 아래 순서
 */
export function groupRows(items: readonly TextItem[] | null | undefined, tol = 0.006): TextRow[] {
  const rows: TextRow[] = []
  for (const it of [...(items || [])].filter((i) => (i.str || '').trim()).sort((a, b) => a.y - b.y)) {
    const row = rows.find((r) => Math.abs(r.y - it.y) <= tol)
    if (row) row.parts.push({ str: it.str.trim(), x: it.x })
    else rows.push({ y: it.y, parts: [{ str: it.str.trim(), x: it.x }], text: '' })
  }
  for (const r of rows) {
    r.parts.sort((a, b) => a.x - b.x)
    r.text = r.parts.map((p) => p.str).join(' ')
  }
  return rows.sort((a, b) => a.y - b.y)
}

/** groupRows의 줄 글자만 */
export const groupItems = (items: readonly TextItem[] | null | undefined, tol?: number): string[] => groupRows(items, tol).map((r) => r.text)

/**
 * 도우미에게 보낼 요약. 군번·날짜·인적사항은 넣지 않는다.
 */
export function certificateSummary(values: CertificateValues): string {
  const parts: string[] = []
  if (values.branch) parts.push(`군별 ${values.branch}`)
  if (values.rank) parts.push(`계급 ${values.rank}`)
  if (values.reserve_type) parts.push(`역종 ${values.reserve_type}`)
  if (values.mos) parts.push(`병과(특기) ${[values.mos.code, values.mos.name].filter(Boolean).join(' ')}`)
  if (values.discharge_type) parts.push(`전역 사유 ${values.discharge_type}`)
  return parts.length ? `병적증명서에 적힌 복무 정보예요: ${parts.join(', ')}. 포털에 넣을 주특기와 병과를 찾아 주세요.` : ''
}
