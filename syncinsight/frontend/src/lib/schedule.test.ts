import { test } from 'vitest'
import assert from 'node:assert/strict'
import type { ScheduleResult, Session } from '../types'
import { ddayLabel, deferLink, departmentOptions, fmtDate, nextTraining, noticesOf, parseDeferPrefill, studentNotes } from './schedule'

const s = (date: string, days: number, extra: Partial<Session> = {}): Session => ({ date, weekday: '화', round: '기본 1차', training_type: 'BASIC', days_left: days, notice: '2026년 공지', notice_date: '2026-03-10', ...extra })
const base: ScheduleResult = { department: { name: '컴퓨터융합학부', college: '공과대학', for: ['학부'] }, year: 2026 }

test('날짜·D-day 표시', () => {
  assert.equal(fmtDate(s('2026-03-24', 1)), '2026.03.24 (화)')
  assert.deepEqual([ddayLabel(0), ddayLabel(12), ddayLabel(-3), ddayLabel(undefined)], ['D-DAY', 'D-12', '지남', ''])
})

/** 다음 훈련 요약에서 특정 칸 꺼내기 (테스트용) */
const field = (r: ScheduleResult, k: 'session' | 'last' | 'requestedYear'): unknown => {
  const n = nextTraining(r) as Record<string, unknown> | null
  return n?.[k]
}

test('다음 훈련: 학과 일정 → 공통 회차 → 없음', () => {
  const r1 = { ...base, sessions: [s('2026-03-24', -10), s('2026-04-07', 4), s('2026-03-31', 0)], common_sessions: [] }
  assert.deepEqual([nextTraining(r1)?.kind, (field(r1, 'session') as Session).date], ['dept', '2026-03-31'])
  const r2 = { ...base, sessions: [s('2026-03-24', -200)], common_sessions: [s('2026-09-29', 5, { round: '기본 2차' })] }
  assert.equal(nextTraining(r2)?.kind, 'common')
  assert.equal((field(r2, 'last') as Session).date, '2026-03-24')
  const r3 = { ...base, sessions: [s('2026-03-24', -200)], common_sessions: [s('2026-09-29', -50)] }
  assert.equal(nextTraining(r3)?.kind, 'none')
})

test('그 해 공지가 없으면 nodata, 학과를 못 찾았거나 애매하면 null', () => {
  const r: ScheduleResult = { ...base, year: 2026, requested_year: 2027, no_data_for_requested_year: true, sessions: [s('2026-03-24', -200)] }
  assert.deepEqual([nextTraining(r)?.kind, field(r, 'requestedYear')], ['nodata', 2027])
  assert.equal(nextTraining({ ambiguous: true, candidates: [] }), null)
  assert.equal(nextTraining({ found: false, similar: [] }), null)
})

test('연기신청서로 넘기기: 주소 만들기·읽기', () => {
  const link = deferLink(s('2026-04-07', 4))
  assert.equal(link, '/defer?type=BASIC&date=2026-04-07')
  assert.deepEqual(parseDeferPrefill(new URLSearchParams(link.split('?')[1])), { training_type: 'BASIC', training_date: '2026-04-07' })
  assert.equal(parseDeferPrefill(new URLSearchParams('type=HACK&date=2026-04-07')), null)
  assert.equal(parseDeferPrefill(new URLSearchParams('type=BASIC&date=4월7일')), null)
})

test('학과 자동완성 목록: 학부·대학원 합치기', () => {
  const o = departmentOptions([
    { name: '경영학과', college: '경상대학', for: '학부' }, { name: '경영학과', college: '경상대학', for: '대학원' },
    { name: '간호학과', college: '간호대학', for: '학부' },
  ])
  assert.deepEqual(o, [{ name: '간호학과', hint: '간호대학 · 학부' }, { name: '경영학과', hint: '경상대학 · 대학원·학부' }])
})

test('안내 문구·근거 공지', () => {
  assert.deepEqual(studentNotes(['훈련 시간은 09:00~18:00', '훈련 시간은 09:00~18:00', '학부와 대학원 일정이 다를 수 있다. 학생이 어느 쪽인지 확인할 것.']), ['훈련 시간은 09:00~18:00'])
  const r = { sessions: [s('2026-03-24', 1), s('2026-03-31', 2)], common_sessions: [s('2026-09-29', 3, { notice: '2차 공지', notice_date: null })] }
  assert.deepEqual(noticesOf(r), [{ title: '2026년 공지', date: '2026-03-10' }, { title: '2차 공지', date: null }])
})
