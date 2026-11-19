// 확장 아이콘을 누르면 보관 중인 값을 보여 준다 (군번은 가림).
const body = document.getElementById('body')
const mask = (k, v) => (k === 'mil_number' && v.length > 4 ? '•'.repeat(v.length - 4) + v.slice(-4) : v)

chrome.runtime.sendMessage({ type: 'GET' }, (r) => {
  if (!r?.fill) {
    body.innerHTML = '<p>보관 중인 값이 없어요.</p>'
    return
  }
  const { fill, map, keepMinutes } = r
  const left = Math.max(0, Math.round(keepMinutes - (Date.now() - fill.savedAt) / 60000))
  const rows = map.fields.filter((f) => fill.values[f.key])
    .map((f) => `<tr><th>${f.label}</th><td></td></tr>`).join('')
  body.innerHTML = `<p>값 ${Object.keys(fill.values).length}개 · ${left}분 뒤 자동 삭제</p><table>${rows}</table><button id="clear">값 지우기</button>`
  const tds = body.querySelectorAll('td')
  map.fields.filter((f) => fill.values[f.key]).forEach((f, i) => {
    tds[i].textContent = mask(f.key, fill.labels[f.key] || fill.values[f.key])   // 글자만 넣어 HTML로 해석되지 않게
  })
  document.getElementById('clear').onclick = () => chrome.runtime.sendMessage({ type: 'CLEAR' }, () => { body.innerHTML = '<p>지웠어요.</p>' })
})
