import { useEffect, useRef, useState } from 'react'
import { TabLink } from '../routes/NavProvider'
import { getDepartments, getSchedule } from '../api/client'
import { ddayLabel, deferLink, departmentOptions, fmtDate, nextTraining, noticesOf, studentNotes, upcoming, type SavedSchedule } from '../lib/schedule'
import type { ScheduleResult, Session } from '../types'
import { KEYS, load, remove, save } from '../lib/storage'
import { cx, ui } from '../ui'

type GradKey = '' | 'false' | 'true'
const GRAD: Record<GradKey, boolean | null> = { '': null, false: false, true: true }
const gradKeyOf = (g: boolean | null | undefined): GradKey => (g === true ? 'true' : g === false ? 'false' : '')

/** 일정 한 줄. 지난 일정은 흐리게, 남은 일정에는 「연기 준비」 */
function SessionItem({ s, showFor }: { s: Session; showFor?: boolean }) {
  const past = s.days_left < 0
  return (
    <li className={past ? ui.schedItemPast : ui.schedItem}>
      <span className={ui.schedDate}>{fmtDate(s)}</span>
      <span>{s.round}</span>
      {showFor && s.for && <span className={ui.schedFor}>{s.for}</span>}
      <span className={cx('ml-auto', past ? ui.ddayPast : ui.dday)}>{ddayLabel(s.days_left)}</span>
      <span className={ui.schedMeta}>
        {[s.time, s.place].filter(Boolean).join(' · ')}
        {s.target_note && <><br />{s.target_note}</>}
      </span>
      {!past && <TabLink className={ui.btnGhost} to={deferLink(s)}>이 훈련 연기 준비</TabLink>}
    </li>
  )
}

/** 가이드 「내 학과 훈련 일정」 (FR-SC-01~03): 학과를 고르면 그 학과 일정·공통 회차·3214 동원훈련을 보여 준다.
 *  고른 학과는 이 브라우저에만 저장해 홈 화면 「내 다음 훈련」에도 쓴다 (개인정보 아님). */
export default function ScheduleFinder() {
  const saved = useRef(load<SavedSchedule | null>(KEYS.schedule, null))
  const [query, setQuery] = useState(saved.current?.department || '')
  const [grad, setGrad] = useState<GradKey>(gradKeyOf(saved.current?.graduate))
  const [options, setOptions] = useState<{ name: string; hint: string }[]>([])
  const [result, setResult] = useState<ScheduleResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const search = async (department: string, gradKey: GradKey = grad) => {
    const name = department.trim()
    if (!name) return
    setLoading(true)
    setError('')
    try {
      const graduate = GRAD[gradKey]
      const r = await getSchedule(name, { graduate })
      setResult(r)
      if (r.department) {
        setQuery(r.department.name)
        save(KEYS.schedule, { department: r.department.name, graduate } satisfies SavedSchedule)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    getDepartments().then((r) => setOptions(departmentOptions(r.items))).catch(() => { /* 목록 없이도 직접 입력해 찾을 수 있음 */ })
    if (saved.current?.department) search(saved.current.department, gradKeyOf(saved.current.graduate))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (name: string, forLabel?: string) => {
    const g: GradKey = forLabel === '대학원' ? 'true' : forLabel === '학부' ? 'false' : grad
    setQuery(name)
    setGrad(g)
    search(name, g)
  }
  const clear = () => { remove(KEYS.schedule); setResult(null); setQuery(''); setGrad('') }

  const dept = result?.department
  const next = nextTraining(result)
  const showFor = (dept?.for?.length || 0) > 1
  const sessions = result?.sessions ?? []
  const commonSessions = result?.common_sessions ?? []
  const mobilization = result?.mobilization_3214 ?? []
  const commonLeft = upcoming(commonSessions).length > 0

  return (
    <section className={ui.panel} id="schedule">
      <h2 className={ui.h2}>내 학과 훈련 일정</h2>
      <form className={ui.schedForm} onSubmit={(e) => { e.preventDefault(); search(query) }}>
        <div className={cx(ui.field, 'flex-[1_1_200px]')}>
          <label htmlFor="sched-dept">학과</label>
          <input id="sched-dept" list="sched-dept-list" value={query} placeholder="예: 컴퓨터융합학부, 국문과"
            autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
          <datalist id="sched-dept-list">
            {options.map((o) => <option key={o.name} value={o.name}>{o.hint}</option>)}
          </datalist>
        </div>
        <div className={cx(ui.field, 'flex-[0_1_140px]')}>
          <label htmlFor="sched-grad">과정</label>
          <select id="sched-grad" value={grad} onChange={(e) => setGrad(e.target.value as GradKey)}>
            <option value="">모름·둘 다</option>
            <option value="false">학부</option>
            <option value="true">대학원</option>
          </select>
        </div>
        <button type="submit" className={ui.btn} disabled={loading || !query.trim()}>{loading ? '찾는 중…' : '일정 보기'}</button>
      </form>
      <p className={ui.help}>학과 이름은 줄임말(「국문과」)도 돼요. 고른 학과는 이 브라우저에만 저장돼 홈 화면에 다음 훈련일이 나와요.</p>
      {error && <p className={ui.msgError}>{error}</p>}

      {result?.ambiguous && (
        <div className={ui.infoCardWarn}>
          <p>어느 학과인가요?</p>
          <div className={ui.schedChips}>
            {(result.candidates ?? []).map((c) => (
              <button key={`${c.name}-${c.for}`} type="button" className={ui.chip} onClick={() => choose(c.name, c.for)}>
                {c.name} <small>({c.college} · {c.for})</small>
              </button>
            ))}
          </div>
        </div>
      )}
      {result?.found === false && (
        <div className={ui.infoCardBad}>
          <p>「{result.query}」 학과를 찾지 못했어요. 이 중에 있나요?</p>
          <div className={ui.schedChips}>
            {(result.similar ?? []).map((n) => <button key={n} type="button" className={ui.chip} onClick={() => choose(n)}>{n}</button>)}
          </div>
        </div>
      )}

      {dept && (
        <div>
          <p className={ui.schedHead}>
            <strong>{dept.name}</strong> <span className={ui.schedHeadMeta}>{dept.college} · {dept.for.join('·')} · {result.year}년</span>
            <button type="button" className={cx(ui.btnGhost, 'ml-auto')} onClick={clear}>학과 지우기</button>
          </p>
          {next?.kind === 'nodata' && (
            <p className={ui.infoCardWarn}>{next.requestedYear}년 공지에는 아직 이 학과 일정이 없어요. 아래는 {next.year}년 일정(참고용)이에요. 공지가 올라오면 반영돼요.</p>
          )}
          {next?.kind === 'none' && (
            <p className={ui.infoCard}>{result.year}년 학과 훈련은 모두 지났어요. 다음 해 일정은 공지가 올라오면 반영돼요.</p>
          )}
          {next?.kind === 'common' && (
            <p className={ui.infoCard}>학과 일정은 지났어요. 참석하지 못했다면 아래 「학과 구분 없는 회차」를 확인하세요.</p>
          )}

          <h3 className={ui.schedSub}>학과 일정</h3>
          {sessions.length
            ? <ul className={ui.schedList}>{sessions.map((s) => <SessionItem key={`${s.date}-${s.for}-${s.round}`} s={s} showFor={showFor} />)}</ul>
            : <p className={ui.help}>이 학과에 배정된 일정이 없어요.</p>}

          {commonSessions.length > 0 && (commonLeft ? (
            <>
              <h3 className={ui.schedSub}>학과 구분 없는 회차 (학과 일정에 못 갔다면)</h3>
              <ul className={ui.schedList}>{commonSessions.map((s) => <SessionItem key={`${s.date}-${s.round}`} s={s} />)}</ul>
            </>
          ) : (
            <details className={ui.faq}>
              <summary>학과 구분 없는 회차 {commonSessions.length}개 (모두 지남)</summary>
              <ul className={ui.schedList}>{commonSessions.map((s) => <SessionItem key={`${s.date}-${s.round}`} s={s} />)}</ul>
            </details>
          ))}
          {mobilization.length > 0 && (
            <details className={ui.faq}>
              <summary>3214 동원훈련 (병무청이 지정한 사람만)</summary>
              <ul className={ui.schedList}>{mobilization.map((s) => <SessionItem key={`${s.date}-${s.round}`} s={s} />)}</ul>
            </details>
          )}

          <ul className={ui.schedNotes}>{studentNotes(result.notes).map((n) => <li key={n}>{n}</li>)}</ul>
          <p className={ui.help}>
            근거: {noticesOf(result).map((n) => `${n.title}${n.date ? ` (${n.date} 게시)` : ''}`).join(', ') || '충남대학교 예비군연대 공지'}
          </p>
        </div>
      )}
    </section>
  )
}
