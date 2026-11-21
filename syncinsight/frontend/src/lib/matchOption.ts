// 글자로 받은 값(도우미 답변, 병적증명서)을 드롭박스 선택지와 맞춘다.
// 확실할 때만 고르고, 애매하면 null을 돌려준다 (잘못 넣는 것보다 비워 두는 편이 낫다).

/** 비교용: 공백·가운뎃점 제거, 소문자 */
/** 선택지 (포털 코드 등): code와 label만 있으면 된다 */
export interface Option { code: string; label: string }

export const norm = (s: unknown): string => String(s ?? '').replace(/[\s·・]/g, '').toLowerCase()
const stripParen = (s: unknown): string => String(s ?? '').replace(/\([^)]*\)/g, '')

/** 별칭: 증명서·답변에 흔히 쓰이는 이름 → 포털 선택지 이름 */
const ALIASES: Record<string, string> = {
  해병대: '해군(해병대)',
  해병: '해군(해병대)',
  만기: '만기전역',
  의병전역: '의가사',
  가사전역: '의가사',
  의가사전역: '의가사',
  하사: '일반하사',
}

/**
 * list = 선택지, raw = 코드 또는 이름 → 선택지 하나 또는 null
 */
export function matchOption<T extends Option>(list: readonly T[] | null | undefined, raw: unknown): T | null {
  if (!list?.length || raw == null) return null
  const v = String(raw).trim()
  if (!v) return null
  const byCode = list.find((o) => o.code === v)
  if (byCode) return byCode

  const tries = [v, stripParen(v), ALIASES[norm(v)], ALIASES[norm(stripParen(v))]]
    .filter(Boolean).map(norm).filter((x: string, i: number, a: string[]) => x && a.indexOf(x) === i)

  for (const n of tries) {
    // 1) 이름이 같다 (같은 이름이 여러 개면 첫 번째)
    const same = list.find((o) => norm(o.label) === n)
    if (same) return same
  }
  for (const n of tries) {
    // 2) 괄호를 빼면 같다 (「(1714) 교환기 정비」 ← 「교환기 정비」)
    const same = list.find((o) => norm(stripParen(o.label)) === n)
    if (same) return same
  }
  for (const n of tries) {
    // 3) 앞부분이 같은 선택지가 하나뿐이다 (만기 → 만기전역)
    if (n.length < 2) continue
    const pre = list.filter((o) => norm(stripParen(o.label)).startsWith(n))
    if (pre.length === 1) return pre[0]
  }
  return null
}

/** 두 글자열의 비슷한 정도 (0~1). 글자 인식 오타를 너그럽게 보려고 쓴다 */
export function similarity(a: unknown, b: unknown): number {
  const s = norm(a)
  const t = norm(b)
  if (!s || !t) return 0
  const d = Array.from({ length: t.length + 1 }, (_, j) => j)
  for (let i = 1; i <= s.length; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= t.length; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (s[i - 1] === t[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return 1 - d[t.length] / Math.max(s.length, t.length)
}

const mosDigits = (o: Option): string => String(o.code).replace(/^AML150\./, '').split('-')[0]
const labelNumber = (o: Option): string | undefined => (String(o.label).match(/^\s*\((\d+)\)/) || [])[1]

/**
 * 주특기 찾기: 특기번호가 있으면 번호로, 없거나 여러 개면 이름으로.
 * list = 군·신분으로 걸러진 주특기 선택지, raw = 이름 또는 {특기번호, 이름}
 */
export function matchMos<T extends Option>(list: readonly T[] | null | undefined, raw: string | { code?: string | null; name?: string | null } | null | undefined): T | null {
  if (!list?.length || !raw) return null
  if (typeof raw === 'string') return matchOption(list, raw) || bestSimilar(list, raw)
  const { code } = raw
  const name = String(raw.name || '').replace(/(견습|숙련|고급|초급|중급|상급)$/, '')  // 공군 특기 숙련 단계
  let cands: T[] = []
  if (code) {
    cands = list.filter((o) => mosDigits(o) === code || labelNumber(o) === code)
    if (!cands.length && code.length >= 4) cands = list.filter((o) => mosDigits(o).endsWith(code))
  }
  if (cands.length === 1) return cands[0]
  const pool = cands.length ? cands : list
  if (name) return matchOption(pool, name) || bestSimilar(pool, name, cands.length ? 0.4 : 0.7)
  return null
}

function bestSimilar<T extends Option>(list: readonly T[], name: string, min = 0.7): T | null {
  let best: T | null = null
  let score = min
  let tie = false
  for (const o of list) {
    const s = similarity(stripParen(o.label), name)
    if (s > score) { best = o; score = s; tie = false } else if (best && s === score) tie = true
  }
  return tie ? null : best
}
