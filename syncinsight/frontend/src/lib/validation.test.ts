// 실행: npm test
import { test } from 'vitest'
import assert from 'node:assert/strict'
import type { FormField } from '../types'
import { digitsOnly, looksLikeSensitiveNumber, validatePortalReport } from './validation'

const fields: FormField[] = [
  { field_key: 'mil_number', label: '군번', required: true, format_regex: '^[0-9]+$', input_type: 'TEXT' },
  { field_key: 'enlist_date', label: '입대일자', required: true, format_regex: '^\\d{4}-\\d{2}-\\d{2}$', input_type: 'DATE' },
  { field_key: 'discharge_date', label: '전역일자', required: true, format_regex: '^\\d{4}-\\d{2}-\\d{2}$', input_type: 'DATE' },
  { field_key: 'transfer_date', label: '전입일자', required: true, format_regex: '^\\d{4}-\\d{2}-\\d{2}$', input_type: 'DATE' },
  { field_key: 'discharge_position', label: '전역직책', required: false, input_type: 'TEXT' },
]
const today = new Date('2026-11-12T00:00:00Z')

test('군번은 숫자만 남긴다', () => {
  assert.equal(digitsOnly('10-12345678'), '1012345678')
})

test('군번·주민번호처럼 보이는 숫자를 잡는다', () => {
  assert.ok(looksLikeSensitiveNumber('제 군번은 10-12345678이에요'))
  assert.ok(looksLikeSensitiveNumber('020207-3123456'))
  assert.ok(!looksLikeSensitiveNumber('2025년 9월에 전역했어요'))
})

test('정상 입력은 오류가 없다', () => {
  const r = validatePortalReport(fields, { mil_number: '1012345678', enlist_date: '2023-12-04', discharge_date: '2025-06-03', transfer_date: '2026-02-02' }, today)
  assert.deepEqual(r.errors, {})
  assert.deepEqual(r.warnings, {})
})

test('필수 누락과 날짜 순서를 잡는다', () => {
  const r = validatePortalReport(fields, { enlist_date: '2025-06-03', discharge_date: '2023-12-04', transfer_date: '2023-01-01' }, today)
  assert.equal(r.errors.mil_number, '필수 항목이에요.')
  assert.match(r.errors.discharge_date, /입대일자보다 뒤/)
  assert.match(r.warnings.transfer_date, /전역일자보다 빨라요/)
})

test('미래 전역일과 8년 초과를 잡는다', () => {
  assert.match(validatePortalReport(fields, { discharge_date: '2027-01-01' }, today).errors.discharge_date, /오늘 이후/)
  assert.match(validatePortalReport(fields, { discharge_date: '2017-01-01' }, today).warnings.discharge_date, /8년/)
})
