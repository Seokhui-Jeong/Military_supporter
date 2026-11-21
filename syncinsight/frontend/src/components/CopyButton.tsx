import { useState } from 'react'
import { ui } from '../ui'

export default function CopyButton({ text, label = '복사' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setDone(true)
      setTimeout(() => setDone(false), 1200)
    } catch {
      window.prompt('아래 값을 복사하세요', text)
    }
  }
  return (
    <button type="button" className={ui.btnSmall} onClick={copy} disabled={!text}>
      {done ? '복사됨' : label}
    </button>
  )
}
