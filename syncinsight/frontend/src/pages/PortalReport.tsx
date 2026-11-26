import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import CertificateUpload from '../components/CertificateUpload'
import ChatPanel from '../components/ChatPanel'
import PortalAutofill from '../components/PortalAutofill'
import CopyButton from '../components/CopyButton'
import FormField from '../components/FormField'
import type { ChatPanelHandle } from '../components/ChatPanel'
import { getCodes, getFormFields } from '../api/client'
import type { ApplyUpdates, CodeOption, CodeType, FormField as Field, FormFieldsResponse, ProposalRow, ResolveUpdates, Values } from '../types'
import { parseAnswerUpdates } from '../lib/answerUpdates'
import { matchMos, matchOption } from '../lib/matchOption'
import { KEYS, load, remove, save } from '../lib/storage'
import { digitsOnly, validatePortalReport } from '../lib/validation'
import { ui } from '../ui'

const GROUPS = [
  { title: '복무 정보', keys: ['branch', 'rank', 'reserve_type', 'discharge_type', 'mos', 'corps', 'discharge_position', 'discharge_unit', 'mil_number'] },
  { title: '날짜', keys: ['enlist_date', 'discharge_date', 'transfer_date'] },
  { title: '전입 정보', keys: ['transfer_reason'] },
]
const STATIC_CODES: CodeType[] = ['BRANCH', 'RANK', 'RESERVE_TYPE', 'DISCHARGE_TYPE']
type Codes = Partial<Record<CodeType, CodeOption[]>>
// 도우미 답변으로는 군번·날짜를 넣지 않는다 (병적증명서에서 읽은 값은 미리보기 확인 후 넣음)
const NO_AUTOFILL: Record<string, string> = { mil_number: '군번은 직접 입력' }
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/
const TRANSFER_HELP = '예비군신고를 하는 날을 적어요. 오늘 날짜가 자동으로 들어가요 (신고하는 날이 다르면 고치세요).'

/** 이 컴퓨터 기준 오늘 (YYYY-MM-DD) */
function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 저장된 값을 불러오며, 전입일자를 직접 고친 적이 없으면 오늘로 맞춘다 (전입일자 = 신고하는 날) */
function loadValues(): Values {
  const v = load<Values>(KEYS.portalReport, {})
  if (!v._transfer_date_manual) v.transfer_date = todayIso()
  return v
}

const show = (raw: unknown): string => (raw && typeof raw === 'object' ? [(raw as { code?: string }).code, (raw as { name?: string }).name].filter(Boolean).join(' ') : String(raw ?? ''))

const pick = (list: CodeOption[] | undefined, value: string | undefined): CodeOption | undefined => (list || []).find((o) => o.code === value) || (list || []).find((o) => o.label === value)

export default function PortalReport() {
  const [form, setForm] = useState<FormFieldsResponse | null>(null)
  const [loadError, setLoadError] = useState('')
  const [codes, setCodes] = useState<Codes>({})            // {BRANCH: [...], RANK: [...], MOS: [...], CORPS: [...]}
  const [values, setValues] = useState<Values>(loadValues)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [showAll, setShowAll] = useState(false)
  const [guideOpen, setGuideOpen] = useState(true)

  // 항목 정의 + 고정 드롭박스
  useEffect(() => {
    Promise.all([getFormFields('PORTAL_REPORT'), ...STATIC_CODES.map((c) => getCodes(c))])
      .then(([f, ...lists]) => {
        setForm(f)
        setCodes((prev) => ({ ...prev, ...Object.fromEntries(STATIC_CODES.map((c, i) => [c, lists[i].items])) }))
      })
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)))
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

  const fields = useMemo(() => form?.fields || [], [form])
  const fieldMap = useMemo<Record<string, Field>>(() => Object.fromEntries(fields.map((f) => [
    f.field_key,
    f.field_key === 'transfer_date' ? { ...f, help_text: TRANSFER_HELP } : f,
  ])), [fields])

  const onChange = (key: string, v: string) => {
    // 선택·날짜 칸은 고르는 즉시 검사 결과를 보여 준다 (글자 칸은 칸을 벗어날 때)
    if (fieldMap[key] && fieldMap[key].input_type !== 'TEXT') setTouched((t) => ({ ...t, [key]: true }))
    setValues((prev) => {
      const next = { ...prev, [key]: v }
      if (key === 'branch') { next.mos = ''; next.corps = '' }
      if (key === 'rank') next.mos = ''
      if (key === 'transfer_date') next._transfer_date_manual = v ? '1' : ''   // 비우면 다음에 다시 오늘로
      return next
    })
  }
  const onBlur = (key: string) => {
    setTouched((t) => ({ ...t, [key]: true }))
    if (key === 'mil_number') setValues((p) => ({ ...p, mil_number: digitsOnly(p.mil_number) }))
  }

  const { errors, warnings } = useMemo(() => validatePortalReport(fields, values), [fields, values])
  const visible = (k: string) => showAll || touched[k]

  const optionsFor = (f: Field): CodeOption[] => (f.code_type ? codes[f.code_type] : undefined) || []
  const disabledHintFor = (f: Field) => {
    if (f.code_type === 'MOS' && (!service || !rankGroup)) return '군별과 계급을 먼저 고르세요'
    if (f.code_type === 'CORPS' && !service) return '군별을 먼저 고르세요'
    return ''
  }
  const displayValue = (f: Field) => {
    const v = values[f.field_key]
    if (!v) return ''
    if (f.input_type === 'SELECT') return optionsFor(f).find((o) => o.code === v)?.label || ''
    return v
  }

  // ── 도우미 자동 입력 ──────────────────────────────────────────────
  // 비동기 응답 시점의 최신 값을 쓰기 위해 ref에 보관
  const latest = useRef<{ values: Values; codes: Codes; fieldMap: Record<string, Field> }>({ values: {}, codes: {}, fieldMap: {} })
  latest.current = { values, codes, fieldMap }

  /**
   * 자동 입력 후보를 드롭박스 목록과 대조해 넣을 수 있는 값만 고른다.
   * updates = {field_key: 값} (mos는 {code,name}도 가능), source = 'chat'(도우미 답변) | 'certificate'(병적증명서)
   */
  const resolveUpdates = useCallback<ResolveUpdates>(async (updates, { source = 'chat' } = {}) => {
    const fromCert = source === 'certificate'
    const { values: cur, codes: cs, fieldMap: fm } = latest.current
    const branch = 'branch' in updates ? matchOption(cs.BRANCH, updates.branch) : pick(cs.BRANCH, cur.branch)
    const rank = 'rank' in updates ? matchOption(cs.RANK, updates.rank) : pick(cs.RANK, cur.rank)
    const order = Object.keys(fm)
    const rank_ = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length)  // 모르는 칸은 맨 뒤
    const rows: ProposalRow[] = []
    let mosOpt: CodeOption | null = null
    for (const key of Object.keys(updates)) {
      const f = fm[key]
      const raw = updates[key]
      if (!f) { rows.push({ key, label: key, ok: false, reason: '없는 항목' }); continue }
      const base = { key, label: f.label }
      if (!fromCert && NO_AUTOFILL[key]) { rows.push({ ...base, ok: false, reason: NO_AUTOFILL[key] }); continue }
      if (raw == null || show(raw).trim() === '') { rows.push({ ...base, ok: false, reason: '값 없음' }); continue }
      if (f.input_type === 'DATE') {
        if (!fromCert) rows.push({ ...base, ok: false, reason: '날짜는 직접 입력' })
        else if (ISO_DATE.test(String(raw))) rows.push({ ...base, ok: true, value: String(raw), valueLabel: String(raw) })
        else rows.push({ ...base, ok: false, reason: '날짜를 읽지 못함' })
        continue
      }
      if (f.input_type !== 'SELECT') {
        const v = show(raw).trim().slice(0, 100)
        rows.push({ ...base, ok: true, value: v, valueLabel: v })
        continue
      }
      let opt: CodeOption | null = null
      if (f.code_type === 'MOS') {
        if (!branch?.service || !rank?.rank_group) { rows.push({ ...base, ok: false, reason: '군별·계급이 먼저 필요' }); continue }
        const list = (await getCodes('MOS', { service: branch.service, rankGroup: rank.rank_group })).items
        opt = matchMos(list, raw as string | { code?: string; name?: string })
        mosOpt = opt
      } else if (f.code_type === 'CORPS') {
        if (!branch?.service) { rows.push({ ...base, ok: false, reason: '군별이 먼저 필요' }); continue }
        opt = matchOption((await getCodes('CORPS', { service: branch.service })).items, raw)
      } else {
        opt = matchOption(f.code_type ? cs[f.code_type] : undefined, raw)
      }
      rows.push(opt
        ? { ...base, ok: true, value: opt.code, valueLabel: opt.label }
        : { ...base, ok: false, reason: `목록에서 못 찾음: ${show(raw)}` })
    }

    // 병과가 따로 없으면 고른 주특기의 연결 병과로 채운다
    if (fm.corps && !('corps' in updates) && branch?.service && (mosOpt || (fromCert && 'mos' in updates))) {
      const linked = (mosOpt as CodeOption | null)?.linked_corps
      const corps = linked
        ? matchOption((await getCodes('CORPS', { service: branch.service })).items, linked)
        : null
      if (corps) rows.push({ key: 'corps', label: fm.corps.label, ok: true, value: corps.code, valueLabel: corps.label, note: '(주특기에서)' })
      else if (fromCert) rows.push({ key: 'corps', label: fm.corps.label, ok: false, reason: mosOpt ? '연결 병과를 목록에서 못 찾음' : '주특기를 먼저 찾아야 함' })
    }
    rows.sort((a, b) => rank_(a.key) - rank_(b.key))
    return { rows }
  }, [])

  /** 도우미 답변 글의 「항목: 값」 정리표 → {field_key: 값} */
  const extractUpdates = useCallback((text: string) => parseAnswerUpdates(text, Object.values(latest.current.fieldMap)), [])

  const chatRef = useRef<ChatPanelHandle>(null)
  const askHelper = useCallback((text: string) => {
    chatRef.current?.send(text)
    document.getElementById('chat-PORTAL_REPORT')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [])

  /** 확인된 값만 입력 칸에 넣는다. 넣은 개수를 돌려준다 */
  const applyUpdates = useCallback<ApplyUpdates>((proposal) => {
    const ok = proposal.rows.filter((r) => r.ok)
    setValues((prev) => {
      const next = { ...prev }
      if (ok.some((r) => r.key === 'branch' && r.value !== prev.branch)) { next.mos = ''; next.corps = '' }
      if (ok.some((r) => r.key === 'rank' && r.value !== prev.rank)) next.mos = ''
      for (const r of ok) next[r.key] = r.value ?? ''
      return next
    })
    setTouched((t) => ({ ...t, ...Object.fromEntries(ok.map((r) => [r.key, true])) }))
    return ok.length
  }, [])

  const errorCount = Object.keys(errors).length
  const warningCount = Object.keys(warnings).length

  const resetAll = () => {
    setValues({ transfer_date: todayIso() })
    setTouched({})
    setShowAll(false)
    remove(KEYS.portalReport)
  }

  return (
    <div>
      <h1 className={ui.h1}>예비군신고</h1>

      <section className={ui.guideBox}>
        <button type="button" className={ui.guideToggle} aria-expanded={guideOpen} onClick={() => setGuideOpen((o) => !o)}>
          신고 전 확인 {guideOpen ? '▲' : '▼'}
        </button>
        {guideOpen && (
          <ul>
            <li>대상: 전역(소집해제) 0~8년차로 복학·편입·신입·재입학한 학생 (7~8년차도 신고)</li>
            <li>제외: 수업연한 초과자, 일반 직장예비군 편성자</li>
            <li>신입생·편입생은 학번을 받은 뒤에 신고하세요.</li>
            <li>신고 방법: 포털(인터넷) 또는 충남대학교 예비군연대 방문</li>
            <li>포털 경로: 학생정보서비스 › 학사행정 › 휴복학 및 미래설계상담 › 예비군신고</li>
            <li>미리 준비: 전화번호 2개 이상(휴대폰·집전화 등), 이메일 — 신고 화면에서 연락처도 확인하세요.</li>
            <li>전입일자는 신고하는 날이에요. 아래 칸에 오늘 날짜가 자동으로 들어가요.</li>
            <li>신고 후 약 1주 뒤 예비군홈페이지에서 소속부대가 「충남대학교 예비군연대」인지 확인하세요.</li>
          </ul>
        )}
      </section>

      {loadError && <p className={ui.msgBox}>{loadError}</p>}

      <div className={ui.split}>
        <section className={ui.formArea} aria-label="예비군정보 입력">
          {!form && !loadError && <p className="my-4">입력 항목을 불러오는 중…</p>}
          {form && <CertificateUpload resolveUpdates={resolveUpdates} applyUpdates={applyUpdates} onAskHelper={askHelper} />}
          {form && GROUPS.map((g) => (
            <fieldset key={g.title}>
              <legend>{g.title}</legend>
              <div className={ui.grid}>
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
            <div className={ui.actions}>
              <button type="button" className={ui.btn} onClick={() => setShowAll(true)}>입력 검사</button>
              {showAll && (
                <span className={errorCount ? ui.msgError : warningCount ? ui.msgWarning : ui.msgOk}>
                  {errorCount ? `고쳐야 할 항목 ${errorCount}개` : warningCount ? `확인할 항목 ${warningCount}개` : '모든 항목이 올바르게 입력됐어요.'}
                </span>
              )}
            </div>
          )}
        </section>

        <ChatPanel
          ref={chatRef}
          mode="PORTAL_REPORT"
          title="예비군신고 도우미"
          placeholder="예: 공군 병장으로 만기전역, 항공기 정비"
          examples={['공군 병장으로 만기전역했고 항공기 정비를 했어요', '육군 상병 의가사 전역이에요. 역종은 뭘 골라요?']}
          emptyText="복무 내용을 편하게 적으면 포털에 넣을 값을 찾아 드려요. 답변에 정리된 값은 버튼 한 번으로 입력 칸에 넣을 수 있어요."
          resolveUpdates={resolveUpdates}
          applyUpdates={applyUpdates}
          extractUpdates={extractUpdates}
        />
      </div>

      {form && (
        <section className={ui.summary} aria-label="포털 입력용 요약">
          <div className={ui.summaryHead}>
            <h2 className={ui.h2}>포털 입력용 요약</h2>
            <button type="button" className={ui.btnGhost} onClick={resetAll}>전체 삭제</button>
          </div>
          <p className={ui.help}>포털 화면 순서대로예요. 값을 복사해 포털에 붙여 넣거나 같은 항목을 고르세요. 「신고」 버튼은 직접 누르세요.</p>
          <PortalAutofill
            values={Object.fromEntries(fields.map((f) => [f.field_key, values[f.field_key] || '']))}
            labels={Object.fromEntries(fields.map((f) => [f.field_key, displayValue(f)]))}
          />
          <table className={ui.summaryTable}>
            <tbody>
              {fields.map((f) => (
                <tr key={f.field_key}>
                  <th scope="row">{f.label}</th>
                  <td>{displayValue(f) || <span className={ui.empty}>비어 있음</span>}</td>
                  <td className={ui.copyCell}><CopyButton text={displayValue(f)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
