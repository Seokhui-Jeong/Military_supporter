import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ChatPanel, { type ChatPanelHandle } from '../components/ChatPanel'
import CopyButton from '../components/CopyButton'
import FormPreview, { SignaturePad } from '../components/FormPreview'
import ProfileFields from '../components/ProfileFields'
import ValidationReport from '../components/ValidationReport'
import { getCodes, getDeadline, getDeferReasons, getFormFields, getTrainingTypes, validateForm } from '../api/client'
import { parseAnswerUpdates } from '../lib/answerUpdates'
import { BASIC_DEFER_LAYOUT, CONFIRM_LAYOUT, CONFIRM_ROWS, DEFER_LAYOUT, toLayoutData } from '../lib/forms/layouts'
import { windowText } from '../lib/deferWindow'
import { matchOption, norm } from '../lib/matchOption'
import { profileErrors, todayIso, useProfile, type ProfileKey } from '../lib/profile'
import type { ApplyUpdates, CodeType, CodesResponse, Deadline, DeferForm, DeferReason, FormField, ProposalRow, ResolveUpdates, TrainingTypeInfo, ValidationResult, Values } from '../types'
import { fmtDate, parseDeferPrefill } from '../lib/schedule'
import { KEYS, load, remove, save } from '../lib/storage'
import { cx, ui } from '../ui'

const PROFILE_KEYS: ProfileKey[] = ['name', 'birth_date', 'tel', 'phone', 'email', 'address']
const PROFILE_REQUIRED: ProfileKey[] = ['name', 'birth_date', 'phone', 'address']
/** 'YYYY-MM-DD' + n일 */
const addDays = (iso: string, n: number): string => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const MAX_DEFER_DAYS = 60   // 확인서: 동원훈련 시작일부터 최대 60일
const BASIC_PROFILE_KEYS: ProfileKey[] = ['name', 'birth_date', 'phone', 'address']
/** 칸 이름 (비어 있는 칸 안내용) */
const label = (map: Partial<Record<ProfileKey, string>>) => (k: ProfileKey) => map[k] ?? k

const EMPTY: DeferForm = { training_type: '', training_date: '', training_end_date: '', reason_code: '', reason_event_date: '', reason_text: '', checked: {}, extra: '', defer_until: '', basic_form: false, householder: '', mil_branch: '', mil_reserve: '', mil_rank: '', mil_number: '', basic_unit: '충남대학교 예비군연대', basic_course: '학교 기본훈련(8시간)', basic_place: '동구 서구 예비군훈련장', defer_from: '', defer_to: '', unit: '', notice_receiver: '', receiver_relation: '', consent: false }

/** 연기신청서 (FR-DF-01~06): 마감 계산 → 사유·증빙 → 사유 문구 → 학교훈련은 온라인 입력 가이드, 동원훈련은 연기신청서 출력 */
export default function Defer() {
  const [profile, setField, clearProfile] = useProfile()
  const [v, setV] = useState<DeferForm>(() => ({ ...EMPTY, ...load<Partial<DeferForm>>(KEYS.defer, {}) }))
  const [types, setTypes] = useState<TrainingTypeInfo[]>([])
  const [reasons, setReasons] = useState<DeferReason[]>([])
  const [fields, setFields] = useState<FormField[]>([])
  const [loadError, setLoadError] = useState('')
  const [deadline, setDeadline] = useState<Deadline | null>(null)
  const [signature, setSignature] = useState('')
  const [result, setResult] = useState<ValidationResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const chatRef = useRef<ChatPanelHandle>(null)

  useEffect(() => {
    Promise.all([getTrainingTypes(), getDeferReasons(), getFormFields('DEFER_APPLICATION')])
      .then(([t, r, f]) => { setTypes(t.items); setReasons(r.items); setFields(f.fields) })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)))
  }, [])
  useEffect(() => save(KEYS.defer, v), [v])
  const set = <K extends keyof DeferForm>(k: K, val: DeferForm[K]) => setV((p) => ({ ...p, [k]: val }))

  // 훈련 일정(가이드·홈)의 「이 훈련 연기 준비」 → /defer?type=BASIC&date=2026-04-07 로 오면 훈련 종류·날짜를 채운다
  const [params, setParams] = useSearchParams()
  const [fromSchedule, setFromSchedule] = useState('')
  useEffect(() => {
    const pre = parseDeferPrefill(params)
    if (!pre) return
    setV((p) => (p.training_type === pre.training_type && p.training_date === pre.training_date
      ? p : { ...p, ...pre, training_end_date: '', defer_from: '', defer_to: '', defer_until: '' }))
    setFromSchedule(fmtDate({ date: pre.training_date }))
    setParams({}, { replace: true })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!v.training_type || !/^\d{4}-\d{2}-\d{2}$/.test(v.training_date)) return setDeadline(null)
    let alive = true
    getDeadline(v.training_type, v.training_date).then((d) => { if (alive) setDeadline(d) }).catch(() => { if (alive) setDeadline(null) })
    return () => { alive = false }
  }, [v.training_type, v.training_date])

  const reason = reasons.find((r) => r.reason_code === v.reason_code)
  const isMobil = v.training_type === 'MOBIL_3214'
  const evidence = reason ? [...reason.required, ...reason.one_of, ...reason.optional] : []
  const attachments = [...evidence.filter((e) => v.checked[e.name]).map((e) => e.name), ...v.extra.split(',').map((s) => s.trim()).filter(Boolean)].join(', ')

  // ── 도우미 답변 정리표 → 입력 칸 ────────────────────────────────
  const latest = useRef<{ types: TrainingTypeInfo[]; reasons: DeferReason[]; fields: FormField[]; v: DeferForm }>({ types: [], reasons: [], fields: [], v: EMPTY })
  latest.current = { types, reasons, fields, v }
  const extractUpdates = useCallback((text: string) => parseAnswerUpdates(text, latest.current.fields), [])
  const resolveUpdates = useCallback<ResolveUpdates>(async (u) => {
    const { types: ts, reasons: rs, fields: fs } = latest.current
    const fieldLabel = (k: string) => fs.find((f) => f.field_key === k)?.label || k
    const rows: ProposalRow[] = []
    for (const [key, raw] of Object.entries(u)) {
      const base = { key, label: fieldLabel(key) }
      if (key === 'reason_code') {
        const o = matchOption(rs.map((r) => ({ code: r.reason_code, label: r.reason })), raw)
        rows.push(o ? { ...base, ok: true, value: o.code, valueLabel: o.label } : { ...base, ok: false, reason: `목록에서 못 찾음: ${raw}` })
      } else if (key === 'training_type') {
        const o = matchOption(ts.map((t) => ({ code: t.training_type, label: t.name })), raw)
        rows.push(o ? { ...base, ok: true, value: o.code, valueLabel: o.label } : { ...base, ok: false, reason: `목록에서 못 찾음: ${raw}` })
      } else if (['reason_text', 'attachments', 'unit'].includes(key)) {
        const s = String(raw).trim().slice(0, 400)
        rows.push({ ...base, ok: true, value: s, valueLabel: s })
      } else {
        rows.push({ ...base, ok: false, reason: key.endsWith('date') ? '날짜는 직접 입력' : '입력 칸에서 직접 입력' })
      }
    }
    return { rows }
  }, [])
  const applyUpdates = useCallback<ApplyUpdates>((proposal) => {
    const ok = proposal.rows.filter((r) => r.ok)
    setV((p) => {
      const next = { ...p }
      for (const r of ok) {
        if (r.key === 'attachments') continue
        if (r.key === 'reason_text' || r.key === 'reason_code' || r.key === 'unit') next[r.key] = r.value ?? ''
        else if (r.key === 'training_type') next.training_type = (r.value ?? '') as DeferForm['training_type']
        if (r.key === 'reason_code' && r.value !== p.reason_code) { next.checked = {}; next.extra = '' }
      }
      const att = ok.find((r) => r.key === 'attachments')
      if (att) {
        const rs = latest.current.reasons.find((x) => x.reason_code === next.reason_code)
        const evs = rs ? [...rs.required, ...rs.one_of, ...rs.optional] : []
        const checked = { ...next.checked }
        const extra: string[] = []
        for (const name of (att.value ?? '').split(/[,，、]/).map((s) => s.trim()).filter(Boolean)) {
          const hit = evs.find((e) => norm(e.name) === norm(name) || norm(name).includes(norm(e.name)))
          if (hit) checked[hit.name] = true
          else extra.push(name)
        }
        next.checked = checked
        next.extra = extra.join(', ')
      }
      return next
    })
    return ok.length
  }, [])

  const values = useMemo(() => ({
    training_type: v.training_type, training_date: v.training_date, training_end_date: v.training_end_date,
    reason_code: v.reason_code, reason_event_date: v.reason_event_date, reason_text: v.reason_text, attachments,
    ...(isMobil ? { ...Object.fromEntries(PROFILE_KEYS.map((k) => [k, profile[k]])), unit: v.unit, notice_receiver: v.notice_receiver, receiver_relation: v.receiver_relation, signature: signature ? '있음' : '' } : {}),
  }), [v, attachments, isMobil, profile, signature])

  const check = async () => {
    setChecking(true)
    setCheckError('')
    try { setResult(await validateForm('DEFER_APPLICATION', values)) } catch (e) { setCheckError(e instanceof Error ? e.message : String(e)) } finally { setChecking(false) }
  }
  const resetAll = () => { setV(EMPTY); remove(KEYS.defer); setSignature(''); setResult(null) }

  const printData = toLayoutData({ ...profile, ...v, attachments, apply_date: todayIso(), signature })
  // 동원훈련 + 위독·사망·재난 → 연기사유별 확인서(별지 제12호)도 함께 낸다
  const needsConfirm = Boolean(isMobil && reason?.needs_confirmation_form && CONFIRM_ROWS[reason.reason_code] !== undefined)
  const maxUntil = v.training_date ? addDays(v.training_date, MAX_DEFER_DAYS) : ''
  const untilTooLate = Boolean(v.defer_until && maxUntil && v.defer_until > maxUntil)
  // 학교 기본훈련 연기원서(별지 제19호): 예비군신고에 적은 병역사항을 불러온다 (코드 → 이름)
  const [milNote, setMilNote] = useState('')
  const loadMilitary = async () => {
    const r = load<Values>(KEYS.portalReport, {})
    try {
      const [b, k, t] = await Promise.all((['BRANCH', 'RANK', 'RESERVE_TYPE'] as CodeType[]).map((c) => getCodes(c)))
      const codeLabel = (list: CodesResponse, code: string | undefined) => list.items.find((o) => o.code === code)?.label || ''
      const got = { mil_branch: codeLabel(b, r.branch), mil_rank: codeLabel(k, r.rank), mil_reserve: codeLabel(t, r.reserve_type), mil_number: r.mil_number || '' }
      const n = Object.values(got).filter(Boolean).length
      setV((p) => ({ ...p, ...Object.fromEntries(Object.entries(got).filter(([, x]) => x)) }))
      setMilNote(n ? `예비군신고에서 ${n}개를 불러왔어요.` : '예비군신고 화면에 적은 값이 없어요.')
    } catch (e) {
      setMilNote(e instanceof Error ? e.message : String(e))
    }
  }
  const basicData = toLayoutData({ ...printData, defer_from: v.defer_from || v.training_date, defer_to: v.defer_to || v.defer_from || v.training_date })
  const basicMissing = [
    ...BASIC_PROFILE_KEYS.filter((k) => !profile[k]).map(label({ name: '성명', birth_date: '생년월일', phone: '연락처', address: '주소' })),
    ...([['mil_branch', '군별'], ['mil_reserve', '역종'], ['mil_rank', '계급'], ['mil_number', '군번']] as const).filter(([k]) => !v[k]).map(([, l]) => l),
    ...(basicData.defer_from ? [] : ['연기 기간']),
    ...(v.reason_text.trim() ? [] : ['연기 사유']),
  ]
  const confirmMissing = [
    ...(['name', 'birth_date', 'email', 'phone'] as ProfileKey[]).filter((k) => !profile[k]).map(label({ name: '성명', birth_date: '생년월일', email: '전자우편', phone: '휴대전화 번호' })),
    ...(v.defer_until ? [] : ['연기가 필요한 기간']),
  ]
  const missing = [
    ...PROFILE_REQUIRED.filter((k) => !profile[k]).map(label({ name: '성명', birth_date: '생년월일', phone: '휴대전화번호', address: '주소' })),
    ...(v.training_date ? [] : ['훈련 시작일']),
    ...(v.reason_text.trim() ? [] : ['연기 사유 내용']),
  ]
  const pErr = profileErrors(profile, PROFILE_KEYS)
  const dday = deadline && (deadline.days_left === 0 ? 'D-day' : deadline.days_left > 0 ? `D-${deadline.days_left}` : `${-deadline.days_left}일 지남`)

  return (
    <div>
      <h1 className={ui.h1}>연기신청서</h1>
      <section className={ui.guideBox}>
        <ul>
          <li><strong>학교 기본훈련</strong>: 충남대학교 예비군연대가 처리해요. 예비군홈페이지(yebigun1.mil.kr)에서 증빙을 첨부해 온라인으로 신청해요. 아래에서 입력할 문구와 첨부 목록을 정리할 수 있어요.</li>
          <li><strong>3214 동원보충대대 훈련</strong>: 대전·충남지방병무청이 처리해요. 병무청 누리집·앱·FAX·우편·방문으로 신청하며, 아래에서 「병역이행일 등 연기신청서」를 채워 출력할 수 있어요.</li>
          <li>규정에 없는 증빙은 인정되지 않아요. 안내와 검사 결과가 연기 승인을 보장하지는 않아요.</li>
        </ul>
      </section>
      {loadError && <p className={ui.msgBox}>{loadError}</p>}

      <div className={ui.split}>
        <section className={ui.formArea} aria-label="연기 신청 준비">
          <div className={ui.step}>
            <h2>1. 훈련과 마감일</h2>
            {fromSchedule && <p className={ui.msgOk}>훈련 일정에서 {fromSchedule} 훈련을 가져왔어요.</p>}
            <div className={ui.grid}>
              <div className={ui.field}>
                <label htmlFor="d-type">훈련 종류 <span className={ui.req}>*</span></label>
                <select id="d-type" value={v.training_type} onChange={(e) => set('training_type', e.target.value as DeferForm['training_type'])}>
                  <option value="">선택하세요</option>
                  {types.map((t) => <option key={t.training_type} value={t.training_type}>{t.name}</option>)}
                </select>
              </div>
              <div className={ui.field}>
                <label htmlFor="d-date">훈련 시작일 <span className={ui.req}>*</span></label>
                <input id="d-date" type="date" value={v.training_date} onChange={(e) => set('training_date', e.target.value)} />
              </div>
              {isMobil && (
                <div className={ui.field}>
                  <label htmlFor="d-end">훈련 끝나는 날</label>
                  <input id="d-end" type="date" value={v.training_end_date} min={v.training_date} onChange={(e) => set('training_end_date', e.target.value)} />
                  <p className={ui.help}>하루짜리 훈련이면 비워 두세요.</p>
                </div>
              )}
            </div>
            {deadline && (
              <div className={deadline.is_late ? ui.infoCardBad : ui.infoCard}>
                <p>신청 마감: <strong>{deadline.deadline}</strong> <span className={deadline.is_late ? ui.ddayLate : ui.dday}>({dday})</span></p>
                <p>처리 기관: {deadline.handler_org}</p>
                <p>신청 방법: {deadline.apply_channel}</p>
                {deadline.late_rule && <p><strong>마감이 지났어요.</strong> {deadline.late_rule}</p>}
              </div>
            )}
          </div>

          <div className={ui.step}>
            <h2>2. 연기 사유와 증빙</h2>
            <div className={ui.field}>
              <label htmlFor="d-reason">연기 사유 <span className={ui.req}>*</span></label>
              <select id="d-reason" value={v.reason_code} onChange={(e) => setV((p) => ({ ...p, reason_code: e.target.value, checked: {}, extra: '' }))}>
                <option value="">선택하세요</option>
                {reasons.map((r) => <option key={r.reason_code} value={r.reason_code}>{r.reason}</option>)}
              </select>
            </div>
            {reason && (
              <>
                <div className={ui.infoCard}>
                  <p><strong>인정 기준</strong> {reason.criteria}</p>
                  {reason.limit && <p><strong>횟수 제한</strong> {reason.limit}</p>}
                  {reason.time_window && <p><strong>기간 조건</strong> {windowText(reason.time_window)}</p>}
                  {!reason.verified && <p className={ui.help}>이 기준은 공식 문서로 확인 중이에요. 예비군연대에 한 번 더 확인하세요.</p>}
                </div>
                {reason.time_window && (
                  <div className={ui.field}>
                    <label htmlFor="d-event">사유 발생일 (시험일·사망일·결혼일 등)</label>
                    <input id="d-event" type="date" value={v.reason_event_date} onChange={(e) => set('reason_event_date', e.target.value)} />
                  </div>
                )}
                <p className={cx(ui.reportTitle, 'mt-2.5')}>준비할 서류 (준비한 것에 체크)</p>
                <ul className={ui.checkList}>
                  {evidence.map((e) => (
                    <li key={e.name}>
                      <label>
                        <input type="checkbox" checked={Boolean(v.checked[e.name])} onChange={(ev) => set('checked', { ...v.checked, [e.name]: ev.target.checked })} />
                        <span>
                          {e.name}{' '}
                          <span className={ui.help}>
                            {reason.required.includes(e) ? '(필수)' : reason.one_of.includes(e) ? '(이 중 하나)' : '(선택)'}
                            {e.note ? ` ${e.note}` : ''}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                  {evidence.length === 0 && <li className={ui.help}>정해진 서류가 없어요. 사실을 증명할 서류를 준비하세요.</li>}
                </ul>
                {reason.not_accepted.length > 0 && (
                  <div className={ui.infoCardWarn}><p><strong>인정되지 않는 서류</strong> {reason.not_accepted.map((e) => e.name + (e.note ? ` (${e.note})` : '')).join(', ')}</p></div>
                )}
                {reason.needs_personal_statement && (
                  <div className={ui.infoCard}><p>이 사유는 <strong>개인사유서</strong>를 함께 내야 해요. <Link to="/statement" className={ui.link}>개인사유서 쓰러 가기 →</Link></p></div>
                )}
                {reason.needs_confirmation_form && (
                  <div className={ui.infoCard}>
                    {isMobil
                      ? <p>이 사유는 연기신청서와 함께 <strong>「직계 존비속 위독, 재난 등 연기사유별 확인서」(별지 제12호)</strong>를 내야 해요. 4단계에서 함께 채워 출력할 수 있어요.</p>
                      : <p>동원훈련은 이 사유에 <strong>연기사유별 확인서(별지 제12호, 병무청 서식)</strong>가 필요해요. 학교 기본훈련에도 필요한지는 예비군연대에 확인하고, 증빙은 예비군홈페이지에 첨부하세요.</p>}
                  </div>
                )}
                <div className={ui.field}>
                  <label htmlFor="d-extra">그 밖의 첨부 서류</label>
                  <input id="d-extra" value={v.extra} placeholder="쉼표로 구분 (예: 학회 초청장, 발표 일정표)" onChange={(e) => set('extra', e.target.value)} />
                </div>
              </>
            )}
          </div>

          <div className={ui.step}>
            <h2>3. 연기 사유 내용</h2>
            <div className={ui.field}>
              <label htmlFor="d-text">연기 사유 내용 <span className={ui.req}>*</span></label>
              <textarea id="d-text" rows={3} maxLength={300} value={v.reason_text} placeholder="예: 2026년 12월 3일 정보처리기사 실기시험 응시 (수험표 첨부)" onChange={(e) => set('reason_text', e.target.value)} />
              <p className={ui.counter}>{v.reason_text.length} / 300자 · 서식 칸이 작아 2~3줄이면 충분해요.</p>
            </div>
            <p className={ui.help}>도우미에게 사정을 말하면 문구를 만들어 줘요. 답변의 정리표는 버튼 한 번으로 넣을 수 있어요.</p>
          </div>

          <div className={ui.step}>
            <h2>4. 신청 준비</h2>
            {!v.training_type && <p className={ui.help}>훈련 종류를 먼저 고르세요.</p>}
            {v.training_type === 'BASIC' && (
              <>
                <p className="my-4">예비군홈페이지에 로그인해 연기신청 화면에 아래 내용을 붙여 넣고, 서류를 첨부하세요. 신청은 직접 하세요.</p>
                <p className={ui.reportTitle}>연기 사유</p>
                <div className={ui.copyBox}><div>{v.reason_text || <span className={ui.empty}>3단계에서 적어 주세요</span>}</div><CopyButton text={v.reason_text} /></div>
                <p className={ui.reportTitle}>첨부 서류</p>
                <div className={ui.copyBox}><div>{attachments || <span className={ui.empty}>2단계에서 준비한 서류에 체크하세요</span>}</div><CopyButton text={attachments} /></div>
                <a className={ui.btn} href="https://www.yebigun1.mil.kr" target="_blank" rel="noreferrer">예비군홈페이지 열기</a>
                <label className={cx(ui.checkLine, 'mt-3.5')}>
                  <input type="checkbox" checked={v.basic_form} onChange={(e) => set('basic_form', e.target.checked)} />
                  {' '}종이 연기원서도 만들기 — 「예비군 동원 및 교육훈련 연기원서」(향토예비군 설치법 시행규칙 별지 제19호). 예비군중대에 종이로 내거나, 갑작스러운 사유로 전화 신고 뒤 3일 안에 낼 때
                </label>
                {v.basic_form && (
                  <>
                    <ProfileFields profile={profile} setField={setField} keys={BASIC_PROFILE_KEYS} required={BASIC_PROFILE_KEYS} onClear={clearProfile} />
                    <fieldset>
                      <legend>연기원서 항목</legend>
                      <div className={cx(ui.actions, 'mb-2')}>
                        <button type="button" className={ui.btnSmall} onClick={loadMilitary}>예비군신고에 적은 병역사항 불러오기</button>
                        {milNote && <span className={ui.help}>{milNote}</span>}
                      </div>
                      <div className={ui.grid}>
                        {([['householder', '세대주 성명 및 관계', '예: 본인 / 김○○(부)'], ['mil_branch', '군별', '예: 공군'], ['mil_reserve', '역종', '예: 예비역'], ['mil_rank', '계급', '예: 병장'], ['mil_number', '군번', '숫자만'],
                          ['basic_unit', '소속 및 직책', '통지서에 적힌 대로'], ['basic_course', '훈련 과정', '통지서에 적힌 대로'], ['basic_place', '훈련 장소', '통지서에 적힌 대로']] as const).map(([k, l, ph]) => (
                          <div className={ui.field} key={k}>
                            <label htmlFor={`b-${k}`}>{l}</label>
                            <input id={`b-${k}`} value={v[k]} placeholder={ph} inputMode={k === 'mil_number' ? 'numeric' : undefined} autoComplete="off" onChange={(e) => set(k, e.target.value)} />
                          </div>
                        ))}
                        <div className={ui.field}>
                          <label htmlFor="b-from">연기 기간 (시작)</label>
                          <input id="b-from" type="date" value={v.defer_from || v.training_date} onChange={(e) => set('defer_from', e.target.value)} />
                        </div>
                        <div className={ui.field}>
                          <label htmlFor="b-to">연기 기간 (끝)</label>
                          <input id="b-to" type="date" value={v.defer_to || v.defer_from || v.training_date} min={v.defer_from || v.training_date || undefined} onChange={(e) => set('defer_to', e.target.value)} />
                        </div>
                      </div>
                      <p className={ui.help}>소속·훈련 과정·훈련 장소는 교육훈련 소집통지서에 적힌 대로 고치세요. 연기 사유는 3단계 내용이 들어가요.</p>
                    </fieldset>
                    <div className={ui.field}>
                      <label>서명 (선택)</label>
                      <SignaturePad value={signature} onChange={setSignature} />
                    </div>
                  </>
                )}
              </>
            )}
            {isMobil && (
              <>
                <ProfileFields profile={profile} setField={setField} keys={PROFILE_KEYS} required={PROFILE_REQUIRED} onClear={clearProfile} />
                <fieldset>
                  <legend>서식 추가 항목</legend>
                  <div className={ui.grid}>
                    <div className={ui.field}>
                      <label htmlFor="d-unit">입영부대(복무기관)</label>
                      <input id="d-unit" value={v.unit} placeholder="통지서에 적힌 부대" onChange={(e) => set('unit', e.target.value)} />
                    </div>
                    <div className={ui.field}>
                      <label htmlFor="d-recv">통지서 수령인</label>
                      <input id="d-recv" value={v.notice_receiver} placeholder="비워 두면 본인" onChange={(e) => set('notice_receiver', e.target.value)} />
                    </div>
                    <div className={ui.field}>
                      <label htmlFor="d-rel">본인과의 관계</label>
                      <input id="d-rel" value={v.receiver_relation} placeholder="비워 두면 본인" onChange={(e) => set('receiver_relation', e.target.value)} />
                    </div>
                  </div>
                  <label className={ui.checkLine}>
                    <input type="checkbox" checked={v.consent} onChange={(e) => set('consent', e.target.checked)} />
                    {' '}행정정보 공동이용에 동의 (뒤쪽 동의서에 이름·서명을 넣어요. 동의하지 않으면 서류를 직접 내야 해요)
                  </label>
                </fieldset>
                {needsConfirm && (
                  <fieldset>
                    <legend>연기사유별 확인서</legend>
                    <div className={ui.field}>
                      <label htmlFor="d-until">연기가 필요한 마지막 날 <span className={ui.req}>*</span></label>
                      <input id="d-until" type="date" value={v.defer_until} min={v.training_date || undefined} max={maxUntil || undefined} onChange={(e) => set('defer_until', e.target.value)} />
                      <p className={ui.help}>동원훈련 시작일부터 최대 {MAX_DEFER_DAYS}일{maxUntil ? ` (${maxUntil}까지)` : ''}. 연기되면 재입영 동원훈련이나 동원훈련Ⅱ형을 받아야 해요.</p>
                      {untilTooLate && <p className={ui.msgError}>{MAX_DEFER_DAYS}일을 넘었어요. {maxUntil}까지로 고치세요.</p>}
                    </div>
                  </fieldset>
                )}
                <div className={ui.field}>
                  <label>서명 (선택)</label>
                  <SignaturePad value={signature} onChange={setSignature} />
                </div>
                <p className={ui.help}>병무청 누리집(www.mma.go.kr)에서 온라인으로 신청할 수도 있어요.</p>
              </>
            )}
          </div>

          <div className={cx(ui.actions, 'mt-4')}>
            <button type="button" className={ui.btn} onClick={check} disabled={checking || !v.training_type}>{checking ? '검사 중…' : '입력 검사'}</button>
            <button type="button" className={ui.btnGhost} onClick={resetAll}>연기 내용 지우기</button>
          </div>
          <p className={ui.help}>검사할 때 입력값을 서버로 보내 검사만 하고 저장하지 않아요.</p>
          {isMobil && Object.keys(pErr).length > 0 && <p className={ui.msgError}>내 정보 형식을 확인하세요: {Object.values(pErr).join(' ')}</p>}
          {checkError && <p className={ui.msgError}>{checkError}</p>}
          <ValidationReport result={result} />
        </section>

        <ChatPanel
          ref={chatRef}
          mode="DEFER"
          title="연기신청 도우미"
          placeholder="예: 12월 3일 훈련인데 그날 자격증 시험이 있어요"
          examples={['12월 3일 학교 훈련인데 그날 기사 실기시험이 있어요', '할머니가 돌아가셨는데 훈련 연기 되나요?']}
          emptyText="훈련 날짜와 사정을 말하면 마감일, 인정 기준, 필요한 서류를 찾아 드려요. 정리된 값은 버튼 한 번으로 입력 칸에 넣을 수 있어요."
          extractUpdates={extractUpdates}
          resolveUpdates={resolveUpdates}
          applyUpdates={applyUpdates}
        />
      </div>

      {isMobil && <FormPreview layout={DEFER_LAYOUT} data={printData} title="병역이행일 등 연기신청서 미리보기" missing={missing} />}
      {v.training_type === 'BASIC' && v.basic_form && <FormPreview layout={BASIC_DEFER_LAYOUT} data={basicData} title="예비군 동원 및 교육훈련 연기원서 미리보기" missing={basicMissing} />}
      {needsConfirm && <FormPreview layout={CONFIRM_LAYOUT} data={printData} title="연기사유별 확인서 미리보기" missing={untilTooLate ? [...confirmMissing, `연기 기간(${MAX_DEFER_DAYS}일 이내)`] : confirmMissing} />}
    </div>
  )
}
