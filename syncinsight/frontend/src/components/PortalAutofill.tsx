import { useEffect, useRef, useState, type MouseEvent } from 'react'
import CopyButton from './CopyButton'
import { BOOKMARKLET } from '../lib/bookmarklet'
import { EXT_VERSION, EXT_ZIP, MOCK_PORTAL } from '../lib/extensionInfo'
import { isOlder } from '../lib/version'
import { cx, ui } from '../ui'

/**
 * 포털 칸 자동 채우기. 기본은 설치가 필요 없는 북마클릿: 「포털 자동 입력」을 북마크바에 한 번 끌어다 놓고,
 * 쓸 때마다 「포털 입력값 복사」 → 포털에서 북마크 클릭 → 붙여넣기. 값은 서버를 거치지 않고 북마크에도 저장되지 않는다.
 * 크롬 확장(extension/)이 깔려 있으면 「크롬 확장으로 보내기」도 쓸 수 있다 (선택).
 * 확장 약속: 화면 → {source:'yebigun-helper', type:'PING'|'SAVE'}, 확장 → {source:'yebigun-extension', type:'PONG'|'SAVED'}
 */
interface Props {
  /** {field_key: 포털 코드 또는 글자} */
  values: Record<string, string | undefined>
  /** {field_key: 화면에 보이는 이름} */
  labels: Record<string, string>
}
interface SavedMessage { source: 'yebigun-extension'; type: 'SAVED'; ok: boolean; count?: number; error?: string }

const BASE = import.meta.env.BASE_URL
const ZIP_URL = `${BASE}${EXT_ZIP}`
const PRACTICE_URL = `${BASE}${MOCK_PORTAL}`
const PORTAL_URL = 'https://cnuit.cnu.ac.kr/main.do'
const PORTAL_PATH = '학생정보서비스 › 학사행정 › 휴복학 및 미래설계상담 › 예비군신고'
const extPage = (browser: string) => `${browser}://extensions`

function PortalLinks() {
  return (
    <span className={ui.actions}>
      <a className={ui.btnSmall} href={PRACTICE_URL} target="_blank" rel="noreferrer">포털 입력 연습하기 ↗</a>
      <a className={ui.btnSmall} href={PORTAL_URL} target="_blank" rel="noreferrer">충남대 포털 열기 ↗</a>
    </span>
  )
}

/** 크롬 확장 설치 (선택, 개발자 모드) */
function ExtensionSteps() {
  return (
    <ol className="list-decimal space-y-1 pl-5">
      <li><a className={ui.link} href={ZIP_URL} download>확장 프로그램 받기 (zip, v{EXT_VERSION})</a> → 압축 풀기</li>
      <li>
        <span className="mr-1.5">주소창에 <code className="rounded bg-muted px-1">{extPage('chrome')}</code> (엣지는 {extPage('edge')})</span>
        <CopyButton text={extPage('chrome')} label="주소 복사" />
      </li>
      <li>「개발자 모드」 켜기 → 「압축해제된 확장 프로그램을 로드합니다」 → 푼 폴더 선택 → 이 화면 새로고침</li>
    </ol>
  )
}

export default function PortalAutofill({ values, labels }: Props) {
  const [installed, setInstalled] = useState<string | null>(null)   // 크롬 확장 버전 (없으면 null)
  const [sent, setSent] = useState<SavedMessage | null>(null)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)
  const [dragHint, setDragHint] = useState(false)
  const bookmark = useRef<HTMLAnchorElement>(null)

  // React가 javascript: 주소를 막을 수 있어 href는 직접 넣는다
  useEffect(() => { bookmark.current?.setAttribute('href', BOOKMARKLET) }, [])

  useEffect(() => {
    const onMsg = (e: globalThis.MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin) return
      const m = e.data
      if (!m || m.source !== 'yebigun-extension') return
      if (m.type === 'PONG') setInstalled(m.version || '?')
      if (m.type === 'SAVED') setSent(m)
    }
    window.addEventListener('message', onMsg)
    const ping = () => window.postMessage({ source: 'yebigun-helper', type: 'PING' }, window.location.origin)
    ping()
    const t = setTimeout(ping, 800)            // 확장이 늦게 준비되는 경우
    return () => { window.removeEventListener('message', onMsg); clearTimeout(t) }
  }, [])

  const filled = Object.fromEntries(Object.entries(values).filter(([, x]) => x)) as Record<string, string>
  const count = Object.keys(filled).length

  const copy = async () => {
    const text = JSON.stringify({ source: 'yebigun-helper', v: 1, values: filled, labels })
    try {
      await navigator.clipboard.writeText(text)
      setCopied('ok')
    } catch {
      window.prompt('아래 글자를 모두 복사하세요 (Ctrl+C)', text)
      setCopied('fail')
    }
  }
  const sendToExtension = () => {
    setSent(null)
    window.postMessage({ source: 'yebigun-helper', type: 'SAVE', payload: { values: filled, labels } }, window.location.origin)
  }
  const onBookmarkClick = (e: MouseEvent<HTMLAnchorElement>) => { e.preventDefault(); setDragHint(true) }

  return (
    <section className={cx(ui.infoCard, 'my-2')} aria-label="포털 자동 입력">
      <strong className={ui.h3}>포털 칸 자동 채우기 (PC, 설치 없음)</strong>
      <p className={cx(ui.help, 'my-1')}>
        위 값을 포털 예비군신고 화면 칸에 한 번에 채워요. 「신고」 버튼은 직접 눌러요. 휴대폰에서는 위 표의 「복사」 버튼을 쓰세요.
      </p>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          <strong>처음 한 번만</strong>: 아래 버튼을 브라우저 북마크바로 끌어다 놓으세요.
          <span className="mt-1 flex flex-wrap items-center gap-2">
            <a ref={bookmark} className={cx(ui.btnSmall, 'cursor-grab border-dashed')} onClick={onBookmarkClick} draggable title="북마크바로 끌어다 놓으세요">★ 포털 자동 입력</a>
            <span className={ui.help}>북마크바가 안 보이면 Ctrl+Shift+B</span>
          </span>
          {dragHint && <span className={cx(ui.msgWarning, 'block')}>여기서 누르지 말고 북마크바로 끌어다 놓은 뒤, 포털 화면에서 눌러요.</span>}
        </li>
        <li>
          <span className="flex flex-wrap items-center gap-2">
            <button type="button" className={ui.btnSmall} onClick={copy} disabled={!count}>포털 입력값 복사 ({count}개)</button>
            {copied === 'ok' && <span className={ui.msgOk}>복사했어요</span>}
          </span>
        </li>
        <li>
          포털 예비군신고 화면({PORTAL_PATH})에서 칸을 입력할 수 있게 한 뒤(수정 버튼), 북마크 「포털 자동 입력」을 누르고 붙여 넣기(Ctrl+V) → 확인.
          <span className={cx(ui.help, 'block')}>오른쪽 아래에 넣은 칸과 못 넣은 칸이 나와요. 처음이면 연습 화면에서 먼저 해 보세요.</span>
        </li>
      </ol>
      <div className="mt-2"><PortalLinks /></div>

      {installed ? (
        <div className={cx(ui.extSend, 'mt-3')}>
          <p className={ui.msgOk}>크롬 확장도 연결돼 있어요 (v{installed}). 확장으로 보내면 포털 화면 오른쪽 아래 「포털 칸에 채우기」로 넣을 수 있어요.</p>
          {installed !== '?' && isOlder(installed, EXT_VERSION) && (
            <p className={ui.msgWarning}>
              새 버전(v{EXT_VERSION})이 있어요. <a className={ui.link} href={ZIP_URL} download>다시 받아</a> 같은 폴더에 압축을 풀고 확장 페이지에서 새로고침(↻)을 누르세요.
            </p>
          )}
          <button type="button" className={ui.btnSmall} onClick={sendToExtension} disabled={!count}>크롬 확장으로 보내기 ({count}개)</button>
          {sent?.ok && <p className={ui.msgOk}>확장에 {sent.count}개를 보냈어요. 값은 30분 뒤 자동으로 지워져요.</p>}
          {sent && !sent.ok && <p className={ui.msgError}>보내지 못했어요. {sent.error || ''}</p>}
        </div>
      ) : (
        <details className="mt-3">
          <summary className={cx(ui.help, 'cursor-pointer')}>크롬 확장으로 쓰기 (선택, 설치 필요)</summary>
          <div className="mt-1.5 text-[0.9rem]"><ExtensionSteps /></div>
        </details>
      )}
    </section>
  )
}
