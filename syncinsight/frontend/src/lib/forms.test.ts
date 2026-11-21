// 실행: npm test   (서식 칸 맞추기, 서식 좌표 값, 개인사유서 파일 읽기, 초안 찾기, 기간 조건 문장)
// 아래 값은 모두 시험용으로 지어낸 값이다.
import { test } from 'vitest'
import assert from 'node:assert/strict'
import { fitBox, fitLine, wrapText } from './forms/fitText'
import { BASIC_DEFER_LAYOUT, CONFIRM_LAYOUT, DEFER_LAYOUT, STATEMENT_LAYOUT, dotDate, type LayoutData, type LayoutItem } from './forms/layouts'
import { parseStatementItems } from './statementParse'
import { extractStatementDraft } from './answerUpdates'
import { windowText } from './deferWindow'

// 가짜 글자 너비: 한글 1em, 그 밖 0.55em
const measure = (s: string, size: number) => [...s].reduce((w, ch) => w + (/[가-힣]/.test(ch) ? 1 : 0.55) * size, 0)

test('줄바꿈: 띄어쓰기에서 나누고 긴 낱말은 글자 단위로', () => {
  assert.deepEqual(wrapText('가나다 라마바 사아자', 35, 10, measure), ['가나다', '라마바', '사아자'])
  assert.deepEqual(wrapText('가나다라마바사', 30, 10, measure), ['가나다', '라마바', '사'])
  assert.deepEqual(wrapText('첫 줄\n둘째 줄', 100, 10, measure), ['첫 줄', '둘째 줄'])
})

test('상자에 넘치면 글자를 줄이고, 최소 크기로도 넘치면 overflow', () => {
  const box = { w: 100, h: 30, size: 10, minSize: 6, lineHeight: 1.5 }
  const short = fitBox('가나다라', box, measure)
  assert.equal(short.size, 10)
  assert.equal(short.overflow, false)
  const long = fitBox('가나다라마바사아자차카타파하'.repeat(2), box, measure)
  assert.ok(long.size < 10 && long.size >= 6)
  assert.equal(fitBox('가'.repeat(200), box, measure).overflow, true)
  assert.ok(fitLine('가'.repeat(20), 100, 10, measure) <= 6.25)
})

/** 서식 항목에 값을 넣어 본다 (없는 항목이면 undefined) */
const run = (it: LayoutItem | undefined, d: LayoutData) => it?.value?.(d)

test('서식 값: 날짜·훈련 기간·수신처', () => {
  assert.equal(dotDate('2000-01-05'), '2000. 01. 05.')
  const train = DEFER_LAYOUT.items.find((it) => it.value && it.x === 126.8 && it.y === 504.5)
  assert.equal(run(train, { training_date: '2026-12-03' }), '2026 년   12  월   3  일')
  assert.equal(run(train, { training_date: '2026-12-03', training_end_date: '2026-12-04' }), '2026 년   12  월   3  일  ~ 4 일')
  assert.equal(run(train, { training_date: '2026-11-30', training_end_date: '2026-12-01' }), '2026 년   11  월   30  일  ~ 12 월 1 일')
  const statementDay = STATEMENT_LAYOUT.items.filter((it) => it.y === 548.6).map((it) => run(it, { write_date: '2026-11-03' }))
  assert.deepEqual(statementDay, ['2026', '11', '3'])
  const recipient = DEFER_LAYOUT.items.find((it) => Array.isArray(it.value?.({})))
  assert.match(String((run(recipient, {}) as [string, number][])[0][0]), /대전ㆍ충남지방병무청장/)
  // 동의하지 않으면 뒤쪽 동의서에 이름을 넣지 않는다
  const consent = DEFER_LAYOUT.items.find((it) => it.page === 1 && it.kind === 'text')
  assert.equal(run(consent, { name: '김예비', consent: '' }), '')            // toLayoutData: false → ''
  assert.equal(run(consent, { name: '김예비', consent: '1' }), '김예비')     // true → '1'
})

// 별표 8 서식을 한글에서 PDF로 저장한 것과 비슷한 글자 조각 (x·y는 쪽 비율)
const ITEMS = [
  { str: '개인사유서', x: 0.42, y: 0.08 },
  { str: '인적사항', x: 0.18, y: 0.15 },
  { str: '성명', x: 0.29, y: 0.131 }, { str: '김예비', x: 0.33, y: 0.132 }, { str: '생년월일', x: 0.56, y: 0.131 }, { str: '2000. 1. 5.', x: 0.63, y: 0.132 },
  { str: 'E-mail', x: 0.29, y: 0.16 }, { str: 'kim@example.com', x: 0.34, y: 0.16 }, { str: '휴대폰번호', x: 0.56, y: 0.16 }, { str: '010-0000-0000', x: 0.65, y: 0.161 },
  { str: '본인은 2026년 11월 20일 14시 서울에서 열리는', x: 0.3, y: 0.21 },
  { str: '개인 사유', x: 0.18, y: 0.37 }, { str: '학회에서 논문을 발표합니다.', x: 0.3, y: 0.37 },
  { str: '내용 기술', x: 0.18, y: 0.39 },
  { str: '(6하원칙에', x: 0.18, y: 0.41 }, { str: '의거)', x: 0.2, y: 0.43 },
  { str: '위와 같이 확인합니다.', x: 0.41, y: 0.632 },
  { str: '2026 년 11 월 13 일', x: 0.63, y: 0.652 },
  { str: '성명 :', x: 0.39, y: 0.685 }, { str: '김예비', x: 0.49, y: 0.686 },
]

test('개인사유서 파일: 인적사항·사유·작성일을 읽고 제목 칸 글자는 뺀다', () => {
  const { isStatement, values } = parseStatementItems(ITEMS)
  assert.equal(isStatement, true)
  assert.deepEqual(values, {
    name: '김예비', birth_date: '2000-01-05', email: 'kim@example.com', phone: '010-0000-0000',
    reason_text: '본인은 2026년 11월 20일 14시 서울에서 열리는 학회에서 논문을 발표합니다.',
    write_date: '2026-11-13',
  })
})

test('개인사유서가 아니면 isStatement=false', () => {
  assert.equal(parseStatementItems([{ str: '재학증명서', x: 0.4, y: 0.1 }]).isStatement, false)
})

test('도우미 답변에서 개인사유서 초안 찾기', () => {
  const reply = '초안을 써 봤어요.\n\n「본인은 2026년 11월 20일(목) 14시 서울 코엑스에서 열리는 학술대회에서\n논문을 발표합니다. 이에 예비군 훈련 연기를 요청드립니다.」\n\n[학회명]은 채워 주세요.'
  assert.equal(extractStatementDraft(reply), '본인은 2026년 11월 20일(목) 14시 서울 코엑스에서 열리는 학술대회에서 논문을 발표합니다. 이에 예비군 훈련 연기를 요청드립니다.')
  assert.equal(extractStatementDraft('언제 발표하시나요?'), null)
})

test('기간 조건 문장', () => {
  assert.match(windowText({ anchor: 'event_date', days_after: 7 }), /7일 안/)
  assert.match(windowText({ anchor: 'event_date', days_after: 14, days_before: 14 }), /앞뒤 14일/)
  assert.match(windowText({ anchor: 'event_date', overlap: 'training_date' }), /겹쳐야/)
  assert.match(windowText({ from: 'training_date', anchor: 'event_date', days_after: 7 }), /훈련 시작일부터 7일/)
  assert.equal(windowText(null), '')
})

test('연기사유별 확인서: 사유에 맞는 줄에만 √와 기간을 넣는다', () => {
  const texts = (d: LayoutData) => CONFIRM_LAYOUT.items.filter((it) => it.kind === 'text').map((it) => run(it, d)).filter((x) => typeof x === 'string' && x)
  const death = texts({ reason_code: 'FAMILY_DEATH', defer_until: '2026-12-20' })
  assert.equal(death.filter((t) => t === '√').length, 1)
  assert.ok(death.includes('2026 년   12  월   20  일까지'))
  const disaster = CONFIRM_LAYOUT.items.filter((it) => it.kind === 'text' && run(it, { reason_code: 'DISASTER' }) === '√')
  assert.equal(disaster.length, 1)
  assert.ok(disaster[0].y > 300)                                   // 두 번째 줄 (천재지변 등 재난)
  assert.equal(texts({ reason_code: 'ILLNESS' }).filter((t) => t === '√').length, 0)
})

test('연기원서(별지 제19호): 연기 기간·관계 칸', () => {
  const vals = (d: LayoutData) => BASIC_DEFER_LAYOUT.items.filter((it) => it.kind === 'text').map((it) => run(it, d)).filter(Boolean)
  const v = vals({ name: '김예비', defer_from: '2026-12-03', defer_to: '2026-12-04' })
  assert.ok(v.includes('2026. 12. 3.  ∼  2026. 12. 4.'))
  assert.equal(v.filter((x) => x === '김예비').length, 3)          // 성명, 제출인, (김예비 의 본인)
  assert.ok(v.includes('본인'))
  assert.ok(BASIC_DEFER_LAYOUT.items.some((it) => it.kind === 'cover' && it.y < 60))   // 「[별지 194]」 가림
})
