import { useEffect, useRef, useState } from 'react'
import { sendChat } from '../api.js'
import { KEYS, load, remove, save } from '../storage.js'
import { looksLikeSensitiveNumber } from '../validation.js'

const MAX_HISTORY = 30

/**
 * 화면별 도우미 채팅. 대화 기록은 이 브라우저에만 저장하고, 보낼 때마다 서버에 함께 보낸다.
 *
 * 자동 입력 (선택): 응답에 form_updates({칸 이름: 값})가 있으면 resolveUpdates로 확인한 뒤
 * 미리보기와 「입력 칸에 넣기」 버튼을 보여 주고, 누르면 applyUpdates로 입력 칸에 넣는다.
 * 백엔드가 form_updates를 보내기 전까지는 버튼이 나타나지 않는다.
 */
export default function ChatPanel({ mode, title = '도우미', placeholder, examples = [], emptyText, resolveUpdates, applyUpdates }) {
  const key = KEYS.chat(mode)
  const [messages, setMessages] = useState(() => load(key, []))
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const listRef = useRef(null)

  useEffect(() => {
    save(key, messages.slice(-MAX_HISTORY))
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [key, messages])

  const send = async (text) => {
    const content = text.trim()
    if (!content || busy) return
    if (looksLikeSensitiveNumber(content)) {
      setNotice('군번·주민등록번호 같은 숫자는 보내지 마세요. 군번은 입력 칸에 직접 넣으면 돼요.')
      return
    }
    setNotice('')
    const next = [...messages, { role: 'user', content }].slice(-MAX_HISTORY)
    setMessages(next)
    setInput('')
    setBusy(true)
    try {
      const res = await sendChat(mode, next.map(({ role, content: c }) => ({ role, content: c })))
      let proposal = null
      const updates = res.form_updates
      if (resolveUpdates && updates && typeof updates === 'object' && Object.keys(updates).length) {
        try {
          proposal = await resolveUpdates(updates)
        } catch {
          proposal = null
        }
      }
      setMessages((m) => [...m, { role: 'assistant', content: res.reply, tools: res.tool_calls, proposal }])
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: e.message, failed: true }])
    } finally {
      setBusy(false)
    }
  }

  const apply = (index) => {
    const msg = messages[index]
    if (!applyUpdates || !msg?.proposal) return
    const count = applyUpdates(msg.proposal)
    setMessages((m) => m.map((x, i) => (i === index ? { ...x, applied: count } : x)))
  }

  const clear = () => {
    setMessages([])
    remove(key)
  }

  return (
    <section className="chat" aria-label={title}>
      <div className="chat-head">
        <h2>{title}</h2>
        <button type="button" className="btn-small ghost" onClick={clear} disabled={!messages.length}>대화 지우기</button>
      </div>
      <div className="chat-list" ref={listRef}>
        {messages.length === 0 && (
          <div className="chat-empty">
            <p>{emptyText || '궁금한 점을 편하게 물어보세요.'}</p>
            {examples.map((ex) => (
              <button key={ex} type="button" className="chip" onClick={() => send(ex)}>{ex}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role} ${m.failed ? 'failed' : ''}`}>
            {m.content}
            {m.tools?.length > 0 && <span className="tools">조회: {m.tools.join(', ')}</span>}
            {m.proposal?.rows?.length > 0 && (
              <Proposal proposal={m.proposal} applied={m.applied} onApply={() => apply(i)} />
            )}
          </div>
        ))}
        {busy && <div className="bubble assistant typing">찾는 중…</div>}
      </div>
      {notice && <p className="msg warning chat-notice">{notice}</p>}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        <input
          id={`chat-${mode}`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder || '질문을 입력하세요'}
          autoComplete="off"
        />
        <button type="submit" className="btn" disabled={busy || !input.trim()}>보내기</button>
      </form>
      <p className="help">군번·주민등록번호는 보내지 마세요. 대화는 이 브라우저에만 저장돼요.</p>
    </section>
  )
}

function Proposal({ proposal, applied, onApply }) {
  const okRows = proposal.rows.filter((r) => r.ok)
  return (
    <div className="proposal">
      <p className="proposal-title">입력 칸에 넣을 값</p>
      <ul>
        {proposal.rows.map((r) => (
          <li key={r.key} className={r.ok ? '' : 'skip'}>
            <span className="proposal-label">{r.label}</span>
            <span>{r.ok ? r.valueLabel : `넣지 않음 (${r.reason})`}</span>
          </li>
        ))}
      </ul>
      {applied != null ? (
        <p className="msg ok">{applied}개 항목을 넣었어요. 입력 칸에서 확인하세요.</p>
      ) : (
        <button type="button" className="btn-small" onClick={onApply} disabled={!okRows.length}>
          입력 칸에 넣기 ({okRows.length}개)
        </button>
      )}
    </div>
  )
}
