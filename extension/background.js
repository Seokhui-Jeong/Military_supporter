// 확장 뒤편: 도우미가 보낸 값을 잠시 보관하고, 포털 화면에서 「채우기」를 누르면 칸에 넣는다.
// 값은 이 브라우저 메모리(storage.session)에만 두고 서버로 보내지 않는다. 「신고」 버튼은 절대 누르지 않는다.
import { HELPER_ORIGINS, KEEP_MINUTES, PORTAL_MAP } from './portal-map.js'
import { fillPortal, mergeResults } from './fill-portal.js'

const KEYS = new Set(PORTAL_MAP.fields.map((f) => f.key))

async function getSaved() {
  const { fill } = await chrome.storage.session.get('fill')
  if (!fill) return null
  if (Date.now() - fill.savedAt > KEEP_MINUTES * 60 * 1000) {
    await chrome.storage.session.remove('fill')
    return null
  }
  return fill
}

/** 도우미가 보낸 값에서 아는 칸·짧은 글자만 남긴다 */
function cleanPayload(p) {
  const values = {}
  const labels = {}
  for (const [k, v] of Object.entries(p?.values || {})) {
    if (!KEYS.has(k) || typeof v !== 'string' || !v.trim() || v.length > 200) continue
    values[k] = v.trim()
    const l = p.labels?.[k]
    if (typeof l === 'string' && l.length <= 200) labels[k] = l
  }
  return { values, labels }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  (async () => {
    if (msg?.type === 'SAVE') {
      const origin = sender.origin || (sender.url && new URL(sender.url).origin)
      if (!HELPER_ORIGINS.includes(origin)) return reply({ ok: false, error: '허용되지 않은 주소' })
      const { values, labels } = cleanPayload(msg.payload)
      await chrome.storage.session.set({ fill: { values, labels, savedAt: Date.now() } })
      return reply({ ok: true, count: Object.keys(values).length })
    }
    if (msg?.type === 'GET') return reply({ fill: await getSaved(), map: PORTAL_MAP, keepMinutes: KEEP_MINUTES })
    if (msg?.type === 'CLEAR') { await chrome.storage.session.remove('fill'); return reply({ ok: true }) }
    if (msg?.type === 'FILL') {
      const fill = await getSaved()
      if (!fill) return reply({ ok: false, error: '보관된 값이 없어요. 도우미에서 다시 보내 주세요.' })
      const frames = await chrome.scripting.executeScript({
        target: { tabId: sender.tab.id, allFrames: true },
        world: 'MAIN',                       // 포털 화면 프레임워크(WebSquare 등)의 부품에 값을 넣으려면 페이지 쪽에서 실행
        func: fillPortal,
        args: [PORTAL_MAP.fields, fill.values, fill.labels],
      })
      return reply({ ok: true, results: mergeResults(PORTAL_MAP.fields, frames.map((f) => f.result).filter(Boolean)) })
    }
    return reply({ ok: false, error: '알 수 없는 요청' })
  })()
  return true                                // 비동기 응답
})
