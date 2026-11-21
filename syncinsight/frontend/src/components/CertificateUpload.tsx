import { useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { certificateSummary } from '../lib/certificate'
import type { ApplyUpdates, Proposal as ProposalData, ResolveUpdates } from '../types'
import Proposal from './Proposal'
import { cx, ui } from '../ui'

/**
 * 병적증명서 PDF로 복무 정보 채우기.
 * 파일은 이 브라우저 안에서만 읽고 서버로 보내지 않는다. 인적사항(성명·주민등록번호·주소)은 읽어도 버린다.
 * 읽은 값은 미리보기로 확인받은 뒤에만 입력 칸에 넣는다.
 */
interface Props {
  resolveUpdates: ResolveUpdates
  applyUpdates: ApplyUpdates
  /** 못 찾은 항목을 도우미에게 묻기 (군번·날짜는 넣지 않은 요약) */
  onAskHelper?: (text: string) => void
}

export default function CertificateUpload({ resolveUpdates, applyUpdates, onAskHelper }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle')
  const [message, setMessage] = useState('')
  const [proposal, setProposal] = useState<ProposalData | null>(null)
  const [applied, setApplied] = useState<number | null>(null)
  const [summary, setSummary] = useState('')
  const [asked, setAsked] = useState(false)

  const reset = () => {
    setProposal(null)
    setApplied(null)
    setSummary('')
    setAsked(false)
    setMessage('')
  }

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''                           // 같은 파일을 다시 고를 수 있게
    if (!file) return
    reset()
    setStatus('busy')
    try {
      const { readCertificate } = await import('../lib/ocr')
      const { isCertificate, values } = await readCertificate(file, setMessage)
      if (!Object.keys(values).length) {
        throw new Error('병역사항을 찾지 못했어요. 정부24·병무청에서 발급한 병적증명서 PDF인지 확인하세요.')
      }
      setProposal(await resolveUpdates({ ...values }, { source: 'certificate' }))
      setSummary(certificateSummary(values))
      setMessage(isCertificate ? '' : '병적증명서가 아닌 것 같아요. 읽은 값을 꼭 확인하세요.')
      setStatus('done')
    } catch (err) {
      setMessage((err instanceof Error && err.message) || '파일을 읽지 못했어요.')
      setStatus('error')
    }
  }

  const missing = proposal?.rows.filter((r) => !r.ok && ['mos', 'corps'].includes(r.key)) || []

  return (
    <section className={ui.certBox} aria-label="병적증명서로 채우기">
      <div className={ui.certHead}>
        <div>
          <h2 className={ui.certTitle}>병적증명서로 채우기</h2>
          <p className={ui.help}>
            정부24·병무청에서 발급한 병적증명서 PDF만 지원해요. 파일은 서버로 보내지 않고 이 브라우저 안에서 읽으며,
            성명·주민등록번호·주소는 읽지 않아요. (사진·스캔본은 지원하지 않아요)
          </p>
        </div>
        <button type="button" className={cx(ui.btn, 'shrink-0')} onClick={() => inputRef.current?.click()} disabled={status === 'busy'}>
          {status === 'busy' ? '읽는 중…' : 'PDF 선택'}
        </button>
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={onFile} aria-label="병적증명서 PDF" />
      </div>

      {message && <p className={cx('mt-2 text-[0.9rem]', status === 'error' ? 'text-destructive' : status === 'done' ? 'text-warning' : '')} role="status">{message}</p>}

      {proposal && (
        <>
          <Proposal
            title="병적증명서에서 읽은 값 (틀린 곳이 없는지 확인하세요)"
            proposal={proposal}
            applied={applied}
            onApply={() => setApplied(applyUpdates(proposal))}
          />
          {missing.length > 0 && summary && onAskHelper && (
            <div className={ui.certAsk}>
              <p className={ui.help}>
                {missing.map((r) => r.label).join('·')}은(는) 증명서 표기와 포털 선택지 이름이 달라 찾지 못했어요.
                도우미에게 군번·날짜를 뺀 복무 정보만 보내 물어볼 수 있어요.
              </p>
              <button
                type="button"
                className={ui.btnSmall}
                disabled={asked}
                onClick={() => { onAskHelper(summary); setAsked(true) }}
              >
                {asked ? '도우미에게 물어봤어요' : '도우미에게 물어보기'}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
