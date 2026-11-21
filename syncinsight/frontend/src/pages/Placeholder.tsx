import { Link } from 'react-router-dom'

export default function Placeholder({ title, reqs }: { title: string; reqs?: string }) {
  return (
    <div className="placeholder">
      <h1>{title}</h1>
      <p>아직 만드는 중인 화면이에요.{reqs ? ` (요구사항 ${reqs})` : ''}</p>
      <Link to="/" className="btn">홈으로</Link>
    </div>
  )
}
