import { useEffect, useState } from 'react'
import CopyButton from './CopyButton'
import { EXT_VERSION, EXT_ZIP, MOCK_PORTAL } from '../lib/extensionInfo'
import { isOlder } from '../lib/version'
import { cx, ui } from '../ui'

/**
 * 「크롬 확장으로 보내기」: 포털 입력용 값을 같은 브라우저의 크롬 확장(extension/)에 넘긴다. 서버를 거치지 않는다.
 * 확장이 없으면 설치 방법(이 사이트에서 zip 받기 → 압축 풀기 → 확장 페이지에서 불러오기)을 보여 준다.
 * 약속: 화면 → {source:'yebigun-helper', type:'PING'|'SAVE'}, 확장 → {source:'yebigun-extension', type:'PONG'|'SAVED'}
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

const ext = (path: string) => `${path}://extensions`

function InstallSteps() {
  return (
    <ol className="list-decimal space-y-1.5 pl-5">
      <li>
        <a className={ui.link} href={ZIP_URL} download>확장 프로그램 받기 (zip, v{EXT_VERSION})</a>
      </li>
      <li>받은 zip 파일의 압축을 풀어요. <span className={ui.help}>「yebigun-helper-extension」 폴더가 생겨요.</span></li>
      <li>
        <span className="mr-1.5">크롬 주소창에 <code className="rounded bg-muted px-1">{ext('chrome')}</code>을 붙여 넣어 열어요.</span>
        <CopyButton text={ext('chrome')} label="주소 복사" />
        <span className={cx(ui.help, 'block')}>엣지는 {ext('edge')}. 링크로는 열리지 않아서 주소창에 직접 넣어야 해요.</span>
      </li>
      <li>오른쪽 위(엣지는 왼쪽) 「개발자 모드」를 켜고 「압축해제된 확장 프로그램을 로드합니다」를 눌러 2번에서 푼 폴더를 골라요.</li>
      <li>이 화면을 새로고침하면 「확장 연결됨」으로 바뀌어요.</li>
    </ol>
  )
}

function PortalLinks() {
  return (
    <span className={ui.actions}>
      <a className={ui.btnSmall} href={PRACTICE_URL} target="_blank" rel="noreferrer">포털 입력 연습하기 ↗</a>
      <a className={ui.btnSmall} href={PORTAL_URL} target="_blank" rel="noreferrer">충남대 포털 열기 ↗</a>
    </span>
  )
}

export default function ExtensionSend({ values, labels }: Props) {
  const [installed, setInstalled] = useState<string | null>(null)   // 확장 버전 (없으면 null)
  const [sent, setSent] = useState<SavedMessage | null>(null)

  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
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

  const count = Object.values(values).filter(Boolean).length
  const send = () => {
    setSent(null)
    const v = Object.fromEntries(Object.entries(values).filter(([, x]) => x))
    window.postMessage({ source: 'yebigun-helper', type: 'SAVE', payload: { values: v, labels } }, window.location.origin)
  }

  if (!installed) {
    return (
      <section className={cx(ui.infoCard, 'my-2')} aria-label="크롬 확장 설치">
        <strong className={ui.h3}>크롬 확장으로 포털 칸 자동 채우기 (PC 크롬·엣지)</strong>
        <p className={cx(ui.help, 'my-1')}>
          확장을 설치하면 위 값을 포털 예비군신고 화면 칸에 한 번에 채울 수 있어요. 「신고」 버튼은 확장이 누르지 않고 직접 눌러요.
          휴대폰에서는 확장을 쓸 수 없으니 위 표의 「복사」 버튼을 쓰세요.
        </p>
        <InstallSteps />
        <p className={cx(ui.help, 'mt-2')}>설치한 뒤에는 실제 포털에 가기 전에 「포털 입력 연습하기」에서 먼저 해 볼 수 있어요.</p>
      </section>
    )
  }

  const outdated = installed !== '?' && isOlder(installed, EXT_VERSION)
  return (
    <div className={ui.extSend}>
      <p className={ui.msgOk}>크롬 확장 연결됨 (v{installed})</p>
      {outdated && (
        <p className={ui.msgWarning}>
          새 버전(v{EXT_VERSION})이 있어요. <a className={ui.link} href={ZIP_URL} download>다시 받아</a> 같은 폴더에 압축을 풀고 확장 페이지에서 새로고침(↻)을 누르세요.
        </p>
      )}
      <button type="button" className={ui.btnSmall} onClick={send} disabled={!count}>크롬 확장으로 보내기 ({count}개)</button>
      {sent?.ok && (
        <>
          <p className={ui.msgOk}>
            확장에 {sent.count}개를 보냈어요. 포털 예비군신고 화면({PORTAL_PATH})을 열고 오른쪽 아래 「포털 칸에 채우기」를 누르세요.
            값은 30분 뒤 자동으로 지워져요.
          </p>
          <PortalLinks />
        </>
      )}
      {sent && !sent.ok && <p className={ui.msgError}>보내지 못했어요. {sent.error || ''}</p>}
      {!sent?.ok && (
        <p className={ui.help}>
          보낸 뒤 <a className={ui.link} href={PRACTICE_URL} target="_blank" rel="noreferrer">포털 입력 연습 화면</a>에서 먼저 해 볼 수 있어요.
        </p>
      )}
      <details className="mt-1">
        <summary className={cx(ui.help, 'cursor-pointer')}>확장 설치 방법 다시 보기</summary>
        <div className="mt-1.5 text-[0.9rem]"><InstallSteps /></div>
      </details>
    </div>
  )
}
