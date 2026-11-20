// 학생 입력값은 이 브라우저에만 저장한다 (서버로 보내지 않음). 저장이 막힌 환경에서도 화면은 동작해야 한다.
export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch { /* 저장 불가: 무시 */ }
}

export function remove(key) {
  try {
    localStorage.removeItem(key)
  } catch { /* 무시 */ }
}

export const KEYS = {
  portalReport: 'yebigun.portalReport',
  profile: 'yebigun.profile',          // 내 정보 (성명·생년월일·연락처·주소) — 연기신청서·개인사유서가 같이 씀
  defer: 'yebigun.defer',
  statement: 'yebigun.statement',
  schedule: 'yebigun.schedule',        // 내 학과·학부/대학원 (훈련 일정 보기용, 개인정보 아님)
  chat: (mode) => `yebigun.chat.${mode}`,
}
