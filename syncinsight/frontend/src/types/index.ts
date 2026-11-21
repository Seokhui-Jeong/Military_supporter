// 화면 전체에서 같이 쓰는 타입. API 응답 형식은 docs/API.md, 싱크인사이트 공통 응답은 가이드 5.3절.

/** 싱크인사이트 Backend 공통 응답 {success, code, message, data} */
export interface CommonResponse<T> {
  success: boolean
  code: string
  message: string
  data: T
}

/** 서식 종류 (form_template.form_code) */
export type FormCode = 'PORTAL_REPORT' | 'PERSONAL_STATEMENT' | 'DEFER_APPLICATION' | 'REASON_CONFIRMATION' | 'DEFER_BASIC'

/** 훈련 종류 (training_type) */
export type TrainingType = 'BASIC' | 'MOBIL_3214'

/** 도우미 모드 (agent_mode.mode_code) */
export type ModeCode = 'GUIDE' | 'PORTAL_REPORT' | 'DEFER' | 'PERSONAL_STATEMENT' | 'VERIFY'

/** 포털 드롭박스 종류 */
export type CodeType = 'BRANCH' | 'RANK' | 'RESERVE_TYPE' | 'DISCHARGE_TYPE' | 'MOS' | 'CORPS'

/** 입력값 묶음 {field_key: 값} */
export type Values = Record<string, string>

// ── /api/codes ──────────────────────────────────────────────────
export interface CodeOption {
  code: string
  label: string
  service?: string | null
  rank_group?: string | null
  sub_label?: string | null
  linked_corps?: string | null
}
export interface CodesResponse {
  code_type: CodeType
  items: CodeOption[]
}

// ── /api/forms/{code}/fields ────────────────────────────────────
export interface FormField {
  field_key: string
  label: string
  input_type: string
  code_type?: CodeType | null
  depends_on?: string | null
  required: boolean
  format_regex?: string | null
  value_source?: string | null
  default_value?: string | null
  pii_level?: string | null
  help_text?: string | null
}
export interface FormFieldsResponse {
  form_code: FormCode
  name: string
  status: string
  legal_basis?: string | null
  template_file?: string | null
  fields: FormField[]
}

// ── /api/forms/{code}/validate ──────────────────────────────────
export interface ValidationIssue {
  rule_code: string
  fields: string[]
  labels?: string[]
  message: string
  fix_hint?: string | null
}
/** AI가 판단할 항목 (6하원칙 등) */
export interface AiCheckItem {
  rule_code: string
  field?: string
  label?: string
  elements?: string[]
}
export interface ValidationResult {
  form_code: FormCode
  form_name: string
  passed: boolean
  errors: ValidationIssue[]
  warnings: ValidationIssue[]
  needs_ai_check: AiCheckItem[]
  skipped: string[]
  auto_filled: string[]
  note?: string
  unknown_fields?: string[]
}

// ── /api/chat ───────────────────────────────────────────────────
export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}
export interface ChatResponse {
  reply: string
  tool_calls: string[]
  /** (선택) 도우미가 확인한 값 {칸 이름: 값}. 없으면 화면이 답변 글의 정리표를 읽는다 */
  form_updates?: Record<string, unknown>
}

// ── 연기 (/api/training-types, /api/defer-reasons, /api/deadline) ──
export interface TrainingTypeInfo {
  training_type: TrainingType
  name: string
  handler_org: string
  apply_channel: string
  deadline_days: number
  late_rule?: string | null
  source_ref?: string | null
}
export interface Evidence {
  name: string
  note?: string | null
  group?: string | null
}
export interface TimeWindow {
  /** 기준 날짜 (event_date, death_date 등) */
  anchor?: string
  /** 겹쳐야 하는 날짜 (training_date) */
  overlap?: string | boolean
  from?: string
  days_before?: number
  days_after?: number
}
export interface DeferReason {
  reason_code: string
  reason: string
  criteria?: string | null
  limit?: string | null
  time_window?: TimeWindow | null
  required: Evidence[]
  one_of: Evidence[]
  optional: Evidence[]
  not_accepted: Evidence[]
  needs_personal_statement: boolean
  needs_confirmation_form: boolean
  verified?: boolean
  source?: string | null
}
export interface Deadline {
  training_type: string
  training_date: string
  deadline: string
  days_left: number
  is_late: boolean
  handler_org: string
  apply_channel: string
  late_rule?: string | null
  source?: string | null
}
export interface ItemsResponse<T> {
  items: T[]
}

// ── /api/schedule ───────────────────────────────────────────────
export interface Session {
  date: string
  weekday?: string
  round: string
  training_type: TrainingType
  time?: string | null
  place?: string | null
  target_note?: string | null
  notice?: string | null
  notice_date?: string | null
  status?: '예정' | '오늘' | '지남'
  days_left: number
  for?: string
  department?: string
}
export interface ScheduleCandidate {
  name: string
  college: string
  for: string
}
export interface ScheduleResult {
  department?: { name: string; college: string; for: string[] }
  year?: number
  today?: string
  sessions?: Session[]
  common_sessions?: Session[]
  mobilization_3214?: Session[]
  years_with_data?: number[]
  notes?: string[]
  requested_year?: number
  no_data_for_requested_year?: boolean
  ambiguous?: boolean
  candidates?: ScheduleCandidate[]
  found?: boolean
  query?: string
  similar?: string[]
}
export interface Department {
  name: string
  college: string
  for: string
  years: number[]
}

// ── 브라우저에 저장하는 화면 값 ──────────────────────────────────
/** 연기신청서 화면 값 (yebigun.defer) */
export interface DeferForm {
  training_type: TrainingType | ''
  training_date: string
  training_end_date: string
  reason_code: string
  reason_event_date: string
  reason_text: string
  /** 준비한 서류 {서류 이름: 체크} */
  checked: Record<string, boolean>
  /** 목록에 없는 서류 (쉼표로 구분) */
  extra: string
  defer_until: string
  basic_form: boolean
  householder: string
  mil_branch: string
  mil_reserve: string
  mil_rank: string
  mil_number: string
  basic_unit: string
  basic_course: string
  basic_place: string
  defer_from: string
  defer_to: string
  unit: string
  notice_receiver: string
  receiver_relation: string
  consent: boolean
}
/** 개인사유서 화면 값 (yebigun.statement) */
export type W5H1Key = 'when' | 'where' | 'who' | 'what' | 'how' | 'why'
export interface StatementForm {
  reason_text: string
  w5h1: Partial<Record<W5H1Key, string>>
}

// ── 자동 입력 제안 (Proposal) ────────────────────────────────────
export interface ProposalRow {
  key: string
  label: string
  ok: boolean
  value?: string
  valueLabel?: string
  reason?: string
  note?: string
}
export interface Proposal {
  rows: ProposalRow[]
  note?: string
}
/** 자동 입력 후보 {칸 이름: 값} → 미리보기 (값은 글자 또는 병적증명서의 특기 {code,name}) */
export type ResolveUpdates = (updates: Record<string, unknown>, opts?: { source?: string }) => Promise<Proposal>
/** 미리보기 → 입력 칸에 넣고, 넣은 개수를 돌려준다 */
export type ApplyUpdates = (proposal: Proposal) => number
