// 포털 칸 채우기 (확장 background.js와 도우미 사이트의 북마클릿이 같이 쓴다). 크롬 API를 쓰지 않는다.
// 북마클릿은 syncinsight/frontend scripts/sync-extension.mjs가 이 파일과 bookmarklet/runner.js로 만든다.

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
 * 포털 페이지 안에서 실행된다. 이 함수 밖의 것을 쓰면 안 된다 (확장은 직렬화해 페이지로 넘기고, 북마클릿은 그대로 넣는다).
 * 칸 제목 오른쪽의 칸을 찾아 값을 넣는다. 선택 상자는 열어서 항목을 누른다. 「신고」·「저장」 버튼은 누르지 않는다.
 * root: 칸이 있는 창 (확장은 각 프레임 안에서 실행하므로 기본값, 북마클릿은 프레임마다 그 창을 넘긴다)
 * @returns {Promise<Array<{key,label,status:'done'|'skip'|'notfound'|'nomatch'|'locked'}>>}
 */
export async function fillPortal(fields, values, labels, root = globalThis) {
  const window = root
  const document = root.document
  const { Event, MouseEvent, KeyboardEvent } = root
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
      el.dispatchEvent(t.startsWith('pointer') && window.PointerEvent ? new window.PointerEvent(t, opt) : new MouseEvent(t, opt))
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
