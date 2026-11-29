import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { ApplyUpdates, ModeCode, Proposal as ProposalData, ResolveUpdates } from '../types'
import { sendChat } from '../api/client'
import Proposal from './Proposal'
import RichText from './RichText'
import { KEYS, load, remove, save } from '../lib/storage'
import { looksLikeSensitiveNumber } from '../lib/validation'
import { cx, ui } from '../ui'

const MAX_HISTORY = 30

interface StoredMessage {
  role: 'user' | 'assistant'
  content: string
  tools?: string[]
  proposal?: ProposalData | null
  applied?: number
  failed?: boolean
}

/** 다른 화면 요소가 질문을 보낼 때 쓰는 손잡이 (ref.current.send) */
export interface ChatPanelHandle {
  send: (text: string) => Promise<void>
}

interface Props {
  mode: ModeCode
  title?: string
  placeholder?: string
  examples?: string[]
  emptyText?: string
  resolveUpdates?: ResolveUpdates
  applyUpdates?: ApplyUpdates
  extractUpdates?: (reply: string) => Record<string, unknown> | null
}

/**
 * 화면별 도우미 채팅. 대화 기록은 이 브라우저에만 저장하고, 보낼 때마다 서버에 함께 보낸다.
 *
 * 자동 입력 (선택): 응답의 form_updates({칸 이름: 값}) 또는, 없으면 extractUpdates(답변 글)로 찾은 값을
 * resolveUpdates로 확인한 뒤 미리보기와 「입력 칸에 넣기」 버튼을 보여 주고, 누르면 applyUpdates로 넣는다.
 * 답변 글에서 찾은 값은 넣을 수 있는 값이 하나라도 있을 때만 보여 준다.
 *
 * ref.current.send(글)로 다른 화면 요소가 질문을 보낼 수 있다 (예: 병적증명서 요약).
 */
const ChatPanel = forwardRef<ChatPanelHandle, Props>(function ChatPanel(
  { mode, title = '도우미', placeholder, examples = [], emptyText, resolveUpdates, applyUpdates, extractUpdates },
  ref,
) {
  const key = KEYS.chat(mode)
  const [messages, setMessages] = useState<StoredMessage[]>(() => load<StoredMessage[]>(key, []))
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    save(key, messages.slice(-MAX_HISTORY))
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight })
  }, [key, messages])

  const send = async (text: string): Promise<void> => {
    const content = text.trim()
    if (!content || busy) return
    if (looksLikeSensitiveNumber(content)) {
      setNotice('군번·주민등록번호 같은 숫자는 보내지 마세요. 군번은 입력 칸에 직접 넣으면 돼요.')
      return
    }
    setNotice('')
    const next: StoredMessage[] = [...messages, { role: 'user' as const, content }].slice(-MAX_HISTORY)
    setMessages(next)
    setInput('')
    setBusy(true)
    try {
      const res = await sendChat(mode, next.map(({ role, content: c }) => ({ role, content: c })))
      let proposal: ProposalData | null = null
      let updates: Record<string, unknown> | null | undefined = res.form_updates
      let fromText = false
      if (!(updates && typeof updates === 'object' && Object.keys(updates).length) && extractUpdates) {
        updates = extractUpdates(res.reply)
        fromText = true
      }
      if (resolveUpdates && updates && typeof updates === 'object' && Object.keys(updates).length) {
        try {
          proposal = await resolveUpdates(updates)
          if (fromText && !proposal.rows.some((r) => r.ok)) proposal = null
        } catch {
          proposal = null
        }
      }
      setMessages((m) => [...m, { role: 'assistant', content: res.reply, tools: res.tool_calls, proposal }])
    } catch (e) {
      setMessages((m) => [...m, { role: 'assistant', content: e instanceof Error ? e.message : String(e), failed: true }])
    } finally {
      setBusy(false)
    }
  }

  useImperativeHandle(ref, () => ({ send }))

  const apply = (index: number) => {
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
    <section className={ui.chat} aria-label={title}>
      <div className={ui.chatHead}>
        <h2 className={ui.h2}>{title}</h2>
        <button type="button" className={ui.btnGhost} onClick={clear} disabled={!messages.length}>대화 지우기</button>
      </div>
      <div className={ui.chatList} ref={listRef}>
        {messages.length === 0 && (
          <div className={ui.chatEmpty}>
            <p>{emptyText || '궁금한 점을 편하게 물어보세요.'}</p>
            {examples.map((ex) => (
              <button key={ex} type="button" className={ui.chip} onClick={() => send(ex)}>{ex}</button>
            ))}
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={cx(ui.bubble, m.failed ? ui.bubbleFailed : m.role === 'user' ? ui.bubbleUser : ui.bubbleAssistant)}>
            {m.role === 'assistant' ? <RichText text={m.content} /> : m.content}
            {m.tools && m.tools.length > 0 && <span className={ui.tools}>조회: {m.tools.join(', ')}</span>}
            {m.proposal && m.proposal.rows.length > 0 && (
              <Proposal proposal={m.proposal} applied={m.applied} onApply={() => apply(i)} />
            )}
          </div>
        ))}
        {busy && <div className={cx(ui.bubble, ui.bubbleTyping)}>찾는 중…</div>}
      </div>
      {notice && <p className={ui.msgWarning}>{notice}</p>}
      <form
        className={ui.chatInput}
        onSubmit={(e) => {
          e.preventDefault()
          send(input)
        }}
      >
        <input
          className={ui.chatInputBox}
          id={`chat-${mode}`}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={placeholder || '질문을 입력하세요'}
          autoComplete="off"
        />
        <button type="submit" className={ui.btn} disabled={busy || !input.trim()}>보내기</button>
      </form>
      <p className={ui.help}>군번·주민등록번호는 보내지 마세요. 대화는 이 브라우저에만 저장돼요.</p>
    </section>
  )
})

export default ChatPanel
