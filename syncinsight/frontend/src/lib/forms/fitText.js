// 서식 칸 안에 글자를 맞춘다 (줄바꿈, 글자 크기 줄이기). measure(글자, 크기) → 너비(pt)를 받아 쓴다.
// 화면과 인쇄가 같은 결과를 내도록 브라우저 글꼴 측정값으로 계산한다 (테스트에서는 가짜 측정 함수 사용).

export const FORM_FONT = "'Malgun Gothic', '맑은 고딕', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Noto Sans CJK KR', sans-serif"

/** 브라우저 canvas로 글자 너비를 잰다 (pt 단위로 그대로 사용) */
export function canvasMeasure() {
  const ctx = document.createElement('canvas').getContext('2d')
  return (text, size) => {
    ctx.font = `${size}px ${FORM_FONT}`
    return ctx.measureText(text).width
  }
}

/** 한 줄 글자가 maxW를 넘으면 맞을 때까지 크기를 줄인다 */
export function fitLine(text, maxW, size, measure, minSize = 6) {
  if (!maxW || !text) return size
  let s = size
  while (s > minSize && measure(text, s) > maxW) s -= 0.25
  return s
}

/** 너비 maxW에 맞춰 줄을 나눈다. 띄어쓰기에서 먼저 나누고, 한 낱말이 너무 길면 글자 단위로 나눈다 */
export function wrapText(text, maxW, size, measure) {
  const lines = []
  for (const para of String(text || '').replace(/\r/g, '').split('\n')) {
    let line = ''
    for (const word of para.split(/(\s+)/)) {
      if (!word) continue
      const next = line + word
      if (measure(next, size) <= maxW) { line = next; continue }
      if (line.trim()) lines.push(line.trimEnd())
      line = /^\s+$/.test(word) ? '' : word
      while (measure(line, size) > maxW && line.length > 1) {       // 긴 낱말: 글자 단위
        let i = line.length - 1
        while (i > 1 && measure(line.slice(0, i), size) > maxW) i--
        lines.push(line.slice(0, i))
        line = line.slice(i)
      }
    }
    lines.push(line.trimEnd())
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop()
  return lines
}

/** 상자(w×h) 안에 들어가도록 줄바꿈하고, 넘치면 글자를 줄인다. overflow=true면 최소 크기로도 넘침 */
export function fitBox(text, { w, h, size, minSize = 6, lineHeight = 1.5 }, measure) {
  let s = size
  for (;;) {
    const lines = wrapText(text, w, s, measure)
    if (lines.length * s * lineHeight <= h + 0.01 || s <= minSize) {
      return { size: s, lines, overflow: lines.length * s * lineHeight > h + 0.01 }
    }
    s = Math.max(minSize, s - 0.25)
  }
}
