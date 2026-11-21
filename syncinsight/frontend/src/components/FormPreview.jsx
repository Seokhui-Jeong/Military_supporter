import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FORM_FONT, canvasMeasure, fitBox, fitLine } from '../lib/forms/fitText.js'
import { PAGE } from '../lib/forms/layouts.js'

/**
 * 서식 원본 PDF를 배경으로 깔고 값을 올려 보여 준다. 「인쇄·PDF 저장」은 브라우저 인쇄 창을 연다
 * (대상에서 「PDF로 저장」을 고르면 PDF 파일이 됨). 값은 서버로 보내지 않는다.
 *
 * @param layout  src/forms/layouts.js 의 서식 정의
 * @param data    화면 값 {name, birth_date, ...}
 * @param missing 비어 있으면 안 되는 칸 이름 목록 (있으면 인쇄 전에 알려 줌)
 */
export default function FormPreview({ layout, data, title = '미리보기', missing = [] }) {
  const [pages, setPages] = useState(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(false)
  const measure = useMemo(() => canvasMeasure(), [])

  useEffect(() => {
    let alive = true
    setPages(null)
    setError('')
    import('../lib/forms/renderPdf.js')
      .then((m) => m.renderPdfPages(`${import.meta.env.BASE_URL}forms/${layout.file}`, layout.pages))
      .then((p) => alive && setPages(p))
      .catch(() => alive && setError('서식 원본을 불러오지 못했어요. 프론트 개발 서버(npm run dev)로 열었는지 확인하세요.'))
    return () => { alive = false }
  }, [layout])

  // 인쇄: 인쇄용 사본을 body 바로 아래에 그리고, 그림이 다 준비되면 인쇄 창을 연다
  useEffect(() => {
    if (!printing) return
    let done = false
    const finish = () => { if (!done) { done = true; setPrinting(false) } }
    const root = document.getElementById('print-root')
    const imgs = [...(root?.querySelectorAll('img') || [])]
    Promise.all(imgs.map((img) => (img.decode ? img.decode().catch(() => {}) : null))).then(() => {
      window.addEventListener('afterprint', finish, { once: true })
      window.print()
      setTimeout(finish, 500)            // afterprint가 없는 브라우저
    })
    return () => window.removeEventListener('afterprint', finish)
  }, [printing])

  const sheets = pages && (
    <div className="form-sheets">
      {layout.pages.map((pg, i) => (
        <div className="form-page" key={pg} style={{ fontFamily: FORM_FONT }}>
          <img src={pages[i]} alt="" draggable="false" />
          {layout.items.filter((it) => it.page === pg).map((it, j) => <Item key={j} item={it} data={data} measure={measure} />)}
        </div>
      ))}
    </div>
  )

  return (
    <section className="form-preview" aria-label={title}>
      <div className="preview-head">
        <h2>{title}</h2>
        <button type="button" className="btn" onClick={() => setPrinting(true)} disabled={!pages || printing}>
          인쇄·PDF 저장
        </button>
      </div>
      <p className="help">인쇄 창에서 대상(프린터)을 「PDF로 저장」으로 고르면 PDF 파일로 저장돼요. 용지 A4, 여백 없음, 배율 100%로 인쇄하세요.</p>
      {missing.length > 0 && <p className="msg warning">비어 있는 칸: {missing.join(', ')}</p>}
      {error && <p className="msg error">{error}</p>}
      {!pages && !error && <p className="help">서식 불러오는 중…</p>}
      {sheets}
      {printing && sheets && createPortal(<div id="print-root">{sheets}</div>, document.body)}
    </section>
  )
}

const pct = (v, total) => `${(v / total) * 100}%`
const cq = (pt) => `${(pt / PAGE.width) * 100}cqw`           // 원본 pt → 화면 너비 비례 글자 크기

function Item({ item: it, data, measure }) {
  if (it.when && !it.when(data)) return null
  // 글자는 원본 글자 상자 위쪽(y)에 맞추되, 글꼴 윗여백만큼 살짝 올린다
  const lift = it.kind === 'text' ? it.size * 0.14 : 0
  const box = { left: pct(it.x, PAGE.width), top: pct(it.y - lift, PAGE.height) }

  if (it.kind === 'cover') {
    return <div className="fp-cover" style={{ ...box, width: pct(it.w, PAGE.width), height: pct(it.h, PAGE.height) }} />
  }
  const v = it.value?.(data)
  if (!v) return null
  if (it.kind === 'sign') {
    return <img className="fp-sign" alt="" src={v} style={{ ...box, width: pct(it.w, PAGE.width), height: pct(it.h, PAGE.height) }} />
  }
  if (it.kind === 'box') {
    const fit = fitBox(String(v), it, measure)
    return (
      <div className="fp-box" style={{ ...box, width: pct(it.w, PAGE.width), height: pct(it.h, PAGE.height), fontSize: cq(fit.size), lineHeight: it.lineHeight }}>
        {fit.lines.map((line, i) => <div key={i}>{line || ' '}</div>)}
      </div>
    )
  }
  // text: 문자열 하나 또는 [[글자, 크기], …]
  const parts = Array.isArray(v) ? v : [[String(v), fitLine(String(v), it.maxW, it.size, measure)]]
  return (
    <div className="fp-text" style={{ ...box, transform: it.align === 'right' ? 'translateX(-100%)' : undefined }}>
      {parts.map(([t, size], i) => <span key={i} style={{ fontSize: cq(size) }}>{t}</span>)}
    </div>
  )
}

/** 화면에 그려 쓰는 서명. 그림은 이 화면에만 두고 저장하지 않는다 */
export function SignaturePad({ value, onChange }) {
  const ref = useRef(null)
  const drawing = useRef(false)
  const dirty = useRef(false)

  useEffect(() => {
    const c = ref.current
    const ratio = window.devicePixelRatio || 1
    c.width = c.clientWidth * ratio
    c.height = c.clientHeight * ratio
    const ctx = c.getContext('2d')
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.4
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111'
    if (value) {
      const img = new Image()
      img.onload = () => ctx.drawImage(img, 0, 0, c.clientWidth, c.clientHeight)
      img.src = value
    }
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps

  const pos = (e) => {
    const r = ref.current.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const down = (e) => {
    e.preventDefault()
    ref.current.setPointerCapture?.(e.pointerId)
    drawing.current = true
    const ctx = ref.current.getContext('2d')
    ctx.beginPath()
    ctx.moveTo(...pos(e))
  }
  const move = (e) => {
    if (!drawing.current) return
    const ctx = ref.current.getContext('2d')
    ctx.lineTo(...pos(e))
    ctx.stroke()
    dirty.current = true
  }
  const up = () => {
    if (!drawing.current) return
    drawing.current = false
    if (dirty.current) onChange(ref.current.toDataURL('image/png'))
  }
  const clear = () => {
    const c = ref.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    dirty.current = false
    onChange('')
  }

  return (
    <div className="sign-pad">
      <canvas
        ref={ref}
        aria-label="서명 그리기"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      />
      <div className="sign-actions">
        <span className="help">손가락이나 마우스로 서명하세요. 서명은 저장하지 않아요.</span>
        <button type="button" className="btn-small ghost" onClick={clear}>지우기</button>
      </div>
    </div>
  )
}
