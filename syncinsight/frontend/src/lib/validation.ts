import type { FormField, Values } from '../types'

// 예비군신고 입력값 검사 (FR-VF-02~04). 서버의 validate_form이 생기기 전까지 화면에서 바로 검사한다.

/** 군번 등 숫자 항목: 숫자만 남긴다 (하이픈·공백 제거) */
export function digitsOnly(value: string | null | undefined): string {
  return (value || '').replace(/\D/g, '')
}

/** 군번·주민등록번호처럼 보이는 숫자가 있는지 (채팅 전송 차단용) */
export function looksLikeSensitiveNumber(text: string): boolean {
  return /\d{6}\s*-\s*\d{7}/.test(text) || /\d{8,}/.test((text || '').replace(/[-\s]/g, ''))
}

function yearsBetween(fromIso: string, toDate: Date): number {
  const from = new Date(fromIso)
  return toDate.getFullYear() - from.getFullYear()
}

/**
 * fields = /api/forms/{code}/fields 의 fields, values = {field_key: 값}
 * 돌려주는 값: {errors, warnings} 각각 {field_key: 메시지}
 */
export function validatePortalReport(fields: FormField[], values: Values, today: Date = new Date()): { errors: Record<string, string>; warnings: Record<string, string> } {
  const errors: Record<string, string> = {}
  const warnings: Record<string, string> = {}
  const todayIso = today.toISOString().slice(0, 10)

  for (const f of fields) {
    const v = (values[f.field_key] || '').toString().trim()
    if (f.required && !v) {
      errors[f.field_key] = '필수 항목이에요.'
      continue
    }
    if (v && f.format_regex) {
      let ok = true
      try { ok = new RegExp(f.format_regex).test(v) } catch { /* 정규식 오류는 무시 */ }
      if (!ok) errors[f.field_key] = f.input_type === 'DATE' ? '날짜 형식(YYYY-MM-DD)이 아니에요.' : '형식이 맞지 않아요.'
    }
  }

  const { enlist_date: enlist, discharge_date: discharge, transfer_date: transfer } = values
  if (enlist && discharge && enlist >= discharge) {
    errors.discharge_date = errors.discharge_date || '전역일자가 입대일자보다 뒤여야 해요.'
  }
  if (discharge && discharge > todayIso) {
    errors.discharge_date = errors.discharge_date || '전역일자가 오늘 이후예요.'
  }
  if (transfer && discharge && transfer < discharge) {
    warnings.transfer_date = '전입일자가 전역일자보다 빨라요. 날짜를 확인하세요.'
  }
  if (discharge && !errors.discharge_date && yearsBetween(discharge, today) > 8) {
    warnings.discharge_date = '전역 후 8년이 지나 학생예비군 신고 대상이 아닐 수 있어요.'
  }
  return { errors, warnings }
}
