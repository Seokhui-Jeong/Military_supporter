/** 도우미 답의 **굵게** 표시를 나눈다. 짝이 맞고 한 줄 안에 있는 것만 (나머지 별표는 글자 그대로) */
const BOLD = /(\*\*[^*\n]+\*\*)/g

export function splitBold(text: string): Array<{ bold: boolean; text: string }> {
  return text.split(BOLD).filter(Boolean).map((p) => (/^\*\*[^*\n]+\*\*$/.test(p) ? { bold: true, text: p.slice(2, -2) } : { bold: false, text: p }))
}
