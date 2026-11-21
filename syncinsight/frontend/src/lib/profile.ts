// 내 정보: 연기신청서·개인사유서가 같이 쓰는 인적사항. 이 브라우저에만 저장한다 (FR-CM-01).
import { useEffect, useState } from 'react'
import { KEYS, load, remove, save } from './storage'

export interface ProfileFieldDef {
  label: string
  type?: string
  autoComplete?: string
  placeholder?: string
  inputMode?: 'tel' | 'email' | 'text'
  pattern?: RegExp
  bad?: string
  optional?: boolean
}
export type ProfileKey = 'name' | 'birth_date' | 'phone' | 'email' | 'tel' | 'address'
export type Profile = Partial<Record<ProfileKey, string>>

export const PROFILE_FIELDS: Record<ProfileKey, ProfileFieldDef> = {
  name: { label: '성명', autoComplete: 'name' },
  birth_date: { label: '생년월일', type: 'date' },
  phone: { label: '휴대폰번호', placeholder: '010-0000-0000', inputMode: 'tel', pattern: /^01[016789]-?\d{3,4}-?\d{4}$/, bad: '010-0000-0000 형식으로 적어 주세요.' },
  email: { label: 'E-mail', type: 'email', placeholder: 'name@example.com', pattern: /^[^@\s]+@[^@\s]+\.[^@\s]+$/, bad: '이메일 형식이 아니에요.' },
  tel: { label: '전화번호(유선)', placeholder: '042-000-0000', inputMode: 'tel', pattern: /^0\d{1,2}-?\d{3,4}-?\d{4}$/, bad: '042-000-0000 형식으로 적어 주세요.', optional: true },
  address: { label: '주소', autoComplete: 'street-address' },
}

/** 형식이 틀린 칸만 {key: 메시지} */
export function profileErrors(profile: Profile, keys: readonly ProfileKey[]): Partial<Record<ProfileKey, string>> {
  const out: Partial<Record<ProfileKey, string>> = {}
  for (const k of keys) {
    const f = PROFILE_FIELDS[k]
    const v = (profile[k] || '').trim()
    if (v && f.pattern && !f.pattern.test(v)) out[k] = f.bad
  }
  return out
}

export function useProfile(): [Profile, (k: ProfileKey, v: string) => void, () => void] {
  const [profile, setProfile] = useState<Profile>(() => load<Profile>(KEYS.profile, {}))
  useEffect(() => save(KEYS.profile, profile), [profile])
  const setField = (k: ProfileKey, v: string) => setProfile((p) => ({ ...p, [k]: v }))
  const clear = () => { setProfile({}); remove(KEYS.profile) }
  return [profile, setField, clear]
}

/** 이 컴퓨터 기준 오늘 (YYYY-MM-DD) */
export function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
