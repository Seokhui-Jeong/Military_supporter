import { useEffect, useState } from 'react'
import { cx, ui } from '../ui'

/**
 * 「크롬 확장으로 보내기」: 포털 입력용 값을 같은 브라우저의 크롬 확장(extension/)에 넘긴다. 서버를 거치지 않는다.
 * 약속: 화면 → {source:'yebigun-helper', type:'PING'|'SAVE'}, 확장 → {source:'yebigun-extension', type:'PONG'|'SAVED'}
 */
interface Props {
  /** {field_key: 포털 코드 또는 글자} */
  values: Record<string, string | undefined>
  /** {field_key: 화면에 보이는 이름} */
  labels: Record<string, string>
}
interface SavedMessage { source: 'yebigun-extension'; type: 'SAVED'; ok: boolean; count?: number; error?: string }

export default function ExtensionSend({ values, labels }: Props) {
  const [ext, setExt] = useState<string | null>(null)          // 확장 버전 (없으면 null)
  const [sent, setSent] = useState<SavedMessage | null>(null)

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin) return
      const m = e.data
      if (!m || m.source !== 'yebigun-extension') return
      if (m.type === 'PONG') setExt(m.version || '?')
      if (m.type === 'SAVED') setSent(m)
    }
    window.addEventListener('message', onMsg)
    const ping = () => window.postMessage({ source: 'yebigun-helper', type: 'PING' }, window.location.origin)
    ping()
    const t = setTimeout(ping, 800)            // 확장이 늦게 준비되는 경우
    return () => { window.removeEventListener('message', onMsg); clearTimeout(t) }
  }, [])

  const count = Object.values(values).filter(Boolean).length
  const send = () => {
    setSent(null)
    const v = Object.fromEntries(Object.entries(values).filter(([, x]) => x))
    window.postMessage({ source: 'yebigun-helper', type: 'SAVE', payload: { values: v, labels } }, window.location.origin)
  }

  if (!ext) {
    return (
      <p className={cx(ui.help, 'my-1.5')}>
        크롬 확장 「학생예비군 도우미 - 포털 입력」을 설치하면 포털 예비군신고 칸을 자동으로 채울 수 있어요. (설치: 저장소의 extension/README.md)
      </p>
    )
  }
  return (
    <div className={ui.extSend}>
      <button type="button" className={ui.btnSmall} onClick={send} disabled={!count}>크롬 확장으로 보내기 ({count}개)</button>
      {sent?.ok && <p className={ui.msgOk}>확장에 {sent.count}개를 보냈어요. 포털 예비군신고 화면을 열고 오른쪽 아래 「포털 칸에 채우기」를 누르세요. 값은 30분 뒤 자동으로 지워져요.</p>}
      {sent && !sent.ok && <p className={ui.msgError}>보내지 못했어요. {sent.error || ''}</p>}
    </div>
  )
}
