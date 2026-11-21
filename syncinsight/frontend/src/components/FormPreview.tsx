import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { FORM_FONT, canvasMeasure, fitBox, fitLine, type Measure } from '../lib/forms/fitText'
import { PAGE, type FormLayout, type LayoutData, type LayoutItem, type Run } from '../lib/forms/layouts'
import { cx, ui } from '../ui'

/**
 * 서식 원본 PDF를 배경으로 깔고 값을 올려 보여 준다. 「인쇄·PDF 저장」은 브라우저 인쇄 창을 연다
 * (대상에서 「PDF로 저장」을 고르면 PDF 파일이 됨). 값은 서버로 보내지 않는다.
 */
interface Props {
  /** lib/forms/layouts 의 서식 정의 */
  layout: FormLayout
  /** 서식 값 (toLayoutData로 만든 {name, birth_date, ...}) */
  data: LayoutData
  title?: string
  /** 비어 있으면 안 되는 칸 이름 목록 (있으면 인쇄 전에 알려 줌) */
  missing?: readonly string[]
}

export default function FormPreview({ layout, data, title = '미리보기', missing = [] }: Props) {
  const [pages, setPages] = useState<string[] | null>(null)
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(false)
  const measure = useMemo(() => canvasMeasure(), [])

  useEffect(() => {
    let alive = true
    setPages(null)
    setError('')
    import('../lib/forms/renderPdf')
      .then((m) => m.renderPdfPages(`${import.meta.env.BASE_URL}forms/${layout.file}`, layout.pages))
      .then((p) => { if (alive) setPages(p) })
      .catch(() => { if (alive) setError('서식 원본을 불러오지 못했어요. 프론트 개발 서버(npm run dev)로 열었는지 확인하세요.') })
    return () => { alive = false }
  }, [layout])

  // 인쇄: 인쇄용 사본을 body 바로 아래에 그리고, 그림이 다 준비되면 인쇄 창을 연다
  useEffect(() => {
    if (!printing) return
    let done = false
    const finish = () => { if (!done) { done = true; setPrinting(false) } }
    const root = document.getElementById('print-root')
    const imgs = [...(root?.querySelectorAll('img') ?? [])]
    Promise.all(imgs.map((img) => (img.decode ? img.decode().catch(() => {}) : null))).then(() => {
      window.addEventListener('afterprint', finish, { once: true })
      window.print()
      setTimeout(finish, 500)            // afterprint가 없는 브라우저
    })
    return () => window.removeEventListener('afterprint', finish)
  }, [printing])

  const sheets = pages && (
    <div className={ui.formSheets}>
      {layout.pages.map((pg, i) => (
        <div className={ui.formPage} key={pg} style={{ fontFamily: FORM_FONT }}>
          <img className={ui.formPageImg} src={pages[i]} alt="" draggable="false" />
          {layout.items.filter((it) => it.page === pg).map((it, j) => <Item key={j} item={it} data={data} measure={measure} />)}
        </div>
      ))}
    </div>
  )

  return (
    <section className={ui.formPreview} aria-label={title}>
      <div className={ui.previewHead}>
        <h2 className={ui.h2}>{title}</h2>
        <button type="button" className={ui.btn} onClick={() => setPrinting(true)} disabled={!pages || printing}>
          인쇄·PDF 저장
        </button>
      </div>
      <p className={cx(ui.help, 'my-1.5')}>인쇄 창에서 대상(프린터)을 「PDF로 저장」으로 고르면 PDF 파일로 저장돼요. 용지 A4, 여백 없음, 배율 100%로 인쇄하세요.</p>
      {missing.length > 0 && <p className={cx(ui.msgWarning, 'my-1.5')}>비어 있는 칸: {missing.join(', ')}</p>}
      {error && <p className={cx(ui.msgError, 'my-1.5')}>{error}</p>}
      {!pages && !error && <p className={cx(ui.help, 'my-1.5')}>서식 불러오는 중…</p>}
      {sheets}
      {printing && sheets && createPortal(<div id="print-root">{sheets}</div>, document.body)}
    </section>
  )
}

const pct = (v: number | undefined, total: number): string => `${((v ?? 0) / total) * 100}%`
const cq = (pt: number): string => `${(pt / PAGE.width) * 100}cqw`           // 원본 pt → 화면 너비 비례 글자 크기

function Item({ item: it, data, measure }: { item: LayoutItem; data: LayoutData; measure: Measure }) {
  if (it.when && !it.when(data)) return null
  // 글자는 원본 글자 상자 위쪽(y)에 맞추되, 글꼴 윗여백만큼 살짝 올린다
  const size = it.size ?? 10
  const lift = it.kind === 'text' ? size * 0.14 : 0
  const box = { left: pct(it.x, PAGE.width), top: pct(it.y - lift, PAGE.height) }

  if (it.kind === 'cover') {
    return <div className={ui.fpCover} style={{ ...box, width: pct(it.w, PAGE.width), height: pct(it.h, PAGE.height) }} />
  }
  const v = it.value?.(data)
  if (!v) return null
  if (it.kind === 'sign') {
    return <img className={ui.fpSign} alt="" src={String(v)} style={{ ...box, width: pct(it.w, PAGE.width), height: pct(it.h, PAGE.height) }} />
  }
  if (it.kind === 'box') {
    const fit = fitBox(String(v), { w: it.w ?? 0, h: it.h ?? 0, size, minSize: it.minSize, lineHeight: it.lineHeight }, measure)
    return (
      <div className={ui.fpBox} style={{ ...box, width: pct(it.w, PAGE.width), height: pct(it.h, PAGE.height), fontSize: cq(fit.size), lineHeight: it.lineHeight }}>
        {fit.lines.map((line, i) => <div key={i}>{line || ' '}</div>)}
      </div>
    )
  }
  // text: 문자열 하나 또는 [[글자, 크기], …]
  const parts: Run[] = Array.isArray(v) ? v : [[String(v), fitLine(String(v), it.maxW, size, measure)]]
  return (
    <div className={ui.fpText} style={{ ...box, transform: it.align === 'right' ? 'translateX(-100%)' : undefined }}>
      {parts.map(([t, size], i) => <span key={i} style={{ fontSize: cq(size) }}>{t}</span>)}
    </div>
  )
}

/** 화면에 그려 쓰는 서명. 그림은 이 화면에만 두고 저장하지 않는다 */
export function SignaturePad({ value, onChange }: { value: string; onChange: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const dirty = useRef(false)

  useEffect(() => {
    const c = ref.current
    if (!c) return
    const ratio = window.devicePixelRatio || 1
    c.width = c.clientWidth * ratio
    c.height = c.clientHeight * ratio
    const ctx = c.getContext('2d')!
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

  const pos = (e: PointerEvent<HTMLCanvasElement>, c: HTMLCanvasElement): [number, number] => {
    const r = c.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current
    if (!c) return
    e.preventDefault()
    c.setPointerCapture?.(e.pointerId)
    drawing.current = true
    const ctx = c.getContext('2d')!
    ctx.beginPath()
    ctx.moveTo(...pos(e, c))
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = ref.current
    if (!drawing.current || !c) return
    const ctx = c.getContext('2d')!
    ctx.lineTo(...pos(e, c))
    ctx.stroke()
    dirty.current = true
  }
  const up = () => {
    if (!drawing.current || !ref.current) return
    drawing.current = false
    if (dirty.current) onChange(ref.current.toDataURL('image/png'))
  }
  const clear = () => {
    const c = ref.current
    if (!c) return
    c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
    dirty.current = false
    onChange('')
  }

  return (
    <div>
      <canvas
        className={ui.signCanvas}
        ref={ref}
        aria-label="서명 그리기"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      />
      <div className={ui.signActions}>
        <span className={ui.help}>손가락이나 마우스로 서명하세요. 서명은 저장하지 않아요.</span>
        <button type="button" className={ui.btnGhost} onClick={clear}>지우기</button>
      </div>
    </div>
  )
}
