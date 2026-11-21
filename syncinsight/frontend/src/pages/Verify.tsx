import { useRef, useState, type ChangeEvent } from 'react'
import { TabLink } from '../routes/NavProvider'
import ChatPanel, { type ChatPanelHandle } from '../components/ChatPanel'
import ValidationReport from '../components/ValidationReport'
import { validateForm } from '../api/client'
import { todayIso, type Profile } from '../lib/profile'
import type { DeferForm, FormCode, StatementForm, ValidationResult, Values } from '../types'
import { KEYS, load } from '../lib/storage'
import { digitsOnly } from '../lib/validation'
import { cx, ui } from '../ui'

const SIGN_RULE = ['VR-PS-SIGN-01']        // 서명은 화면에서 확인할 수 없음 (출력 후 직접 확인)

type CheckValues = Record<string, string | undefined>
interface SavedForm { code: FormCode; title: string; link: string; values: CheckValues; has: boolean }

/** 이 브라우저에 저장된 서식 값 */
function savedForms(): SavedForm[] {
  const profile = load<Profile>(KEYS.profile, {})
  const report = load<Values>(KEYS.portalReport, {})
  const defer = load<Partial<DeferForm> | null>(KEYS.defer, null)
  const statement = load<Partial<StatementForm> | null>(KEYS.statement, null)
  const deferValues: CheckValues = !defer ? {} : (() => {
    const att = [...Object.entries(defer.checked || {}).filter(([, on]) => on).map(([n]) => n),
      ...(defer.extra || '').split(',').map((s) => s.trim()).filter(Boolean)].join(', ')
    const base: CheckValues = { training_type: defer.training_type, training_date: defer.training_date, training_end_date: defer.training_end_date,
      reason_code: defer.reason_code, reason_event_date: defer.reason_event_date, reason_text: defer.reason_text, attachments: att }
    return defer.training_type === 'MOBIL_3214'
      ? { ...base, name: profile.name, birth_date: profile.birth_date, tel: profile.tel, phone: profile.phone, email: profile.email, address: profile.address, unit: defer.unit }
      : base
  })()
  return [
    { code: 'PORTAL_REPORT', title: '예비군신고', link: '/report', values: report, has: Object.keys(report).some((k) => !k.startsWith('_') && k !== 'transfer_date' && report[k]) },
    { code: 'DEFER_APPLICATION', title: '연기신청서', link: '/defer', values: deferValues, has: Boolean(defer && (defer.training_type || defer.reason_code || defer.reason_text)) },
    {
      code: 'PERSONAL_STATEMENT', title: '개인사유서', link: '/statement',
      values: { name: profile.name, birth_date: profile.birth_date, email: profile.email, phone: profile.phone, reason_text: statement?.reason_text, write_date: todayIso() },
      has: Boolean(statement?.reason_text),
    },
  ]
}

type StatementKey = 'name' | 'birth_date' | 'email' | 'phone' | 'reason_text' | 'write_date'
type StatementValues = Record<StatementKey, string>
const STATEMENT_LABELS: Record<StatementKey, string> = { name: '성명', birth_date: '생년월일', email: 'E-mail', phone: '휴대폰번호', reason_text: '개인 사유 내용', write_date: '작성일' }

/** 서식 검증 (FR-VF-01~07): 이 도우미에서 작성한 서식 / 직접 쓴 개인사유서 PDF */
export default function Verify() {
  const [tab, setTab] = useState<'saved' | 'upload'>('saved')
  const [results, setResults] = useState<Record<string, ValidationResult>>({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const chatRef = useRef<ChatPanelHandle>(null)
  const forms = savedForms()

  const run = async (code: FormCode, values: CheckValues, key: string = code) => {
    setBusy(key)
    setError('')
    try {
      // 군번은 서버로 보내지 않고 여기서 확인한다 (숫자만 있으면 통과)
      const { mil_number: mil, ...rest } = values
      let r = await validateForm(code, code === 'PORTAL_REPORT' ? rest : values)
      if (code === 'PORTAL_REPORT' && mil && /^\d{7,12}$/.test(digitsOnly(mil))) {
        const errors = r.errors.filter((e) => !(e.fields.length === 1 && e.fields[0] === 'mil_number'))
        r = { ...r, errors, passed: errors.length === 0 }
      }
      setResults((m) => ({ ...m, [key]: r }))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy('')
    }
  }
  const aiCheck = (text: string) => {
    chatRef.current?.send(`제가 쓴 개인사유서 사유 문장을 6하원칙으로 검토해 주세요.\n${text.trim()}`)
    document.getElementById('chat-VERIFY')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div>
      <h1 className={ui.h1}>서식 검증</h1>
      <section className={ui.guideBox}>
        <ul>
          <li>필수 항목 누락, 날짜·전화번호·이메일 형식, 날짜 앞뒤 관계, 연기 사유와 증빙이 맞는지 검사해요.</li>
          <li>결과는 오류(반드시 고침) · 경고(확인 권장) · 통과로 나눠 보여 줘요. <strong>검사를 통과해도 신고·연기 승인이 보장되지는 않아요.</strong></li>
          <li>검사할 때 값은 서버로 보내 검사만 하고 저장하지 않아요. 군번은 보내지 않고 화면에서 확인해요. 올린 파일은 서버로 보내지 않고 이 브라우저 안에서 읽어요.</li>
        </ul>
      </section>

      <div className={ui.split}>
        <section className={ui.formArea} aria-label="검사할 서식">
          <div className={ui.tabs} role="tablist">
            <button type="button" className={ui.tab} role="tab" aria-selected={tab === 'saved'} onClick={() => setTab('saved')}>작성한 서식</button>
            <button type="button" className={ui.tab} role="tab" aria-selected={tab === 'upload'} onClick={() => setTab('upload')}>파일 올리기</button>
          </div>
          {error && <p className={ui.msgError}>{error}</p>}

          {tab === 'saved' && (
            <div className={ui.verifyCards}>
              {forms.map((f) => (
                <div className={ui.verifyCard} key={f.code}>
                  <h3 className={cx(ui.h3, 'mb-1')}>{f.title}</h3>
                  <p className={ui.help}>{f.has ? '이 브라우저에 작성한 내용이 있어요.' : '아직 작성한 내용이 없어요.'}</p>
                  <div className={cx(ui.actions, 'mt-2')}>
                    <button type="button" className={ui.btnSmall} disabled={!f.has || busy === f.code} onClick={() => run(f.code, f.values)}>
                      {busy === f.code ? '검사 중…' : '검사하기'}
                    </button>
                    <TabLink to={f.link} className={ui.link}>{f.has ? '고치러 가기' : '작성하러 가기'}</TabLink>
                  </div>
                  <ValidationReport
                    result={results[f.code] ?? null}
                    hideRules={f.code === 'PERSONAL_STATEMENT' ? SIGN_RULE : []}
                    onAiCheck={f.code === 'PERSONAL_STATEMENT' && f.values.reason_text ? () => aiCheck(f.values.reason_text ?? '') : undefined}
                  />
                  {f.code === 'PERSONAL_STATEMENT' && results[f.code] && <p className={ui.help}>서명은 출력한 서식에서 직접 확인하세요.</p>}
                </div>
              ))}
            </div>
          )}

          {tab === 'upload' && <UploadStatement onRun={(values) => run('PERSONAL_STATEMENT', values, 'upload')} result={results.upload ?? null} busy={busy === 'upload'} onAiCheck={aiCheck} />}
        </section>

        <ChatPanel
          ref={chatRef}
          mode="VERIFY"
          title="검증 도우미"
          placeholder="예: 개인사유서 문장을 붙여 넣고 검토해 달라고 하세요"
          examples={['개인사유서에 6하원칙이 다 들어갔는지 봐 주세요', '질병으로 연기할 때 소견서를 내도 되나요?']}
          emptyText="검사 결과가 무슨 뜻인지, 어떻게 고치면 되는지 물어보세요. 「AI로 6하원칙 확인」을 누르면 사유 문장을 여기로 보내 검토해요."
        />
      </div>
    </div>
  )
}

/** 직접 쓴 개인사유서 PDF 올리기 → 브라우저에서 읽기 → 확인·수정 → 검사 */
interface UploadProps {
  onRun: (values: StatementValues) => void
  result: ValidationResult | null
  busy: boolean
  onAiCheck: (text: string) => void
}

function UploadStatement({ onRun, result, busy, onAiCheck }: UploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'reading' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [values, setValues] = useState<StatementValues | null>(null)

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setStatus('reading')
    setValues(null)
    setMessage('')
    try {
      const { readStatement } = await import('../lib/ocr')
      const r = await readStatement(file, setMessage)
      if (!Object.keys(r.values).length) throw new Error('개인사유서 항목을 찾지 못했어요. 별표 8 서식으로 쓴 PDF인지 확인하세요. (손글씨는 읽지 못해요)')
      setValues({ name: '', birth_date: '', email: '', phone: '', reason_text: '', write_date: '', ...r.values })
      setMessage(r.isStatement ? '' : '개인사유서 제목을 찾지 못했어요. 읽은 값을 꼭 확인하세요.')
      setStatus('done')
    } catch (err) {
      setMessage((err instanceof Error && err.message) || '파일을 읽지 못했어요.')
      setStatus('error')
    }
  }

  return (
    <div>
      <p className="my-4">직접 쓴 <strong>개인사유서 PDF</strong>(한글·워드에서 PDF로 저장한 파일)를 올리면 항목을 읽어 검사해요. 스캔본은 글자 인식으로 읽지만 손글씨는 읽지 못해요.</p>
      <button type="button" className={ui.btn} onClick={() => inputRef.current?.click()} disabled={status === 'reading'}>
        {status === 'reading' ? '읽는 중…' : '개인사유서 PDF 선택'}
      </button>
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={onFile} aria-label="개인사유서 PDF" />
      {message && <p className={status === 'error' ? ui.msgError : ui.msgWarning} role="status">{message}</p>}
      {values && (
        <>
          <p className={cx(ui.reportTitle, 'mt-3')}>읽은 값 (틀린 곳은 고친 뒤 검사하세요)</p>
          <table className={ui.kv}>
            <tbody>
              {(Object.keys(STATEMENT_LABELS) as StatementKey[]).map((k) => (
                <tr key={k}>
                  <th scope="row"><label htmlFor={`u-${k}`}>{STATEMENT_LABELS[k]}</label></th>
                  <td>
                    {k === 'reason_text'
                      ? <textarea className="w-full rounded-[2px] border border-[#767676] bg-white px-0.5 py-px" id={`u-${k}`} rows={5} value={values[k]} onChange={(e) => setValues((v) => (v ? { ...v, [k]: e.target.value } : v))} />
                      : <input className="w-full rounded-[2px] border border-[#767676] bg-white px-0.5 py-px" id={`u-${k}`} value={values[k]} placeholder={k.endsWith('date') ? 'YYYY-MM-DD' : ''} onChange={(e) => setValues((v) => (v ? { ...v, [k]: e.target.value } : v))} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" className={ui.btn} onClick={() => onRun(values)} disabled={busy}>{busy ? '검사 중…' : '검사하기'}</button>
          <ValidationReport result={result} hideRules={SIGN_RULE} onAiCheck={values.reason_text ? () => onAiCheck(values.reason_text) : undefined} />
          {result && <p className={ui.help}>서명은 파일에서 확인하지 못해요. 직접 확인하세요.</p>}
        </>
      )}
    </div>
  )
}
