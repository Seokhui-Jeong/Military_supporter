import { useState } from 'react'
import { PROFILE_FIELDS, profileErrors, type Profile, type ProfileKey } from '../lib/profile'
import { cx, ui } from '../ui'

interface Props {
  profile: Profile
  setField: (k: ProfileKey, v: string) => void
  /** 보여 줄 칸 (PROFILE_FIELDS의 키) */
  keys: readonly ProfileKey[]
  /** 비우면 안 되는 칸 */
  required?: readonly ProfileKey[]
  onClear?: () => void
}

/** 내 정보 입력 칸 (연기신청서·개인사유서 공통). 값은 이 브라우저에만 저장된다. */
export default function ProfileFields({ profile, setField, keys, required = [], onClear }: Props) {
  const [touched, setTouched] = useState<Partial<Record<ProfileKey, boolean>>>({})
  const errors = profileErrors(profile, keys)
  return (
    <fieldset>
      <legend>내 정보</legend>
      <p className={ui.help}>이 브라우저에만 저장되고, 연기신청서·개인사유서에 같이 쓰여요.</p>
      <div className={ui.grid}>
        {keys.map((k) => {
          const f = PROFILE_FIELDS[k]
          const id = `p-${k}`
          const err = touched[k] && errors[k]
          return (
            <div key={k} className={cx(ui.field, err && ui.fieldError, k === 'address' && ui.fieldWide)}>
              <label htmlFor={id}>
                {f.label}
                {required.includes(k) && <span className={ui.req} aria-label="필수"> *</span>}
              </label>
              <input
                id={id}
                type={f.type || 'text'}
                value={profile[k] || ''}
                placeholder={f.placeholder}
                inputMode={f.inputMode}
                autoComplete={f.autoComplete || 'off'}
                onChange={(e) => setField(k, e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, [k]: true }))}
                aria-invalid={Boolean(err)}
              />
              {err && <p className={ui.msgError}>{err}</p>}
            </div>
          )
        })}
      </div>
      {onClear && (
        <button type="button" className={ui.btnGhost} onClick={onClear}>내 정보 지우기</button>
      )}
    </fieldset>
  )
}
