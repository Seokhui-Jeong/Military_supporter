// 백엔드 API 호출 모음. 형식은 docs/API.md를 따른다.
const BASE = '/api'

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(BASE + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })
  } catch {
    throw new Error('서버에 연결할 수 없어요. 백엔드(uvicorn)가 켜져 있는지 확인하세요.')
  }
  if (!res.ok) {
    let detail = ''
    try {
      const body = await res.json()
      detail = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch { /* 본문 없음 */ }
    throw new Error(`요청 실패 (${res.status}) ${detail}`.trim())
  }
  return res.json()
}

export function getFormFields(formCode) {
  return request(`/forms/${formCode}/fields`)
}

export function getCodes(codeType, { service, rankGroup } = {}) {
  const q = new URLSearchParams()
  if (service) q.set('service', service)
  if (rankGroup) q.set('rank_group', rankGroup)
  const qs = q.toString()
  return request(`/codes/${codeType}${qs ? `?${qs}` : ''}`)
}

export function sendChat(modeCode, messages) {
  return request('/chat', {
    method: 'POST',
    body: JSON.stringify({ mode_code: modeCode, messages }),
  })
}

/** 서식 검사. 값은 검사에만 쓰고 서버에 저장하지 않는다 (docs/API.md) */
export function validateForm(formCode, values) {
  const clean = Object.fromEntries(
    Object.entries(values || {}).filter(([k, v]) => !k.startsWith('_') && v != null && typeof v !== 'object' && String(v).trim() !== ''),
  )
  return request(`/forms/${formCode}/validate`, { method: 'POST', body: JSON.stringify({ values: clean }) })
}

export const getTrainingTypes = () => request('/training-types')
export const getDeferReasons = () => request('/defer-reasons')
export const getDeadline = (trainingType, trainingDate) =>
  request(`/deadline?training_type=${encodeURIComponent(trainingType)}&training_date=${encodeURIComponent(trainingDate)}`)

/** 학과별 훈련 일정 (박현민 /api/schedule). 학과 이름은 오타·줄임말도 된다 */
export function getSchedule(department, { year, graduate } = {}) {
  const q = new URLSearchParams({ department })
  if (year) q.set('year', year)
  if (graduate === true || graduate === false) q.set('graduate', graduate)
  return request(`/schedule?${q}`)
}
export const getDepartments = (year) => request(`/schedule/departments${year ? `?year=${year}` : ''}`)
