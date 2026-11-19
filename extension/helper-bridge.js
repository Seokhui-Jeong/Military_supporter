// 도우미 화면(localhost 등)에 붙는다. 화면이 window.postMessage로 보낸 값을 확장 뒤편에 넘긴다.
// 약속: 화면 → {source:'yebigun-helper', type:'PING'|'SAVE', payload}, 확장 → {source:'yebigun-extension', type:'PONG'|'SAVED'}
(() => {
  const version = chrome.runtime.getManifest().version
  const say = (msg) => window.postMessage({ source: 'yebigun-extension', version, ...msg }, location.origin)

  window.addEventListener('message', (e) => {
    if (e.source !== window || e.origin !== location.origin) return
    const m = e.data
    if (!m || m.source !== 'yebigun-helper') return
    if (m.type === 'PING') say({ type: 'PONG' })
    if (m.type === 'SAVE') {
      chrome.runtime.sendMessage({ type: 'SAVE', payload: m.payload }, (r) => {
        say({ type: 'SAVED', ok: Boolean(r?.ok), count: r?.count || 0, error: r?.error || chrome.runtime.lastError?.message })
      })
    }
  })
  say({ type: 'PONG' })
})()
