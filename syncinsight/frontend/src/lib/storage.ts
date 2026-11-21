// 학생 입력값은 이 브라우저(localStorage)에만 저장한다. 서버에는 저장하지 않는다(검사·도우미 답변에만 쓰고 버림).
// 싱크인사이트 안에서는 플랫폼과 같은 저장소를 쓰므로 키는 모두 'yebigun.'으로 시작하고, 여기 KEYS에만 적는다.
// 저장이 막힌 환경(사생활 보호 창 등)에서도 화면은 동작해야 한다.
export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch { /* 저장 불가: 무시 */ }
}

export function remove(key: string): void {
  try {
    localStorage.removeItem(key)
  } catch { /* 무시 */ }
}

/** 이 도구가 쓰는 저장 키 전부. 개인정보가 들어가는 키는 화면에 「지우기」 버튼이 있다 */
export const KEYS = {
  // ── 개인정보 있음 ──
  profile: 'yebigun.profile',          // 내 정보 (성명·생년월일·연락처·주소) — 연기신청서·개인사유서가 같이 씀 → 「내 정보 지우기」
  portalReport: 'yebigun.portalReport', // 예비군신고 입력값 (군번·입대/전역일 등) → 「전체 삭제」
  defer: 'yebigun.defer',              // 연기신청서 입력값 (사유·세대주·군번 등) → 「연기 내용 지우기」
  statement: 'yebigun.statement',      // 개인사유서 사유 내용 → 「사유·서명 지우기」
  chat: (mode: string) => `yebigun.chat.${mode}`, // 도우미 대화 (군번·주민등록번호는 보내지 말라고 안내) → 「대화 지우기」
  // ── 개인정보 아님 ──
  schedule: 'yebigun.schedule',        // 내 학과·학부/대학원 (훈련 일정 보기용)
  dischargeYear: 'yebigun.dischargeYear', // 전역 연도 (연차 계산용)
  checklist: 'yebigun.checklist',      // 준비물 체크 표시
}
