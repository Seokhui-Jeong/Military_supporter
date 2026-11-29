import { splitBold } from '../lib/boldText'

/** 도우미 답에서 **굵게** 표시만 살린다. HTML로 넣지 않고 React 요소로 만든다 */
export default function RichText({ text }: { text: string }) {
  return <>{splitBold(text).map((p, i) => (p.bold ? <strong key={i}>{p.text}</strong> : p.text))}</>
}
