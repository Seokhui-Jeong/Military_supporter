import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import ChatPanel from '../components/ChatPanel'
import ScheduleFinder from '../components/ScheduleFinder'
import { reserveYear } from '../lib/guide'
import { CHECKLIST, CONTACT, DEFER, ELIGIBILITY, FAQ, TRAINING_DAY } from '../data/guide'
import { load, save } from '../lib/storage'
import { ui } from '../ui'

const CHECK_KEY = 'yebigun.checklist'
const YEAR_KEY = 'yebigun.dischargeYear'

export default function Guide() {
  const [year, setYear] = useState(() => load<string>(YEAR_KEY, ''))
  const [checked, setChecked] = useState(() => load<Record<string, boolean>>(CHECK_KEY, {}))
  useEffect(() => save(CHECK_KEY, checked), [checked])
  useEffect(() => save(YEAR_KEY, year), [year])
  // 홈 화면 「전체 일정」 → /guide#schedule 로 오면 일정 칸으로 이동
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#schedule') setTimeout(() => document.getElementById('schedule')?.scrollIntoView({ block: 'start' }), 0)
  }, [hash])

  const result = year ? reserveYear(year) : null
  const doneCount = CHECKLIST.filter((c) => checked[c.id]).length

  return (
    <div>
      <h1 className={ui.h1}>학생예비군 가이드</h1>
      <div className={ui.split}>
        <div className={ui.guideContent}>
          <ScheduleFinder />

          <section className={ui.panel}>
            <h2 className={ui.h2}>내 연차 계산</h2>
            <div className={ui.yearRow}>
              <label htmlFor="discharge-year">전역(소집해제) 연도</label>
              <input className={ui.yearInput} id="discharge-year" type="number" inputMode="numeric" min="1950" placeholder="예: 2024"
                value={year} onChange={(e) => setYear(e.target.value)} />
            </div>
            {result && <p className={result.status === 'invalid' ? ui.resultInvalid : result.status === 'over' || result.status === 'none' ? ui.resultWarn : ui.result}>{result.message}</p>}
          </section>

          <section className={ui.panel}>
            <h2 className={ui.h2}>학생예비군 대상</h2>
            <ul className={ui.list}>{ELIGIBILITY.target.map((t) => <li key={t}>{t}</li>)}</ul>
            <p className={ui.sub}>대상이 아닌 경우</p>
            <ul className={ui.list}>{ELIGIBILITY.excluded.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>

          <section className={ui.panel}>
            <h2 className={ui.h2}>준비물 체크리스트 <span className={ui.count}>{doneCount}/{CHECKLIST.length}</span></h2>
            <ul className={ui.checklist}>
              {CHECKLIST.map((c) => (
                <li key={c.id}>
                  <label>
                    <input id={`chk-${c.id}`} type="checkbox" checked={Boolean(checked[c.id])}
                      onChange={(e) => setChecked((p) => ({ ...p, [c.id]: e.target.checked }))} />
                    {c.label}
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" className={ui.btnGhost} onClick={() => setChecked({})} disabled={!doneCount}>모두 해제</button>
          </section>

          <section className={ui.panel}>
            <h2 className={ui.h2}>훈련 당일</h2>
            <ul className={ui.list}>{TRAINING_DAY.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>

          <section className={ui.panel}>
            <h2 className={ui.h2}>훈련 연기</h2>
            <dl className={ui.deferList}>
              {DEFER.map((d) => (
                <div key={d.title}><dt>{d.title}</dt><dd>{d.body}</dd></div>
              ))}
            </dl>
          </section>

          <section className={ui.panel}>
            <h2 className={ui.h2}>자주 묻는 질문</h2>
            {FAQ.map((f) => (
              <details key={f.q} className={ui.faq}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
            <p className={ui.help}>더 궁금한 점: {CONTACT}</p>
          </section>
        </div>

        <div className={ui.sticky}>
          <ChatPanel
            mode="GUIDE"
            emptyText="학생예비군 신고·훈련·연기에 대해 물어보세요. 공지와 안내문에서 찾아 답하고 근거를 알려 드려요."
            title="학생예비군 문답"
            placeholder="예: 복학했는데 예비군 뭐부터 해야 돼?"
            examples={['복학했는데 예비군 뭐부터 해야 돼?', '우리 과 훈련 언제야?', '훈련 연기는 언제까지 신청해요?']}
          />
        </div>
      </div>
    </div>
  )
}
