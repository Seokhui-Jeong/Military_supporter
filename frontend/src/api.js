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
