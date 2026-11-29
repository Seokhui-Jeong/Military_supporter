import { useEffect, useState } from 'react'
import { TabLink } from '../routes/NavProvider'
import { getSchedule } from '../api/client'
import { ddayLabel, deferLink, fmtDate, nextTraining, type SavedSchedule } from '../lib/schedule'
import type { ScheduleResult } from '../types'
import { KEYS, load } from '../lib/storage'
import { ui } from '../ui'

const TASKS = [
  { to: '/defer', no: '①', title: '연기신청서', desc: '마감일을 계산하고 사유에 맞는 증빙을 안내해요. 동원훈련 연기신청서도 출력해요.', ready: true },
  { to: '/statement', no: '②', title: '개인사유서', desc: '6하원칙으로 사유서를 쓰고 원본 서식에 채워 출력해요.', ready: true },
  { to: '/report', no: '③', title: '예비군신고', desc: '학생예비군 전입신고: 포털 예비군신고 13개 항목을 미리 정리하고 검사해요.', ready: true },
  { to: '/verify', no: '④', title: '서식 검증', desc: '작성한 서식이나 직접 쓴 개인사유서의 빠진 칸과 증빙을 확인해요.', ready: true },
]

/** 내 다음 훈련 (FR-CM-02): 가이드에서 고른 학과의 가장 가까운 훈련일과 D-day */
function NextTraining() {
  const [saved] = useState(() => load<SavedSchedule | null>(KEYS.schedule, null))
  const [state, setState] = useState<{ loading?: boolean; result?: ScheduleResult; error?: string }>({ loading: Boolean(saved?.department) })
  useEffect(() => {
    if (!saved?.department) return
    getSchedule(saved.department, { graduate: saved.graduate })
      .then((r) => setState({ result: r }))
      .catch((e: unknown) => setState({ error: e instanceof Error ? e.message : String(e) }))
  }, [saved])

  if (!saved?.department) {
    return (
      <section className={ui.nextTraining}>
        <strong className={ui.nextTitle}>내 학과 다음 훈련일</strong>
        <span>가이드에서 학과를 고르면 여기에 다음 훈련일과 D-day가 나와요.</span>
        <TabLink to="/guide#schedule">학과 고르기 →</TabLink>
      </section>
    )
  }
  const { result, error, loading } = state
  const next = nextTraining(result)
  const s = next && 'session' in next ? next.session : undefined
  return (
    <section className={ui.nextTraining}>
      <strong className={ui.nextTitle}>{saved.department} 다음 훈련 {s && <span className={s.days_left === 0 ? ui.ddayLate : ui.dday}>{ddayLabel(s.days_left)}</span>}</strong>
      {loading && <span>일정을 불러오는 중…</span>}
      {error && <span>일정을 불러오지 못했어요. {error}</span>}
      {result && !next && <span>학과 일정을 찾지 못했어요. 가이드에서 학과를 다시 골라 주세요.</span>}
      {s && (
        <span>
          {next?.kind === 'common' && <>학과 일정은 지났어요. 참석하지 못했다면 </>}
          {fmtDate(s)} {s.round} · {[s.time, s.place].filter(Boolean).join(' · ')}
        </span>
      )}
      {next?.kind === 'none' && <span>{result?.year}년 학과 훈련은 모두 지났어요{next.last ? ` (마지막 ${fmtDate(next.last)})` : ''}. 다음 해 일정은 공지 후 반영돼요.</span>}
      {next?.kind === 'nodata' && <span>{next.requestedYear}년 공지에 아직 일정이 없어요. 공지가 올라오면 반영돼요.</span>}
      <span className={ui.nextLinks}>
        {s && <TabLink to={deferLink(s)}>이 훈련 연기 준비 →</TabLink>}
        <TabLink to="/guide#schedule">전체 일정 →</TabLink>
      </span>
    </section>
  )
}

export default function Home() {
  return (
    <div>
      <section>
        <h1 className={ui.h1}>무엇을 도와드릴까요?</h1>
        <p className={ui.heroText}>예비군 훈련 연기 서류를 준비하고, 충남대학교 학생예비군 신고를 도와요.</p>
      </section>
      <NextTraining />
      <div className={ui.cards}>
        {TASKS.map((t) => (
          <TabLink key={t.to} to={t.to} className={ui.card}>
            <span className={ui.cardNo}>{t.no}</span>
            <strong className={ui.cardTitle}>{t.title}</strong>
            <span className={ui.cardText}>{t.desc}</span>
            {!t.ready && <span className={ui.badge}>준비 중</span>}
          </TabLink>
        ))}
      </div>
      <TabLink to="/guide" className={ui.link}>처음이라면: 학생예비군 가이드·문답 →</TabLink>
    </div>
  )
}
