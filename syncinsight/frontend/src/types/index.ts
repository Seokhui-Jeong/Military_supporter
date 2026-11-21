// 화면 전체에서 같이 쓰는 타입. API 응답 형식은 docs/API.md, 싱크인사이트 공통 응답은 가이드 5.3절.
// F2(TypeScript 변환)에서 화면·로직 파일을 옮기며 채운다.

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
