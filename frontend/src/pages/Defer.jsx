import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import ChatPanel from '../components/ChatPanel.jsx'
import CopyButton from '../components/CopyButton.jsx'
import FormPreview, { SignaturePad } from '../components/FormPreview.jsx'
import ProfileFields from '../components/ProfileFields.jsx'
import ValidationReport from '../components/ValidationReport.jsx'
import { getDeadline, getDeferReasons, getFormFields, getTrainingTypes, validateForm } from '../api.js'
import { parseAnswerUpdates } from '../answerUpdates.js'
import { DEFER_LAYOUT } from '../forms/layouts.js'
import { windowText } from '../deferWindow.js'
import { matchOption, norm } from '../matchOption.js'
import { profileErrors, todayIso, useProfile } from '../profile.js'
import { KEYS, load, remove, save } from '../storage.js'

const PROFILE_KEYS = ['name', 'birth_date', 'tel', 'phone', 'email', 'address']
const PROFILE_REQUIRED = ['name', 'birth_date', 'phone', 'address']
const EMPTY = { training_type: '', training_date: '', training_end_date: '', reason_code: '', reason_event_date: '', reason_text: '', checked: {}, extra: '', unit: '', notice_receiver: '', receiver_relation: '', consent: false }

/** 연기신청서 (FR-DF-01~06): 마감 계산 → 사유·증빙 → 사유 문구 → 학교훈련은 온라인 입력 가이드, 동원훈련은 연기신청서 출력 */
export default function Defer() {
  const [profile, setField, clearProfile] = useProfile()
  const [v, setV] = useState(() => ({ ...EMPTY, ...load(KEYS.defer, {}) }))
  const [types, setTypes] = useState([])
  const [reasons, setReasons] = useState([])
  const [fields, setFields] = useState([])
  const [loadError, setLoadError] = useState('')
  const [deadline, setDeadline] = useState(null)
  const [signature, setSignature] = useState('')
  const [result, setResult] = useState(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const chatRef = useRef(null)

  useEffect(() => {
    Promise.all([getTrainingTypes(), getDeferReasons(), getFormFields('DEFER_APPLICATION')])
      .then(([t, r, f]) => { setTypes(t.items); setReasons(r.items); setFields(f.fields) })
      .catch((e) => setLoadError(e.message))
  }, [])
  useEffect(() => save(KEYS.defer, v), [v])
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }))

  useEffect(() => {
    if (!v.training_type || !/^\d{4}-\d{2}-\d{2}$/.test(v.training_date)) return setDeadline(null)
    let alive = true
    getDeadline(v.training_type, v.training_date).then((d) => alive && setDeadline(d)).catch(() => alive && setDeadline(null))
    return () => { alive = false }
  }, [v.training_type, v.training_date])

  const reason = reasons.find((r) => r.reason_code === v.reason_code)
  const isMobil = v.training_type === 'MOBIL_3214'
  const evidence = reason ? [...reason.required, ...reason.one_of, ...reason.optional] : []
  const attachments = [...evidence.filter((e) => v.checked[e.name]).map((e) => e.name), ...v.extra.split(',').map((s) => s.trim()).filter(Boolean)].join(', ')

  // ── 도우미 답변 정리표 → 입력 칸 ────────────────────────────────
  const latest = useRef({})
  latest.current = { types, reasons, fields, v }
  const extractUpdates = useCallback((text) => parseAnswerUpdates(text, latest.current.fields), [])
  const resolveUpdates = useCallback(async (u) => {
    const { types: ts, reasons: rs, fields: fs } = latest.current
    const label = (k) => fs.find((f) => f.field_key === k)?.label || k
    const rows = []
    for (const [key, raw] of Object.entries(u)) {
      const base = { key, label: label(key) }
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
  const applyUpdates = useCallback((proposal) => {
    const ok = proposal.rows.filter((r) => r.ok)
    setV((p) => {
      const next = { ...p }
      for (const r of ok) {
        if (r.key === 'attachments') continue
        next[r.key] = r.value
        if (r.key === 'reason_code' && r.value !== p.reason_code) { next.checked = {}; next.extra = '' }
      }
      const att = ok.find((r) => r.key === 'attachments')
      if (att) {
        const rs = latest.current.reasons.find((x) => x.reason_code === next.reason_code)
        const evs = rs ? [...rs.required, ...rs.one_of, ...rs.optional] : []
        const checked = { ...next.checked }
        const extra = []
        for (const name of att.value.split(/[,，、]/).map((s) => s.trim()).filter(Boolean)) {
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
    try { setResult(await validateForm('DEFER_APPLICATION', values)) } catch (e) { setCheckError(e.message) } finally { setChecking(false) }
  }
  const resetAll = () => { setV(EMPTY); remove(KEYS.defer); setSignature(''); setResult(null) }

  const printData = { ...profile, ...v, attachments, apply_date: todayIso(), signature }
  const missing = [
    ...PROFILE_REQUIRED.filter((k) => !profile[k]).map((k) => ({ name: '성명', birth_date: '생년월일', phone: '휴대전화번호', address: '주소' }[k])),
    ...(v.training_date ? [] : ['훈련 시작일']),
    ...(v.reason_text.trim() ? [] : ['연기 사유 내용']),
  ]
  const pErr = profileErrors(profile, PROFILE_KEYS)
  const dday = deadline && (deadline.days_left === 0 ? 'D-day' : deadline.days_left > 0 ? `D-${deadline.days_left}` : `${-deadline.days_left}일 지남`)

  return (
    <div className="page">
      <h1>연기신청서</h1>
      <section className="guide-box">
        <ul>
          <li><strong>학교 기본훈련</strong>: 충남대학교 예비군연대가 처리해요. 예비군홈페이지(yebigun1.mil.kr)에서 증빙을 첨부해 온라인으로 신청해요. 아래에서 입력할 문구와 첨부 목록을 정리할 수 있어요.</li>
          <li><strong>3214 동원보충대대 훈련</strong>: 대전·충남지방병무청이 처리해요. 병무청 누리집·앱·FAX·우편·방문으로 신청하며, 아래에서 「병역이행일 등 연기신청서」를 채워 출력할 수 있어요.</li>
          <li>규정에 없는 증빙은 인정되지 않아요. 안내와 검사 결과가 연기 승인을 보장하지는 않아요.</li>
        </ul>
      </section>
      {loadError && <p className="msg error box">{loadError}</p>}

      <div className="split">
        <section className="form-area" aria-label="연기 신청 준비">
          <div className="step">
            <h2>1. 훈련과 마감일</h2>
            <div className="grid">
              <div className="field">
                <label htmlFor="d-type">훈련 종류 <span className="req">*</span></label>
                <select id="d-type" value={v.training_type} onChange={(e) => set('training_type', e.target.value)}>
                  <option value="">선택하세요</option>
                  {types.map((t) => <option key={t.training_type} value={t.training_type}>{t.name}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="d-date">훈련 시작일 <span className="req">*</span></label>
                <input id="d-date" type="date" value={v.training_date} onChange={(e) => set('training_date', e.target.value)} />
              </div>
              {isMobil && (
                <div className="field">
                  <label htmlFor="d-end">훈련 끝나는 날</label>
                  <input id="d-end" type="date" value={v.training_end_date} min={v.training_date} onChange={(e) => set('training_end_date', e.target.value)} />
                  <p className="help">하루짜리 훈련이면 비워 두세요.</p>
                </div>
              )}
            </div>
            {deadline && (
              <div className={`info-card ${deadline.is_late ? 'bad' : ''}`}>
                <p>신청 마감: <strong>{deadline.deadline}</strong> <span className={`dday ${deadline.is_late ? 'late' : ''}`}>({dday})</span></p>
                <p>처리 기관: {deadline.handler_org}</p>
                <p>신청 방법: {deadline.apply_channel}</p>
                {deadline.late_rule && <p><strong>마감이 지났어요.</strong> {deadline.late_rule}</p>}
              </div>
            )}
          </div>

          <div className="step">
            <h2>2. 연기 사유와 증빙</h2>
            <div className="field">
              <label htmlFor="d-reason">연기 사유 <span className="req">*</span></label>
              <select id="d-reason" value={v.reason_code} onChange={(e) => setV((p) => ({ ...p, reason_code: e.target.value, checked: {}, extra: '' }))}>
                <option value="">선택하세요</option>
                {reasons.map((r) => <option key={r.reason_code} value={r.reason_code}>{r.reason}</option>)}
              </select>
            </div>
            {reason && (
              <>
                <div className="info-card">
                  <p><strong>인정 기준</strong> {reason.criteria}</p>
                  {reason.limit && <p><strong>횟수 제한</strong> {reason.limit}</p>}
                  {reason.time_window && <p><strong>기간 조건</strong> {windowText(reason.time_window)}</p>}
                  {!reason.verified && <p className="help">이 기준은 공식 문서로 확인 중이에요. 예비군연대에 한 번 더 확인하세요.</p>}
                </div>
                {reason.time_window && (
                  <div className="field">
                    <label htmlFor="d-event">사유 발생일 (시험일·사망일·결혼일 등)</label>
                    <input id="d-event" type="date" value={v.reason_event_date} onChange={(e) => set('reason_event_date', e.target.value)} />
                  </div>
                )}
                <p className="report-title" style={{ marginTop: 10 }}>준비할 서류 (준비한 것에 체크)</p>
                <ul className="check-list">
                  {evidence.map((e) => (
                    <li key={e.name}>
                      <label>
                        <input type="checkbox" checked={Boolean(v.checked[e.name])} onChange={(ev) => set('checked', { ...v.checked, [e.name]: ev.target.checked })} />
                        <span>
                          {e.name}{' '}
                          <span className="help">
                            {reason.required.includes(e) ? '(필수)' : reason.one_of.includes(e) ? '(이 중 하나)' : '(선택)'}
                            {e.note ? ` ${e.note}` : ''}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                  {evidence.length === 0 && <li className="help">정해진 서류가 없어요. 사실을 증명할 서류를 준비하세요.</li>}
                </ul>
                {reason.not_accepted.length > 0 && (
                  <div className="info-card warn"><p><strong>인정되지 않는 서류</strong> {reason.not_accepted.map((e) => e.name + (e.note ? ` (${e.note})` : '')).join(', ')}</p></div>
                )}
                {reason.needs_personal_statement && (
                  <div className="info-card"><p>이 사유는 <strong>개인사유서</strong>를 함께 내야 해요. <Link to="/statement" className="guide-link">개인사유서 쓰러 가기 →</Link></p></div>
                )}
                {reason.needs_confirmation_form && (
                  <div className="info-card"><p>이 사유는 <strong>연기사유별 확인서(별지 제12호)</strong>가 필요해요. 서식은 예비군연대·병무청에서 받으세요.</p></div>
                )}
                <div className="field">
                  <label htmlFor="d-extra">그 밖의 첨부 서류</label>
                  <input id="d-extra" value={v.extra} placeholder="쉼표로 구분 (예: 학회 초청장, 발표 일정표)" onChange={(e) => set('extra', e.target.value)} />
                </div>
              </>
            )}
          </div>

          <div className="step">
            <h2>3. 연기 사유 내용</h2>
            <div className="field">
              <label htmlFor="d-text">연기 사유 내용 <span className="req">*</span></label>
              <textarea id="d-text" rows={3} maxLength={300} value={v.reason_text} placeholder="예: 2026년 12월 3일 정보처리기사 실기시험 응시 (수험표 첨부)" onChange={(e) => set('reason_text', e.target.value)} />
              <p className="counter">{v.reason_text.length} / 300자 · 서식 칸이 작아 2~3줄이면 충분해요.</p>
            </div>
            <p className="help">도우미에게 사정을 말하면 문구를 만들어 줘요. 답변의 정리표는 버튼 한 번으로 넣을 수 있어요.</p>
          </div>

          <div className="step">
            <h2>4. 신청 준비</h2>
            {!v.training_type && <p className="help">훈련 종류를 먼저 고르세요.</p>}
            {v.training_type === 'BASIC' && (
              <>
                <p>예비군홈페이지에 로그인해 연기신청 화면에 아래 내용을 붙여 넣고, 서류를 첨부하세요. 신청은 직접 하세요.</p>
                <p className="report-title">연기 사유</p>
                <div className="copy-box"><div>{v.reason_text || <span className="empty">3단계에서 적어 주세요</span>}</div><CopyButton text={v.reason_text} /></div>
                <p className="report-title">첨부 서류</p>
                <div className="copy-box"><div>{attachments || <span className="empty">2단계에서 준비한 서류에 체크하세요</span>}</div><CopyButton text={attachments} /></div>
                <a className="btn" href="https://www.yebigun1.mil.kr" target="_blank" rel="noreferrer">예비군홈페이지 열기</a>
              </>
            )}
            {isMobil && (
              <>
                <ProfileFields profile={profile} setField={setField} keys={PROFILE_KEYS} required={PROFILE_REQUIRED} onClear={clearProfile} />
                <fieldset>
                  <legend>서식 추가 항목</legend>
                  <div className="grid">
                    <div className="field">
                      <label htmlFor="d-unit">입영부대(복무기관)</label>
                      <input id="d-unit" value={v.unit} placeholder="통지서에 적힌 부대" onChange={(e) => set('unit', e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="d-recv">통지서 수령인</label>
                      <input id="d-recv" value={v.notice_receiver} placeholder="비워 두면 본인" onChange={(e) => set('notice_receiver', e.target.value)} />
                    </div>
                    <div className="field">
                      <label htmlFor="d-rel">본인과의 관계</label>
                      <input id="d-rel" value={v.receiver_relation} placeholder="비워 두면 본인" onChange={(e) => set('receiver_relation', e.target.value)} />
                    </div>
                  </div>
                  <label className="check-line">
                    <input type="checkbox" checked={v.consent} onChange={(e) => set('consent', e.target.checked)} />
                    {' '}행정정보 공동이용에 동의 (뒤쪽 동의서에 이름·서명을 넣어요. 동의하지 않으면 서류를 직접 내야 해요)
                  </label>
                </fieldset>
                <div className="field">
                  <label>서명 (선택)</label>
                  <SignaturePad value={signature} onChange={setSignature} />
                </div>
                <p className="help">병무청 누리집(www.mma.go.kr)에서 온라인으로 신청할 수도 있어요.</p>
              </>
            )}
          </div>

          <div className="actions" style={{ marginTop: 16 }}>
            <button type="button" className="btn" onClick={check} disabled={checking || !v.training_type}>{checking ? '검사 중…' : '입력 검사'}</button>
            <button type="button" className="btn-small ghost" onClick={resetAll}>연기 내용 지우기</button>
          </div>
          <p className="help">검사할 때 입력값을 서버로 보내 검사만 하고 저장하지 않아요.</p>
          {isMobil && Object.keys(pErr).length > 0 && <p className="msg error">내 정보 형식을 확인하세요: {Object.values(pErr).join(' ')}</p>}
          {checkError && <p className="msg error">{checkError}</p>}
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
    </div>
  )
}
