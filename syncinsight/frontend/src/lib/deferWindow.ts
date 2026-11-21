// 연기 사유의 기간 조건(defer_reason.time_window JSON) → 안내 문장
import type { TimeWindow } from '../types'

export function windowText(tw: TimeWindow | null | undefined): string {
  if (!tw) return ''
  if (tw.overlap) return '사유 날짜(시험·대회일)가 훈련 날짜와 겹쳐야 인정돼요.'
  if (tw.from === 'training_date') return `훈련 시작일부터 ${tw.days_after}일 안에 출석수업·시험이 있어야 인정돼요.`
  if (tw.days_before && tw.days_after) return `사유 발생일 앞뒤 ${tw.days_after}일 안에 훈련이 있어야 인정돼요.`
  if (tw.days_after) return `사유 발생일부터 ${tw.days_after}일 안에 훈련이 있어야 인정돼요.`
  return ''
}
