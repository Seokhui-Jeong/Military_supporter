import { describe, expect, it } from 'vitest'
import { parseTarget, tabFromHash, tabHash } from './nav'

describe('탭 이동 목적지', () => {
  it('일정 → 연기신청서 날짜 넘기기', () => {
    const t = parseTarget('/defer?type=BASIC&date=2026-04-07')
    expect(t.path).toBe('/defer')
    expect(t.params.get('type')).toBe('BASIC')
    expect(t.params.get('date')).toBe('2026-04-07')
    expect(t.anchor).toBe('')
  })
  it('가이드 일정 칸', () => {
    expect(parseTarget('/guide#schedule')).toMatchObject({ path: '/guide', anchor: 'schedule' })
  })
  it('href ↔ 탭', () => {
    expect(tabHash('/')).toBe('#home')
    expect(tabHash('/defer')).toBe('#defer')
    expect(tabFromHash('#defer')).toBe('/defer')
    expect(tabFromHash('#home')).toBe('/')
    expect(tabFromHash('#schedule')).toBeNull()
    expect(tabFromHash('')).toBeNull()
  })
})
