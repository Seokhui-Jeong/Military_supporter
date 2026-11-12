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
  chat: (mode) => `yebigun.chat.${mode}`,
}
