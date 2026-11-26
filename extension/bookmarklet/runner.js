// 북마클릿 「포털 자동 입력」 본문 (설치 없이 쓰는 방법). 포털 예비군신고 화면에서 북마크를 누르면 실행된다.
// syncinsight/frontend scripts/sync-extension.mjs가 아래 자리표시자를 채워 javascript: 주소로 만든다:
//   __FIELDS__ = portal-map.js의 PORTAL_MAP.fields, __FILL__ = fill-portal.js의 fillPortal, __MERGE__ = mergeResults
// 값은 학생이 도우미에서 복사해 붙여 넣는다 (북마크에 개인정보를 저장하지 않는다). 「신고」 버튼은 누르지 않는다.
(async () => {
  if (window.__yebigunFilling) return
  window.__yebigunFilling = true
  try {
    const FIELDS = __FIELDS__
    const fillPortal = __FILL__
    const mergeResults = __MERGE__
    const STATUS = { done: '넣음', skip: '값 없음', notfound: '칸을 못 찾음', nomatch: '선택지에 없음', locked: '잠김' }

    const text = window.prompt('학생예비군 도우미 「포털 입력값 복사」로 복사한 값을 붙여 넣고 확인을 누르세요. (Ctrl+V)')
    if (!text) return
    let data = null
    try { data = JSON.parse(text.slice(text.indexOf('{'))) } catch { /* 아래에서 안내 */ }
    if (!data || data.source !== 'yebigun-helper' || typeof data.values !== 'object') {
      window.alert('도우미에서 복사한 값이 아니에요. 도우미 예비군신고 화면에서 「포털 입력값 복사」를 다시 누른 뒤 붙여 넣으세요.')
      return
    }
    // 아는 칸·짧은 글자만 남긴다 (확장 background.js cleanPayload와 같음)
    const keys = new Set(FIELDS.map((f) => f.key))
    const values = {}
    const labels = {}
    for (const [k, v] of Object.entries(data.values)) {
      if (!keys.has(k) || typeof v !== 'string' || !v.trim() || v.length > 200) continue
      values[k] = v.trim()
      const l = data.labels && data.labels[k]
      if (typeof l === 'string' && l.length <= 200) labels[k] = l
    }

    // 이 화면과 같은 주소의 프레임(iframe)을 모두 찾아 칸을 채운다 (칸이 프레임 안에 있어도 되도록)
    const wins = []
    const walk = (w) => {
      wins.push(w)
      for (let i = 0; i < w.frames.length; i++) {
        try { if (w.frames[i].document) walk(w.frames[i]) } catch { /* 다른 주소의 프레임은 건너뜀 */ }
      }
    }
    walk(window)
    const results = []
    for (const w of wins) {
      try { results.push(await fillPortal(FIELDS, values, labels, w)) } catch { /* 다음 프레임 */ }
    }
    const merged = mergeResults(FIELDS, results).filter((r) => r.status !== 'skip')
    const done = merged.filter((r) => r.status === 'done').length

    // 결과 창 (오른쪽 아래). 확장의 「포털 칸에 채우기」 창과 같은 모양
    document.getElementById('yebigun-bookmarklet-result')?.remove()
    const host = document.createElement('div')
    host.id = 'yebigun-bookmarklet-result'
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647'
    const box = host.attachShadow({ mode: 'open' })
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
    const locked = merged.some((r) => r.status === 'locked')
    box.innerHTML = `
      <style>
        .box{font:14px/1.45 'Malgun Gothic',sans-serif;background:#fff;color:#1d2421;border:2px solid #2f5d50;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.2);padding:12px 14px;width:280px}
        h1{font-size:15px;margin:0 0 4px;color:#2f5d50} p{margin:4px 0} .muted{color:#5d6963;font-size:12px}
        ul{margin:6px 0;padding:0;list-style:none;max-height:220px;overflow:auto} li{font-size:13px;padding:1px 0}
        li.done{color:#1d7a46} li.notfound,li.nomatch,li.locked{color:#b42318}
        button{font:inherit;border:0;border-radius:6px;padding:4px 10px;background:#eef1ee;cursor:pointer;float:right}
      </style>
      <div class="box">
        <button id="x" aria-label="닫기">닫기</button>
        <h1>학생예비군 도우미</h1>
        <p>${done}개를 넣었어요.</p>
        ${locked ? '<p class="muted">칸이 잠겨 있어요. 포털의 수정·신규 버튼으로 입력할 수 있게 한 뒤 북마크를 다시 누르세요.</p>' : ''}
        <ul>${merged.map((r) => `<li class="${r.status}"><b>${esc(r.label)}</b> ${STATUS[r.status] || r.status}</li>`).join('')}</ul>
        <p class="muted">넣은 값을 확인한 뒤 「신고」 버튼은 직접 누르세요. 못 넣은 칸은 직접 입력하세요.</p>
      </div>`
    box.getElementById('x').onclick = () => host.remove()
    document.documentElement.appendChild(host)
  } finally {
    window.__yebigunFilling = false
  }
})()
