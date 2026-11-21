// 직접 쓴 개인사유서(별표 8 서식)에서 항목을 골라낸다. 글자 추출은 ocr.js, 여기는 위치가 있는 글자 조각만 다룬다.
// 조각: {str, x, y} — x·y는 쪽 크기 비율(0~1), y는 위에서부터.
import { groupRows, parseDate, type TextItem } from './certificate'

/** 개인사유서에서 읽은 값 */
export interface StatementValues {
  name?: string
  birth_date?: string
  email?: string
  phone?: string
  reason_text?: string
  write_date?: string
}

const CONTENT_X = 0.26                     // 이보다 오른쪽이 내용 칸 (왼쪽은 「개인 사유 내용 기술」 제목 칸)
const LABEL_WORDS = /^(개인\s*사유|내용\s*기술|\(?\s*6\s*하\s*원\s*칙\s*에|의\s*거\s*\)?|인\s*적\s*사\s*항)$/

const clean = (s: unknown): string => String(s || '').replace(/\s+/g, ' ').trim()

/** '2000. 1. 5.' / '2000-01-05' → '2000-01-05' (못 읽으면 원래 글자) */
function toIsoDate(text: string): string {
  const t = clean(text)
  return parseDate(t) || t
}

/**
 * 개인사유서 서식인지와 읽은 값
 */
export function parseStatementItems(items: readonly TextItem[]): { isStatement: boolean; values: StatementValues } {
  const rows = groupRows(items)
  const values: StatementValues = {}
  let title = false
  let headerEnd = -1
  let footer = -1

  rows.forEach((r, i) => {
    const t = r.text
    const c = t.replace(/\s+/g, '')
    if (c.includes('개인사유서')) title = true
    if (footer < 0 && /위와같이확인/.test(c)) { footer = i; return }
    if (footer >= 0) {
      if (!values.write_date && /\d{4}\D+\d{1,2}\D+\d{1,2}/.test(c) && /년/.test(c)) values.write_date = parseDate(t)
      return
    }
    if (!('name' in values) && /성명/.test(c) && /생년월일/.test(c)) {
      const m = t.match(/성\s*명\s*[:：]?\s*(.*?)\s*생\s*년\s*월\s*일\s*[:：]?\s*(.*)$/)
      if (m) { values.name = clean(m[1]); values.birth_date = toIsoDate(m[2]); headerEnd = i }
    } else if (!('email' in values) && /e-?mail/i.test(c) && /휴대폰/.test(c)) {
      const m = t.match(/e\s*-?\s*mail\s*[:：]?\s*(.*?)\s*휴\s*대\s*폰\s*번\s*호\s*[:：]?\s*(.*)$/i)
      if (m) { values.email = clean(m[1]).replace(/\s/g, ''); values.phone = clean(m[2]).replace(/\s/g, ''); headerEnd = i }
    }
  })

  if (headerEnd >= 0) {
    const end = footer >= 0 ? footer : rows.length
    const body = rows.slice(headerEnd + 1, end)
      .map((r) => r.parts.filter((p) => p.x >= CONTENT_X && !LABEL_WORDS.test(p.str.trim())).map((p) => p.str).join(' '))
      .map(clean)
      .filter(Boolean)
    if (body.length) values.reason_text = body.join(' ')
  }
  for (const k of Object.keys(values) as (keyof StatementValues)[]) if (!values[k]) delete values[k]
  return { isStatement: title && headerEnd >= 0, values }
}
