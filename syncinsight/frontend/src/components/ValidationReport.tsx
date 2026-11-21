import type { ValidationIssue, ValidationResult } from '../types'
import { cx, ui } from '../ui'

interface Props {
  result: ValidationResult | null
  /** needs_ai_check가 있을 때 누르는 「AI로 확인」 (없으면 버튼을 숨김) */
  onAiCheck?: () => void
  /** 이 화면에서 확인할 수 없는 규칙 (예: 올린 파일의 서명) */
  hideRules?: readonly string[]
}

/** 서식 검사 결과 (FR-VF-07): 오류(반드시 고침) / 경고(확인 권장) / 통과. 서버 /validate 응답을 그대로 받는다. */
export default function ValidationReport({ result, onAiCheck, hideRules = [] }: Props) {
  if (!result) return null
  const errors = result.errors.filter((e) => !hideRules.includes(e.rule_code))
  const warnings = result.warnings.filter((e) => !hideRules.includes(e.rule_code))
  const passed = errors.length === 0
  return (
    <div className={ui.report} role="status">
      <p className={cx(ui.reportHead, passed ? (warnings.length ? 'text-warning' : 'text-success') : 'text-destructive')}>
        {passed ? (warnings.length ? `통과 (확인할 점 ${warnings.length}개)` : '통과 — 자동 검사에서 문제가 없어요') : `고쳐야 할 항목 ${errors.length}개`}
      </p>
      {errors.length > 0 && <Group title="오류 (반드시 고치세요)" kind="error" rows={errors} />}
      {warnings.length > 0 && <Group title="경고 (확인하세요)" kind="warning" rows={warnings} />}
      {result.needs_ai_check?.length > 0 && (
        <div className={ui.reportGroup}>
          <p className={ui.reportTitle}>AI 확인이 필요한 항목</p>
          <ul>
            {result.needs_ai_check.map((n) => (
              <li key={n.rule_code}>{n.label || n.field}: {n.elements?.length ? `${n.elements.join('·')}이(가) 모두 들어 있는지` : '내용이 충분한지'} AI로 확인하세요.</li>
            ))}
          </ul>
          {onAiCheck && <button type="button" className={ui.btnSmall} onClick={onAiCheck}>AI로 6하원칙 확인</button>}
        </div>
      )}
      {result.auto_filled?.length > 0 && <p className={ui.help}>자동으로 채운 항목: {result.auto_filled.join(', ')}</p>}
      <p className={ui.help}>{result.note || '자동 검사는 참고용이며, 통과해도 승인이 보장되지 않습니다.'}</p>
    </div>
  )
}

function Group({ title, kind, rows }: { title: string; kind: 'error' | 'warning'; rows: ValidationIssue[] }) {
  return (
    <div className={cx(ui.reportGroup, kind === 'error' ? '[&_li]:text-destructive' : '[&_li]:text-warning')}>
      <p className={ui.reportTitle}>{title}</p>
      <ul>
        {rows.map((r, i) => (
          <li key={`${r.rule_code}-${i}`}>
            <strong>{(r.labels || r.fields || []).join(', ')}</strong> {r.message}
            {r.fix_hint && <span className={ui.reportFix}> → {r.fix_hint}</span>}
          </li>
        ))}
      </ul>
    </div>
  )
}
