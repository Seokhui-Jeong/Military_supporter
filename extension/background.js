// 확장 뒤편: 도우미가 보낸 값을 잠시 보관하고, 포털 화면에서 「채우기」를 누르면 칸에 넣는다.
// 값은 이 브라우저 메모리(storage.session)에만 두고 서버로 보내지 않는다. 「신고」 버튼은 절대 누르지 않는다.
import { HELPER_ORIGINS, KEEP_MINUTES, PORTAL_MAP } from './portal-map.js'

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

/** 여러 프레임(iframe) 결과를 칸별로 합친다: 한 곳이라도 넣었으면 성공 */
export function mergeResults(fields, frameResults) {
  const rank = { done: 0, locked: 1, nomatch: 2, skip: 3, notfound: 4 }
  return fields.map((f) => {
    const rs = frameResults.map((r) => r.find((x) => x.key === f.key)).filter(Boolean)
    rs.sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9))
    return rs[0] || { key: f.key, label: f.label, status: 'notfound' }
  })
}

/**
 * 포털 페이지 안(MAIN world)에서 실행된다. 이 함수 밖의 것을 쓰면 안 된다 (직렬화되어 페이지로 넘어감).
 * 칸 제목 오른쪽의 칸을 찾아 값을 넣는다. 선택 상자는 열어서 항목을 누른다. 「신고」·「저장」 버튼은 누르지 않는다.
 * @returns {Promise<Array<{key,label,status:'done'|'skip'|'notfound'|'nomatch'|'locked'}>>}
 */
export async function fillPortal(fields, values, labels) {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const squash = (s) => String(s || '').replace(/[\s*:]/g, '')
  const own = (el) => squash([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''))
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 }
  const fmt = (iso, f) => (f === 'YYYYMMDD' ? iso.replaceAll('-', '') : f === 'YYYY.MM.DD' ? iso.replaceAll('-', '.') : iso)
  const fire = (el, ...types) => types.forEach((t) => el.dispatchEvent(new Event(t, { bubbles: true })))
  const press = (el) => {
    const r = el.getBoundingClientRect()
    const opt = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }
    for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      el.dispatchEvent(t.startsWith('pointer') && window.PointerEvent ? new PointerEvent(t, opt) : new MouseEvent(t, opt))
    }
  }
  const type = (input, v) => {
    input.focus()
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set
    if (setter) setter.call(input, v); else input.value = v
    fire(input, 'input', 'keyup')
  }
  const commit = (input) => { fire(input, 'change'); input.blur(); fire(input, 'blur', 'focusout') }

  /** 제목 글자와 같은 div.cl-text를 찾고, 같은 줄 오른쪽에서 가장 가까운 칸(.cl-control)을 고른다 */
  const findControl = (title) => {
    const want = squash(title)
    const lab = [...document.querySelectorAll('div.cl-text')].find((e) => vis(e) && own(e) === want)
    if (!lab) return null
    const r = lab.getBoundingClientRect()
    const cy = (r.top + r.bottom) / 2
    return [...document.querySelectorAll('.cl-control.cl-combobox, .cl-control.cl-inputbox, .cl-control.cl-dateinput, .cl-control.cl-textarea')]
      .filter(vis)
      .map((c) => ({ c, b: c.getBoundingClientRect() }))
      .filter(({ b }) => b.left >= r.right - 6 && b.top - 6 <= cy && b.bottom + 6 >= cy)
      .sort((a, b) => a.b.left - b.b.left)[0]?.c || null
  }

  /** 선택 상자: 열고(또는 글자를 쳐서 거르고) 이름이 같은 항목을 누른다 */
  const pick = async (ctrl, text) => {
    const want = squash(text)
    const shown = () => squash(ctrl.querySelector('input')?.value ?? ctrl.innerText)
    if (shown() === want) return true                                   // 이미 같은 값
    const input = ctrl.querySelector('input')
    if (input) type(input, text)                                        // 거르는 상자 (주특기·병과)
    else press(ctrl.querySelector('[role=combobox]') || ctrl)
    for (let i = 0; i < 12; i++) {
      await sleep(150)
      const items = [...document.querySelectorAll('body *')].filter((e) => vis(e) && own(e) === want && !e.closest('[role=combobox], .cl-preventinput, .cl-inputbox, .cl-dateinput'))
      const item = items.find((e) => e.getAttribute('role') === 'option' || /item|list/i.test(e.className)) || items[0]
      if (item) {
        press(item)
        await sleep(200)
        if (input) commit(input)
        return shown() === want
      }
      if (input && i === 4) press(ctrl)                                  // 글자로 안 열리면 눌러서 열기
    }
    const esc = new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true })
    ;(document.activeElement || document.body).dispatchEvent(esc)
    if (input) commit(input)
    return false
  }

  const out = []
  for (const f of fields) {
    const raw = values[f.key]
    const base = { key: f.key, label: f.label }
    if (raw == null || raw === '') { out.push({ ...base, status: 'skip' }); continue }
    const ctrl = findControl(f.label)
    if (!ctrl) { out.push({ ...base, status: 'notfound' }); continue }
    if (ctrl.classList.contains('cl-disabled')) { out.push({ ...base, status: 'locked' }); continue }
    if (f.kind === 'combo') {
      const ok = await pick(ctrl, labels[f.key] || raw)
      out.push({ ...base, status: ok ? 'done' : 'nomatch' })
      if (ok && f.wait) await sleep(f.wait)
      continue
    }
    const input = ctrl.querySelector('input, textarea')
    if (!input) { out.push({ ...base, status: 'notfound' }); continue }
    const v = f.kind === 'date' ? fmt(raw, f.format) : raw
    type(input, v)
    commit(input)
    await sleep(50)
    out.push({ ...base, status: input.value ? 'done' : 'nomatch' })   // 날짜 칸은 포털이 모양을 바꿔 보여 줄 수 있어 비었는지만 본다
  }
  return out
}
