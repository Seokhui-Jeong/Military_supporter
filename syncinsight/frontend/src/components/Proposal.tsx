import type { Proposal as ProposalData } from '../types'
import { cx, ui } from '../ui'

// 자동 입력 미리보기: 넣을 값과 넣지 않는 값(이유)을 보여 주고, 누르면 입력 칸에 넣는다.
// 도우미 답변(ChatPanel)과 병적증명서 읽기(CertificateUpload)가 같이 쓴다.
interface Props {
  proposal: ProposalData
  applied?: number | null
  onApply: () => void
  title?: string
}

export default function Proposal({ proposal, applied, onApply, title = '입력 칸에 넣을 값' }: Props) {
  const okRows = proposal.rows.filter((r) => r.ok)
  return (
    <div className={ui.proposal}>
      <p className={ui.proposalTitle}>{title}</p>
      <ul className={ui.proposalList}>
        {proposal.rows.map((r) => (
          <li key={r.key} className={cx(ui.proposalRow, !r.ok && 'text-muted-foreground')}>
            <span className={ui.proposalLabel}>{r.label}</span>
            <span className={ui.proposalValue}>
              {r.ok ? r.valueLabel : `넣지 않음 (${r.reason})`}
              {r.ok && r.note && <span className={ui.proposalNote}> {r.note}</span>}
            </span>
          </li>
        ))}
      </ul>
      {applied != null ? (
        <p className={ui.msgOk}>{applied}개 항목을 넣었어요. 입력 칸에서 확인하세요.</p>
      ) : (
        <button type="button" className={ui.btnSmall} onClick={onApply} disabled={!okRows.length}>
          입력 칸에 넣기 ({okRows.length}개)
        </button>
      )}
    </div>
  )
}
