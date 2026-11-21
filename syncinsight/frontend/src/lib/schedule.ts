// 훈련 일정 화면용 계산 (가이드 「내 학과 훈련 일정」, 홈 「내 다음 훈련」, 연기신청서로 넘기기). API 응답은 docs/API.md /api/schedule
import type { Department, ScheduleResult, Session, TrainingType } from '../types'

/** 브라우저에 저장하는 「내 학과」 (개인정보 아님) */
export interface SavedSchedule {
  department: string
  graduate: boolean | null
}

const TYPES: readonly TrainingType[] = ['BASIC', 'MOBIL_3214']

/** 화면에 보여 줄 다음 훈련 요약 */
export type NextTraining =
  | { kind: 'dept'; session: Session }
  | { kind: 'common'; session: Session; last: Session | null }
  | { kind: 'none'; last: Session | null }
  | { kind: 'nodata'; year?: number; requestedYear?: number; last: Session | null }

/** '2026-03-24' + '화' → '2026.03.24 (화)' */
export const fmtDate = (s: { date: string; weekday?: string }): string => `${s.date.replaceAll('-', '.')}${s.weekday ? ` (${s.weekday})` : ''}`

export function ddayLabel(days: number | null | undefined): string {
  if (days == null) return ''
  if (days === 0) return 'D-DAY'
  return days > 0 ? `D-${days}` : '지남'
}

/** 오늘 이후(오늘 포함) 일정, 날짜순 */
export const upcoming = (list: readonly Session[] = []): Session[] => list.filter((s) => s.days_left >= 0).sort((a, b) => a.date.localeCompare(b.date))

/** 화면에 보여 줄 "다음 훈련" 요약.
 *  dept   : 학과 일정이 남아 있음
 *  common : 학과 일정은 지났고 학과 구분 없는 회차(2·3차)가 남아 있음
 *  none   : 올해 남은 일정 없음
 *  nodata : 올해 공지에 이 학과 일정이 없음 (응답은 지난해 참고용)  */
export function nextTraining(result: ScheduleResult | null | undefined): NextTraining | null {
  if (!result || !result.department) return null
  const last = (result.sessions || []).at(-1) || null
  if (result.no_data_for_requested_year) return { kind: 'nodata', year: result.year, requestedYear: result.requested_year, last }
  const dept = upcoming(result.sessions)[0]
  if (dept) return { kind: 'dept', session: dept }
  const common = upcoming(result.common_sessions)[0]
  if (common) return { kind: 'common', session: common, last }
  return { kind: 'none', last }
}

/** 연기신청서로 넘기는 주소 (훈련 종류·날짜를 미리 채움) */
export const deferLink = (s: Session): string => `/defer?type=${encodeURIComponent(s.training_type)}&date=${s.date}`

/** 연기신청서가 주소에서 읽는 값. 잘못된 값은 무시 */
export function parseDeferPrefill(params: URLSearchParams): { training_type: TrainingType; training_date: string } | null {
  const type = params.get('type')
  const date = params.get('date')
  if (!type || !TYPES.includes(type as TrainingType) || !/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return null
  return { training_type: type as TrainingType, training_date: date as string }
}

/** /api/schedule/departments 목록 → 입력 칸 자동완성용 [{name, hint}] (같은 이름의 학부·대학원은 하나로) */
export function departmentOptions(items: readonly Pick<Department, 'name' | 'college' | 'for'>[] = []): { name: string; hint: string }[] {
  const map = new Map<string, { name: string; college: string; for: Set<string> }>()
  for (const d of items) {
    const o = map.get(d.name) || { name: d.name, college: d.college, for: new Set() }
    o.for.add(d.for)
    map.set(d.name, o)
  }
  return [...map.values()]
    .map((o) => ({ name: o.name, hint: `${o.college} · ${[...o.for].sort().join('·')}` }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

/** 서버 notes 중 학생에게 보여 줄 것 (도우미용 지시 문구·참고용 연도 안내는 화면이 따로 보여 줌) */
export const studentNotes = (notes: readonly string[] = []): string[] => [...new Set(notes)].filter((n) => !/학생|참고용|확인할 것/.test(n))

/** 근거 공지 목록 (중복 제거) */
export function noticesOf(result: ScheduleResult | null | undefined): { title: string; date: string | null | undefined }[] {
  const seen = new Map<string, string | null | undefined>()
  for (const s of [...(result?.sessions || []), ...(result?.common_sessions || []), ...(result?.mobilization_3214 || [])]) {
    if (s.notice && !seen.has(s.notice)) seen.set(s.notice, s.notice_date)
  }
  return [...seen].map(([title, date]) => ({ title, date }))
}
