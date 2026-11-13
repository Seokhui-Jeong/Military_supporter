import { Link } from 'react-router-dom'

const TASKS = [
  { to: '/report', no: '①', title: '예비군신고', desc: '포털 예비군신고 13개 항목을 미리 정리하고 검사해요.', ready: true },
  { to: '/defer', no: '②', title: '연기신청서', desc: '마감일을 계산하고 사유에 맞는 증빙을 안내해요. 동원훈련 연기신청서도 출력해요.', ready: true },
  { to: '/statement', no: '③', title: '개인사유서', desc: '6하원칙으로 사유서를 쓰고 원본 서식에 채워 출력해요.', ready: true },
  { to: '/verify', no: '④', title: '서식 검증', desc: '작성한 서식이나 직접 쓴 개인사유서의 빠진 칸과 증빙을 확인해요.', ready: true },
]

export default function Home() {
  return (
    <div className="home">
      <section className="hero">
        <h1>무엇을 도와드릴까요?</h1>
        <p>충남대학교 학생예비군 신고와 훈련 연기 서류를 준비해요.</p>
      </section>
      <div className="cards">
        {TASKS.map((t) => (
          <Link key={t.to} to={t.to} className="card">
            <span className="card-no">{t.no}</span>
            <strong>{t.title}</strong>
            <span>{t.desc}</span>
            {!t.ready && <span className="badge">준비 중</span>}
          </Link>
        ))}
      </div>
      <Link to="/guide" className="guide-link">처음이라면: 학생예비군 가이드·문답 →</Link>
    </div>
  )
}
