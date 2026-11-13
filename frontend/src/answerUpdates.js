// 도우미 답변의 「항목: 값」 정리표를 읽어 {field_key: 값}으로 바꾼다.
// 백엔드가 form_updates를 보내지 않을 때 대신 쓴다. 넣기 전에 반드시 미리보기로 확인받는다.

import { norm } from './matchOption.js'

/** 서식 항목 이름 외에 답변에 자주 나오는 이름 */
const EXTRA_LABELS = {
  입영일자: 'enlist_date',
  입대일: 'enlist_date',
  전역일: 'discharge_date',
  전입일: 'transfer_date',
  전역사유: 'discharge_type',
  병과특기: 'mos',
}
const SKIP = /^(-|—|–|x|없음|미정|모름|선택|비어있음|해당없음|확인필요|.*직접.*|.*\?.*)$/

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function cleanValue(v) {
  const s = String(v || '')
    .replace(/[「」『』"'`*]/g, '')
    .replace(/^[\s:：\-–]+|[\s,，/·|.。]+$/g, '')
    .trim()
  if (!s || s.length > 60 || SKIP.test(norm(s))) return ''
  return s
}

/**
 * @param {string} text 도우미 답변
 * @param {Array<{field_key:string,label:string}>} fields 서식 항목
 * @returns {Object|null} {field_key: 값} (찾은 것이 없으면 null)
 */
export function parseAnswerUpdates(text, fields) {
  if (!text || !fields?.length) return null
  const labelToKey = new Map()
  for (const f of fields) labelToKey.set(norm(f.label), f.field_key)
  const keys = new Set(fields.map((f) => f.field_key))
  for (const [l, k] of Object.entries(EXTRA_LABELS)) if (keys.has(k) && !labelToKey.has(l)) labelToKey.set(l, k)

  const labels = [...labelToKey.keys()].sort((a, b) => b.length - a.length)
  const alt = labels.map((l) => [...l].map(escape).join('\\s*')).join('|')
  const pairRe = new RegExp(`(${alt})\\s*[:：]`, 'g')

  const out = {}
  const set = (label, value) => {
    const key = labelToKey.get(norm(label))
    const v = cleanValue(value)
    if (key && v && !(key in out)) out[key] = v
  }

  for (let line of String(text).split(/\r?\n/)) {
    line = line.replace(/\*\*/g, '').replace(/[「」『』]/g, ' ')
    // 표: | 군별 | 공군 |
    if (line.includes('|')) {
      const cells = line.split('|').map((c) => c.trim()).filter(Boolean)
      if (cells.length >= 2 && labelToKey.has(norm(cells[0]))) { set(cells[0], cells[1]); continue }
    }
    // 목록: - 군별: 공군 / 한 줄에 여러 개: 군별: 공군, 계급: 병장
    const found = [...line.matchAll(pairRe)].filter((m) => m.index === 0 || /[\s,，/·•\-*(.)\d]/.test(line[m.index - 1]))
    found.forEach((m, i) => {
      const end = i + 1 < found.length ? found[i + 1].index : line.length
      set(m[1], line.slice(m.index + m[0].length, end))
    })
  }
  return Object.keys(out).length ? out : null
}

/**
 * 개인사유서 초안(「본인은 … 요청드립니다.」 문단)을 답변에서 찾는다. 없으면 null.
 * 지시문(PERSONAL_STATEMENT·VERIFY)이 초안을 「본인은」으로 시작해 쓰도록 되어 있다.
 */
export function extractStatementDraft(text) {
  const t = String(text || '').replace(/\*\*/g, '')
  const m = t.match(/본인은[\s\S]*?(?:요청드립니다|요청합니다|바랍니다|부탁드립니다)\.?/)
  if (!m) return null
  const draft = m[0].replace(/[「」『』"]/g, '').replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim()
  return draft.length >= 15 ? draft : null
}
