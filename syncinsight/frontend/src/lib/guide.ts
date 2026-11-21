// 가이드 화면 계산 로직 (FR-GD-02)

/**
 * 전역(소집해제) 연도로 올해 예비군 연차와 훈련 대상을 알려 준다.
 * 전역한 해 = 0년차, 1~6년차 = 기본훈련 8시간, 7~8년차 = 비상소집점검(신고는 필요), 9년차 이상 = 예비군 기간 종료
 * 근거: 충남대 예비군 훈련 안내문(2026), 2026 후반기 전입신고 안내
 */
export type ReserveStatus = 'invalid' | 'none' | 'basic' | 'check' | 'over'
export interface ReserveYear { year: number | null; status: ReserveStatus; message: string }

export function reserveYear(dischargeYear: number | string, thisYear: number = new Date().getFullYear()): ReserveYear {
  const y = Number(dischargeYear)
  if (!Number.isInteger(y) || y < 1950 || y > thisYear) {
    return { year: null, status: 'invalid', message: `전역 연도를 ${thisYear}년 이하의 네 자리 숫자로 입력하세요.` }
  }
  const year = thisYear - y
  if (year === 0) return { year, status: 'none', message: '올해 전역해서 0년차예요. 올해는 훈련이 없지만 복학했다면 예비군 신고는 해야 해요.' }
  if (year <= 6) return { year, status: 'basic', message: `${year}년차예요. 학생예비군 기본훈련(1일 8시간) 대상이에요.` }
  if (year <= 8) return { year, status: 'check', message: `${year}년차예요. 훈련은 없고 비상소집점검 대상이라 예비군 신고는 해야 해요.` }
  return { year, status: 'over', message: `${year}년차예요. 예비군 기간(8년)이 끝나 대상이 아니에요.` }
}
