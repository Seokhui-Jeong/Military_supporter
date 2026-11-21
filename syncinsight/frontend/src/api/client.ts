// 백엔드 API 호출 모음. 경로 뒷부분과 응답 형식은 docs/API.md, 감싸는 형식은 싱크인사이트 가이드 5.3절(CommonResponse).
import type {
  ChatMessage, CommonResponse, ChatResponse, CodeType, CodesResponse, Deadline, DeferReason, Department, FormCode,
  FormFieldsResponse, ItemsResponse, ModeCode, ScheduleResult, TrainingType, TrainingTypeInfo, ValidationResult,
} from '../types'

/** 싱크인사이트 규칙: 화면 → Backend `/api/tools/yebigun-helper/...` (Backend가 Core로 넘김). 위젯으로 넣을 때 바꿀 수 있게 환경변수로 */
export const API_BASE = import.meta.env.VITE_HELPER_API_BASE || '/api/tools/yebigun-helper'

// 로그인 토큰: 있으면 Authorization: Bearer 를 붙인다. 플랫폼이 토큰을 어떻게 주는지 정해지면(질문 15) 그 방식으로 setAuthToken을 부른다
let authToken: string | null = null
export function setAuthToken(token: string | null | undefined): void {
  authToken = token || null
}

const isCommon = (b: unknown): b is CommonResponse<unknown> =>
  typeof b === 'object' && b !== null && typeof (b as { success?: unknown }).success === 'boolean' && 'message' in b

/**
 * 응답 읽기. Backend 경유면 {success, code, message, data}에서 data를 꺼내고,
 * Core 직결(개발 서버가 FastAPI로 바로 넘길 때)이면 원래 응답을 그대로 쓴다.
 * 실패하면 사용자에게 보여 줄 문장을 담은 Error를 던진다.
 */
export async function readResponse<T>(res: Response): Promise<T> {
  const raw = await res.text().catch(() => '')
  let body: unknown = null
  try {
    body = raw ? JSON.parse(raw) : null
  } catch { /* JSON이 아님 (서버 오류 글자 등) */ }

  if (isCommon(body)) {
    if (res.ok && body.success) return body.data as T
    throw new Error(body.message || `요청 실패 (${body.code || res.status})`)
  }
  if (res.ok && body !== null) return body as T
  if (res.ok) throw new Error('서버 응답을 읽지 못했어요.')

  // FastAPI 오류 {"detail": "..."} (Core 직결)
  const detail = (body as { detail?: unknown } | null)?.detail
  const text = typeof detail === 'string' ? detail : detail != null ? JSON.stringify(detail) : ''
  // 502~504, 또는 본문이 빈 500(개발 서버 프록시가 서버를 못 찾음) → 연결 문제
  if ([502, 503, 504].includes(res.status) || (res.status === 500 && !raw.trim())) {
    throw new Error(text || '서버에 연결할 수 없어요. 서버가 켜져 있는지 확인하세요.')
  }
  // 서버는 켜져 있는데 처리 중 오류 (FastAPI가 "Internal Server Error" 글자로 답할 때 등)
  if (res.status >= 500) throw new Error(`서버 처리 중 오류가 났어요 (${res.status}). 잠시 뒤 다시 시도해 주세요.`)
  throw new Error(`요청 실패 (${res.status}) ${text}`.trim())
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (authToken) headers.Authorization = `Bearer ${authToken}`
  let res: Response
  try {
    res = await fetch(API_BASE + path, { ...options, headers })
  } catch {
    throw new Error('서버에 연결할 수 없어요. 서버가 켜져 있는지 확인하세요.')
  }
  return readResponse<T>(res)
}

export function getFormFields(formCode: FormCode) {
  return request<FormFieldsResponse>(`/forms/${formCode}/fields`)
}

export function getCodes(codeType: CodeType, { service, rankGroup }: { service?: string; rankGroup?: string } = {}) {
  const q = new URLSearchParams()
  if (service) q.set('service', service)
  if (rankGroup) q.set('rank_group', rankGroup)
  const qs = q.toString()
  return request<CodesResponse>(`/codes/${codeType}${qs ? `?${qs}` : ''}`)
}

export function sendChat(modeCode: ModeCode, messages: ChatMessage[]) {
  return request<ChatResponse>('/chat', {
    method: 'POST',
    body: JSON.stringify({ mode_code: modeCode, messages }),
  })
}

/** 서식 검사. 값은 검사에만 쓰고 서버에 저장하지 않는다 (docs/API.md) */
export function validateForm(formCode: FormCode, values: Record<string, unknown>) {
  const clean = Object.fromEntries(
    Object.entries(values || {}).filter(([k, v]) => !k.startsWith('_') && v != null && typeof v !== 'object' && String(v).trim() !== ''),
  )
  return request<ValidationResult>(`/forms/${formCode}/validate`, { method: 'POST', body: JSON.stringify({ values: clean }) })
}

export const getTrainingTypes = () => request<ItemsResponse<TrainingTypeInfo>>('/training-types')
export const getDeferReasons = () => request<ItemsResponse<DeferReason>>('/defer-reasons')
export const getDeadline = (trainingType: TrainingType, trainingDate: string) =>
  request<Deadline>(`/deadline?training_type=${encodeURIComponent(trainingType)}&training_date=${encodeURIComponent(trainingDate)}`)

/** 학과별 훈련 일정 (/schedule). 학과 이름은 오타·줄임말도 된다 */
export function getSchedule(department: string, { year, graduate }: { year?: number; graduate?: boolean | null } = {}) {
  const q = new URLSearchParams({ department })
  if (year) q.set('year', String(year))
  if (graduate === true || graduate === false) q.set('graduate', String(graduate))
  return request<ScheduleResult>(`/schedule?${q}`)
}
export const getDepartments = (year?: number) => request<ItemsResponse<Department>>(`/schedule/departments${year ? `?year=${year}` : ''}`)
