import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ChatPanel from '../components/ChatPanel.jsx'
import CopyButton from '../components/CopyButton.jsx'
import FormField from '../components/FormField.jsx'
import { getCodes, getFormFields } from '../api.js'
import { KEYS, load, remove, save } from '../storage.js'
import { digitsOnly, validatePortalReport } from '../validation.js'

const GROUPS = [
  { title: '복무 정보', keys: ['branch', 'rank', 'reserve_type', 'discharge_type', 'mos', 'corps', 'discharge_position', 'discharge_unit', 'mil_number'] },
  { title: '날짜', keys: ['enlist_date', 'discharge_date', 'transfer_date'] },
  { title: '전입 정보', keys: ['transfer_reason'] },
]
const STATIC_CODES = ['BRANCH', 'RANK', 'RESERVE_TYPE', 'DISCHARGE_TYPE']
const NO_AUTOFILL = { mil_number: '군번은 직접 입력', }   // 날짜(DATE)도 자동 입력하지 않음

const pick = (list, value) => (list || []).find((o) => o.code === value) || (list || []).find((o) => o.label === value)

export default function PortalReport() {
  const [form, setForm] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [codes, setCodes] = useState({})            // {BRANCH: [...], RANK: [...], MOS: [...], CORPS: [...]}
  const [values, setValues] = useState(() => load(KEYS.portalReport, {}))
  const [touched, setTouched] = useState({})
  const [showAll, setShowAll] = useState(false)
  const [guideOpen, setGuideOpen] = useState(true)

  // 항목 정의 + 고정 드롭박스
  useEffect(() => {
    Promise.all([getFormFields('PORTAL_REPORT'), ...STATIC_CODES.map((c) => getCodes(c))])
      .then(([f, ...lists]) => {
        setForm(f)
        setCodes((prev) => ({ ...prev, ...Object.fromEntries(STATIC_CODES.map((c, i) => [c, lists[i].items])) }))
      })
      .catch((e) => setLoadError(e.message))
  }, [])

  const selectedBranch = codes.BRANCH?.find((o) => o.code === values.branch)
  const selectedRank = codes.RANK?.find((o) => o.code === values.rank)
  const service = selectedBranch?.service
  const rankGroup = selectedRank?.rank_group

  // 주특기: 군 + 신분으로 걸러서 / 병과: 군으로 걸러서
  useEffect(() => {
    if (!service || !rankGroup) return setCodes((c) => ({ ...c, MOS: [] }))
    getCodes('MOS', { service, rankGroup }).then((r) => setCodes((c) => ({ ...c, MOS: r.items }))).catch(() => {})
  }, [service, rankGroup])
  useEffect(() => {
    if (!service) return setCodes((c) => ({ ...c, CORPS: [] }))
    getCodes('CORPS', { service }).then((r) => setCodes((c) => ({ ...c, CORPS: r.items }))).catch(() => {})
  }, [service])

  useEffect(() => save(KEYS.portalReport, values), [values])

  const fields = form?.fields || []
  const fieldMap = useMemo(() => Object.fromEntries(fields.map((f) => [f.field_key, f])), [fields])

  const onChange = (key, v) => {
    // 선택·날짜 칸은 고르는 즉시 검사 결과를 보여 준다 (글자 칸은 칸을 벗어날 때)
    if (fieldMap[key] && fieldMap[key].input_type !== 'TEXT') setTouched((t) => ({ ...t, [key]: true }))
    setValues((prev) => {
      const next = { ...prev, [key]: v }
      if (key === 'branch') { next.mos = ''; next.corps = '' }
      if (key === 'rank') next.mos = ''
      return next
    })
  }
  const onBlur = (key) => {
    setTouched((t) => ({ ...t, [key]: true }))
    if (key === 'mil_number') setValues((p) => ({ ...p, mil_number: digitsOnly(p.mil_number) }))
  }

  const { errors, warnings } = useMemo(() => validatePortalReport(fields, values), [fields, values])
  const visible = (k) => showAll || touched[k]

  const optionsFor = (f) => codes[f.code_type] || []
  const disabledHintFor = (f) => {
    if (f.code_type === 'MOS' && (!service || !rankGroup)) return '군별과 계급을 먼저 고르세요'
    if (f.code_type === 'CORPS' && !service) return '군별을 먼저 고르세요'
    return ''
  }
  const displayValue = (f) => {
    const v = values[f.field_key]
    if (!v) return ''
    if (f.input_type === 'SELECT') return optionsFor(f).find((o) => o.code === v)?.label || ''
    return v
  }

  // ── 도우미 자동 입력 ──────────────────────────────────────────────
  // 비동기 응답 시점의 최신 값을 쓰기 위해 ref에 보관
  const latest = useRef({})
  latest.current = { values, codes, fieldMap }

  /** form_updates를 드롭박스 목록과 대조해 넣을 수 있는 값만 고른다 */
  const resolveUpdates = useCallback(async (updates) => {
    const { values: cur, codes: cs, fieldMap: fm } = latest.current
    const branch = pick(cs.BRANCH, 'branch' in updates ? updates.branch : cur.branch)
    const rank = pick(cs.RANK, 'rank' in updates ? updates.rank : cur.rank)
    const order = Object.keys(fm)
    const rank_ = (k) => (order.includes(k) ? order.indexOf(k) : order.length)  // 모르는 칸은 맨 뒤
    const keys = Object.keys(updates).sort((a, b) => rank_(a) - rank_(b))
    const rows = []
    for (const key of keys) {
      const f = fm[key]
      const raw = updates[key]
      if (!f) { rows.push({ key, label: key, ok: false, reason: '없는 항목' }); continue }
      const base = { key, label: f.label }
      if (NO_AUTOFILL[key]) { rows.push({ ...base, ok: false, reason: NO_AUTOFILL[key] }); continue }
      if (f.input_type === 'DATE') { rows.push({ ...base, ok: false, reason: '날짜는 직접 입력' }); continue }
      if (raw == null || String(raw).trim() === '') { rows.push({ ...base, ok: false, reason: '값 없음' }); continue }
      if (f.input_type !== 'SELECT') {
        const v = String(raw).trim().slice(0, 100)
        rows.push({ ...base, ok: true, value: v, valueLabel: v })
        continue
      }
      let list = cs[f.code_type]
      if (f.code_type === 'MOS') {
        if (!branch || !rank) { rows.push({ ...base, ok: false, reason: '군별·계급이 먼저 필요' }); continue }
        list = (await getCodes('MOS', { service: branch.service, rankGroup: rank.rank_group })).items
      } else if (f.code_type === 'CORPS') {
        if (!branch) { rows.push({ ...base, ok: false, reason: '군별이 먼저 필요' }); continue }
        list = (await getCodes('CORPS', { service: branch.service })).items
      }
      const opt = pick(list, raw)
      rows.push(opt ? { ...base, ok: true, value: opt.code, valueLabel: opt.label } : { ...base, ok: false, reason: '목록에 없는 값' })
    }
    return { rows }
  }, [])

  /** 확인된 값만 입력 칸에 넣는다. 넣은 개수를 돌려준다 */
  const applyUpdates = useCallback((proposal) => {
    const ok = proposal.rows.filter((r) => r.ok)
    setValues((prev) => {
      const next = { ...prev }
      if (ok.some((r) => r.key === 'branch' && r.value !== prev.branch)) { next.mos = ''; next.corps = '' }
      if (ok.some((r) => r.key === 'rank' && r.value !== prev.rank)) next.mos = ''
      for (const r of ok) next[r.key] = r.value
      return next
    })
    setTouched((t) => ({ ...t, ...Object.fromEntries(ok.map((r) => [r.key, true])) }))
    return ok.length
  }, [])

  const errorCount = Object.keys(errors).length
  const warningCount = Object.keys(warnings).length

  const resetAll = () => {
    setValues({})
    setTouched({})
    setShowAll(false)
    remove(KEYS.portalReport)
  }

  return (
    <div className="page">
      <h1>예비군신고</h1>

      <section className="guide-box">
        <button type="button" className="guide-toggle" aria-expanded={guideOpen} onClick={() => setGuideOpen((o) => !o)}>
          신고 전 확인 {guideOpen ? '▲' : '▼'}
        </button>
        {guideOpen && (
          <ul>
            <li>대상: 전역(소집해제) 0~8년차로 복학·편입·신입·재입학한 학생 (7~8년차도 신고)</li>
            <li>제외: 수업연한 초과자, 일반 직장예비군 편성자</li>
            <li>포털 경로: 학생정보서비스 › 학사행정 › 휴복학 및 미래설계상담 › 예비군신고</li>
            <li>신고 후 약 1주 뒤 예비군홈페이지에서 소속부대가 「충남대학교 예비군연대」인지 확인하세요.</li>
          </ul>
        )}
      </section>

      {loadError && <p className="msg error box">{loadError}</p>}

      <div className="split">
        <section className="form-area" aria-label="예비군정보 입력">
          {!form && !loadError && <p>입력 항목을 불러오는 중…</p>}
          {form && GROUPS.map((g) => (
            <fieldset key={g.title}>
              <legend>{g.title}</legend>
              <div className="grid">
                {g.keys.filter((k) => fieldMap[k]).map((k) => {
                  const f = fieldMap[k]
                  return (
                    <FormField
                      key={k}
                      field={f}
                      value={values[k]}
                      onChange={onChange}
                      onBlur={onBlur}
                      options={optionsFor(f)}
                      disabledHint={f.input_type === 'SELECT' ? disabledHintFor(f) : ''}
                      error={visible(k) ? errors[k] : ''}
                      warning={visible(k) ? warnings[k] : ''}
                    />
                  )
                })}
              </div>
            </fieldset>
          ))}
          {form && (
            <div className="actions">
              <button type="button" className="btn" onClick={() => setShowAll(true)}>입력 검사</button>
              {showAll && (
                <span className={errorCount ? 'msg error' : warningCount ? 'msg warning' : 'msg ok'}>
                  {errorCount ? `고쳐야 할 항목 ${errorCount}개` : warningCount ? `확인할 항목 ${warningCount}개` : '모든 항목이 올바르게 입력됐어요.'}
                </span>
              )}
            </div>
          )}
        </section>

        <ChatPanel
          mode="PORTAL_REPORT"
          title="예비군신고 도우미"
          placeholder="예: 공군 병장으로 만기전역, 항공기 정비"
          examples={['공군 병장으로 만기전역했고 항공기 정비를 했어요', '육군 상병 의가사 전역이에요. 역종은 뭘 골라요?']}
          emptyText="복무 내용을 편하게 적으면 포털에 넣을 값을 찾아 드려요."
          resolveUpdates={resolveUpdates}
          applyUpdates={applyUpdates}
        />
      </div>

      {form && (
        <section className="summary" aria-label="포털 입력용 요약">
          <div className="summary-head">
            <h2>포털 입력용 요약</h2>
            <button type="button" className="btn-small ghost" onClick={resetAll}>전체 삭제</button>
          </div>
          <p className="help">포털 화면 순서대로예요. 값을 복사해 포털에 붙여 넣거나 같은 항목을 고르세요. 「신고」 버튼은 직접 누르세요.</p>
          <table>
            <tbody>
              {fields.map((f) => (
                <tr key={f.field_key}>
                  <th scope="row">{f.label}</th>
                  <td>{displayValue(f) || <span className="empty">비어 있음</span>}</td>
                  <td className="copy-cell"><CopyButton text={displayValue(f)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
