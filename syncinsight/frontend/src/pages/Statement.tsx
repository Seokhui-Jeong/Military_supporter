import { useCallback, useEffect, useRef, useState } from 'react'
import { TabLink } from '../routes/NavProvider'
import ChatPanel, { type ChatPanelHandle } from '../components/ChatPanel'
import FormPreview, { SignaturePad } from '../components/FormPreview'
import ProfileFields from '../components/ProfileFields'
import ValidationReport from '../components/ValidationReport'
import { validateForm } from '../api/client'
import { extractStatementDraft } from '../lib/answerUpdates'
import { STATEMENT_LAYOUT, toLayoutData } from '../lib/forms/layouts'
import { profileErrors, todayIso, useProfile, type ProfileKey } from '../lib/profile'
import type { ApplyUpdates, ResolveUpdates, StatementForm, ValidationResult, W5H1Key } from '../types'
import { KEYS, load, remove, save } from '../lib/storage'
import { cx, ui } from '../ui'

const PROFILE_KEYS: ProfileKey[] = ['name', 'birth_date', 'email', 'phone']
const PROFILE_LABELS: Partial<Record<ProfileKey, string>> = { name: '성명', birth_date: '생년월일', email: 'E-mail', phone: '휴대폰번호' }

const W5H1: { key: W5H1Key; label: string; placeholder: string }[] = [
  { key: 'when', label: '언제', placeholder: '예: 11월 20일(목) 14:00~16:00' },
  { key: 'where', label: '어디서', placeholder: '예: 서울 코엑스 컨퍼런스룸' },
  { key: 'who', label: '누가', placeholder: '예: 본인 (발표자로)' },
  { key: 'what', label: '무엇을', placeholder: '예: 한국정보과학회 학술대회 논문 발표' },
  { key: 'how', label: '어떻게', placeholder: '예: 현장 참석해 15분 구두 발표' },
  { key: 'why', label: '왜 (훈련에 갈 수 없는 이유)', placeholder: '예: 훈련 시간(09:00~18:00)과 발표 시간이 겹침' },
]
const MAX_REASON = 600

/** 개인사유서 (FR-PS-01~04): 내 정보 + 6하원칙 도우미 + 서명 → 원본 서식 위에 채워 인쇄 */
export default function Statement() {
  const [profile, setField, clearProfile] = useProfile()
  const [form, setForm] = useState<StatementForm>(() => load<StatementForm>(KEYS.statement, { reason_text: '', w5h1: {} }))
  const [writeDate, setWriteDate] = useState(todayIso)
  const [signature, setSignature] = useState('')
  const [result, setResult] = useState<ValidationResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState('')
  const chatRef = useRef<ChatPanelHandle>(null)

  useEffect(() => save(KEYS.statement, form), [form])
  const set = (k: keyof StatementForm, v: string) => setForm((f) => ({ ...f, [k]: v }))
  const setW = (k: W5H1Key, v: string) => setForm((f) => ({ ...f, w5h1: { ...f.w5h1, [k]: v } }))

  const data = toLayoutData({ ...profile, reason_text: form.reason_text, write_date: writeDate, signature })
  const missing = [
    ...PROFILE_KEYS.filter((k) => !profile[k]).map((k) => PROFILE_LABELS[k] ?? k),
    ...(form.reason_text.trim() ? [] : ['개인 사유 내용']),
  ]

  // 6하원칙 → 도우미에게 초안 요청 (성명·연락처는 보내지 않음)
  const w: Partial<Record<W5H1Key, string>> = form.w5h1 || {}
  const filled = W5H1.filter((x) => (w[x.key] || '').trim())
  const askDraft = () => {
    const lines = filled.map((x) => `- ${x.label.split(' ')[0]}: ${(w[x.key] ?? '').trim()}`)
    chatRef.current?.send(`다음 6하원칙 내용으로 개인사유서 「개인 사유 내용」 초안을 써 주세요.\n${lines.join('\n')}`)
    document.getElementById('chat-PERSONAL_STATEMENT')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const askReview = () => {
    chatRef.current?.send(`제가 쓴 개인사유서 사유 문장을 6하원칙으로 검토해 주세요.\n${form.reason_text.trim()}`)
    document.getElementById('chat-PERSONAL_STATEMENT')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  // 도우미 답변의 초안 → 「사유 내용에 넣기」
  const extractUpdates = useCallback((text: string) => {
    const draft = extractStatementDraft(text)
    return draft ? { reason_text: draft } : null
  }, [])
  const resolveUpdates = useCallback<ResolveUpdates>(async (u) => {
    const draft = String(u.reason_text ?? '')
    return { rows: [{ key: 'reason_text', label: '사유 내용', ok: true, value: draft, valueLabel: draft.length > 60 ? `${draft.slice(0, 60)}…` : draft }] }
  }, [])
  const applyUpdates = useCallback<ApplyUpdates>((p) => {
    const row = p.rows.find((r) => r.ok && r.key === 'reason_text')
    if (!row) return 0
    setForm((f) => ({ ...f, reason_text: (row.value ?? '').slice(0, MAX_REASON) }))
    return 1
  }, [])

  const check = async () => {
    setChecking(true)
    setCheckError('')
    try {
      setResult(await validateForm('PERSONAL_STATEMENT', { ...profile, reason_text: form.reason_text, write_date: writeDate, signature: signature ? '있음' : '' }))
    } catch (e) {
      setCheckError(e instanceof Error ? e.message : String(e))
    } finally {
      setChecking(false)
    }
  }

  const resetAll = () => {
    setForm({ reason_text: '', w5h1: {} })
    remove(KEYS.statement)
    setSignature('')
    setResult(null)
  }

  const pErr = profileErrors(profile, PROFILE_KEYS)

  return (
    <div>
      <h1 className={ui.h1}>개인사유서</h1>
      <section className={ui.guideBox}>
        <ul>
          <li>개인사유서는 「기타 부득이한 사유」로 연기를 신청할 때 내는 <strong>보조 서류</strong>예요. 이것만으로 연기가 인정되지 않을 수 있어요.</li>
          <li>사실을 증명할 서류(초청장, 발표 일정표, 재직·참가 확인서 등)를 함께 준비하세요.</li>
          <li>학교 기본훈련은 예비군홈페이지(yebigun1.mil.kr) 연기신청에 첨부해요. 연기 마감·필요 서류는 <TabLink to="/defer" className={ui.link}>연기신청서</TabLink> 화면에서 확인하세요.</li>
        </ul>
      </section>

      <div className={ui.split}>
        <section className={ui.formArea} aria-label="개인사유서 작성">
          <ProfileFields profile={profile} setField={setField} keys={PROFILE_KEYS} required={PROFILE_KEYS} onClear={clearProfile} />

          <fieldset>
            <legend>개인 사유 내용 (6하원칙)</legend>
            <p className={ui.help}>아는 만큼 적고 「도우미에게 초안 요청」을 누르면 도우미가 문장으로 만들어 줘요. 이름·연락처는 보내지 않아요.</p>
            <div className={ui.w5h1}>
              {W5H1.map((x) => (
                <div className={ui.field} key={x.key}>
                  <label htmlFor={`w-${x.key}`}>{x.label}</label>
                  <input id={`w-${x.key}`} value={w[x.key] || ''} placeholder={x.placeholder} onChange={(e) => setW(x.key, e.target.value)} autoComplete="off" />
                </div>
              ))}
            </div>
            <div className={ui.actions}>
              <button type="button" className={ui.btnSmall} onClick={askDraft} disabled={filled.length < 2}>도우미에게 초안 요청</button>
              <span className={ui.help}>{filled.length < 2 ? '두 칸 이상 적어 주세요.' : `${filled.length}개 항목을 보내요.`}</span>
            </div>
            <div className={cx(ui.field, 'mt-3')}>
              <label htmlFor="reason_text">사유 내용 <span className={ui.req} aria-label="필수">*</span></label>
              <textarea
                id="reason_text"
                rows={7}
                maxLength={MAX_REASON}
                value={form.reason_text}
                placeholder="본인은 2026년 11월 20일(목) 14시 서울 코엑스에서 열리는 … 이에 예비군 훈련 연기를 요청드립니다."
                onChange={(e) => set('reason_text', e.target.value)}
              />
              <p className={ui.counter}>{form.reason_text.length} / {MAX_REASON}자</p>
            </div>
            <button type="button" className={ui.btnGhost} onClick={askReview} disabled={form.reason_text.trim().length < 10}>도우미에게 문장 검토 요청</button>
          </fieldset>

          <fieldset>
            <legend>작성일·서명</legend>
            <div className={ui.grid}>
              <div className={ui.field}>
                <label htmlFor="write_date">작성일</label>
                <input id="write_date" type="date" value={writeDate} onChange={(e) => setWriteDate(e.target.value || todayIso())} />
                <p className={ui.help}>오늘 날짜가 자동으로 들어가요.</p>
              </div>
            </div>
            <div className={cx(ui.field, 'mt-3')}>
              <label>서명 (선택)</label>
              <SignaturePad value={signature} onChange={setSignature} />
              <p className={ui.help}>비워 두면 출력한 뒤 직접 서명하거나 도장을 찍으면 돼요.</p>
            </div>
          </fieldset>

          <div className={ui.actions}>
            <button type="button" className={ui.btn} onClick={check} disabled={checking}>{checking ? '검사 중…' : '입력 검사'}</button>
            <button type="button" className={ui.btnGhost} onClick={resetAll}>사유·서명 지우기</button>
          </div>
          <p className={ui.help}>검사할 때 입력값을 서버로 보내 검사만 하고 저장하지 않아요.</p>
          {Object.keys(pErr).length > 0 && <p className={ui.msgError}>내 정보 형식을 확인하세요: {Object.values(pErr).join(' ')}</p>}
          {checkError && <p className={ui.msgError}>{checkError}</p>}
          <ValidationReport result={result} onAiCheck={form.reason_text.trim() ? askReview : undefined} />
        </section>

        <ChatPanel
          ref={chatRef}
          mode="PERSONAL_STATEMENT"
          title="개인사유서 도우미"
          placeholder="예: 11월 20일에 학회 발표가 있어요"
          examples={['11월 20일 학회에서 논문 발표가 있어 훈련에 못 가요', '취업 면접이 훈련날과 겹쳐요. 어떻게 써야 해요?']}
          emptyText="사정을 편하게 적으면 6하원칙에 맞춰 질문하고 문장을 만들어 드려요. 초안은 버튼 한 번으로 사유 내용에 넣을 수 있어요."
          extractUpdates={extractUpdates}
          resolveUpdates={resolveUpdates}
          applyUpdates={applyUpdates}
        />
      </div>

      <FormPreview layout={STATEMENT_LAYOUT} data={data} title="개인사유서 미리보기" missing={missing} />
    </div>
  )
}
