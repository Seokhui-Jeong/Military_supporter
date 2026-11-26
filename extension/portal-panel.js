// 포털 화면에 붙는다. 예비군신고 화면이고 도우미에서 보낸 값이 있으면 오른쪽 아래에 「포털 칸에 채우기」 창을 띄운다.
// 값을 넣는 일은 확장 뒤편(background.js → fill-portal.js fillPortal)이 한다. 「신고」 버튼은 학생이 직접 누른다.
(() => {
  if (window.top !== window) return                       // 창은 맨 위 화면에만
  let host = null

  const STATUS = { done: '넣음', skip: '값 없음', notfound: '칸을 못 찾음', nomatch: '선택지에 없음', locked: '잠김' }

  function render(fill, map, keepMinutes, results, message) {
    if (!host) {
      host = document.createElement('div')
      host.id = 'yebigun-helper-panel'
      host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647'
      host.attachShadow({ mode: 'open' })
      document.documentElement.appendChild(host)
    }
    const n = Object.keys(fill.values).length
    const left = Math.max(0, Math.round(keepMinutes - (Date.now() - fill.savedAt) / 60000))
    const rows = (results || []).filter((r) => r.status !== 'skip').map((r) =>
      `<li class="${r.status}"><b>${esc(r.label)}</b> ${STATUS[r.status] || r.status}</li>`).join('')
    host.shadowRoot.innerHTML = `
      <style>
        .box{font:14px/1.45 'Malgun Gothic',sans-serif;background:#fff;color:#1d2421;border:2px solid #2f5d50;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,.2);padding:12px 14px;width:280px}
        h1{font-size:15px;margin:0 0 4px;color:#2f5d50} p{margin:4px 0} .muted{color:#5d6963;font-size:12px}
        button{font:inherit;border:0;border-radius:6px;padding:7px 12px;cursor:pointer}
        .go{background:#2f5d50;color:#fff} .ghost{background:#eef1ee;color:#1d2421;margin-left:6px}
        ul{list-style:none;margin:8px 0 0;padding:0;max-height:180px;overflow:auto;font-size:13px}
        li{padding:2px 0} li.done{color:#1d7a46} li.notfound,li.nomatch,li.locked{color:#b42318}
        .x{position:absolute;top:6px;right:10px;background:none;padding:0;font-size:16px;color:#5d6963}
      </style>
      <div class="box" role="dialog" aria-label="학생예비군 도우미">
        <button class="x" id="close" aria-label="닫기">×</button>
        <h1>학생예비군 도우미</h1>
        <p>도우미에서 보낸 값 ${n}개 <span class="muted">(${left}분 뒤 자동 삭제)</span></p>
        
        <div><button class="go" id="fill">포털 칸에 채우기</button><button class="ghost" id="clear">값 지우기</button></div>
        ${message ? `<p>${esc(message)}</p>` : ''}
        ${rows ? `<ul>${rows}</ul>` : ''}
        <p class="muted">넣은 값을 확인한 뒤 「신고」 버튼은 직접 누르세요.</p>
      </div>`
    const $ = (id) => host.shadowRoot.getElementById(id)
    $('close').onclick = () => { host.remove(); host = null }
    $('clear').onclick = () => chrome.runtime.sendMessage({ type: 'CLEAR' }, () => { host.remove(); host = null })
    $('fill').onclick = () => {
      $('fill').disabled = true
      chrome.runtime.sendMessage({ type: 'FILL' }, (r) => {
        if (!r?.ok) return render(fill, map, keepMinutes, null, r?.error || '채우지 못했어요.')
        const done = r.results.filter((x) => x.status === 'done').length
        const miss = r.results.filter((x) => x.status === 'notfound' || x.status === 'nomatch').length
        const locked = r.results.filter((x) => x.status === 'locked').length
        const msg = locked && !done
          ? '포털 칸이 잠겨 있어요 (지금은 수정할 수 없는 상태). 포털에서 수정·신규 등 입력할 수 있게 하는 버튼을 누른 뒤 다시 채우세요.'
          : `${done}개를 넣었어요.${miss + locked ? ` ${miss + locked}개는 직접 확인·입력하세요.` : ''}`
        render(fill, map, keepMinutes, r.results, msg)
      })
    }
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  }

  function check() {
    chrome.runtime.sendMessage({ type: 'GET' }, (r) => {
      if (chrome.runtime.lastError || !r?.fill || !Object.keys(r.fill.values).length) return
      const { map } = r
      if (!map.urls.some((u) => new RegExp(u).test(location.href))) return
      if (map.pageText && !(document.body?.innerText || '').includes(map.pageText)) return
      if (!host) render(r.fill, map, r.keepMinutes)
    })
  }

  check()
  // 포털은 화면을 나중에 그리는 경우가 많아 잠시 다시 확인한다
  let tries = 0
  const timer = setInterval(() => { if (host || ++tries > 10) clearInterval(timer); else check() }, 1500)
})()
