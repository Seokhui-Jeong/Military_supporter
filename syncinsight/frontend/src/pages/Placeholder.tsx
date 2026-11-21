import { Link } from 'react-router-dom'
import { ui } from '../ui'

export default function Placeholder({ title, reqs }: { title: string; reqs?: string }) {
  return (
    <div className={ui.placeholder}>
      <h1 className={ui.h1}>{title}</h1>
      <p className="my-4">아직 만드는 중인 화면이에요.{reqs ? ` (요구사항 ${reqs})` : ''}</p>
      <Link to="/" className={ui.btn}>홈으로</Link>
    </div>
  )
}
