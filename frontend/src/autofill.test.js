// 실행: npm test   (병적증명서 읽기, 답변 정리표 읽기, 선택지 맞추기)
// 아래 값은 모두 시험용으로 지어낸 값이다.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matchMos, matchOption, similarity } from './matchOption.js'
import { certificateSummary, groupTextItems, parseCertificateLines, parseDate, parseMos } from './certificate.js'
import { parseAnswerUpdates } from './answerUpdates.js'
import { looksLikeSensitiveNumber } from './validation.js'

const BRANCH = [
  { code: 'AML110.10', label: '육군' }, { code: 'AML110.11', label: '육군(전경)' },
  { code: 'AML110.20', label: '해군' }, { code: 'AML110.23', label: '해군(해병대)' }, { code: 'AML110.30', label: '공군' },
]
const DISCHARGE = [{ code: 'AML240.10', label: '만기전역' }, { code: 'AML240.20', label: '의가사' }, { code: 'AML240.30', label: '소집해제' }]
const RANK = [{ code: 'AML120.1114', label: '병장' }, { code: 'AML120.1121', label: '일반하사' }, { code: 'AML120.1122', label: '단기하사' }]
const MOS_AF = [
  { code: 'AML150.31413', label: '항공기기체정비', linked_corps: '항공무기정비' },
  { code: 'AML150.31181-0', label: '대공포운용', linked_corps: '항공정비' },
  { code: 'AML150.31181-1', label: '단거리대공무기운용', linked_corps: '항공정비' },
]
const MOS_ARMY = [
  { code: 'AML150.111714', label: '(1714) 교환기 정비' },
  { code: 'AML150.112611', label: '(2611) 헬기 기체 수리' },
]

test('선택지 맞추기: 코드·이름·괄호·앞부분·별칭', () => {
  assert.equal(matchOption(BRANCH, 'AML110.30').label, '공군')
  assert.equal(matchOption(BRANCH, '육군').code, 'AML110.10')        // 육군(전경)이 아니라 육군
  assert.equal(matchOption(BRANCH, '해병대').code, 'AML110.23')
  assert.equal(matchOption(BRANCH, '공군 (확인 필요)').label, '공군')
  assert.equal(matchOption(DISCHARGE, '만기').label, '만기전역')
  assert.equal(matchOption(DISCHARGE, '의병전역').label, '의가사')
  assert.equal(matchOption(RANK, '하사').label, '일반하사')
  assert.equal(matchOption(RANK, '상병'), null)
  assert.equal(matchOption(MOS_ARMY, '교환기 정비').code, 'AML150.111714')
})

test('주특기: 특기번호 → 이름 → 비슷한 이름', () => {
  assert.equal(matchMos(MOS_AF, { code: '31413', name: '항공기기체정비' }).label, '항공기기체정비')
  assert.equal(matchMos(MOS_AF, { code: '31181', name: '단거리대공무기운용' }).code, 'AML150.31181-1')
  assert.equal(matchMos(MOS_AF, { code: '31181', name: '' }), null)            // 번호가 둘이면 이름 필요
  assert.equal(matchMos(MOS_AF, { code: '', name: '항공기기체정버' }).label, '항공기기체정비') // 글자 인식 오타
  assert.equal(matchMos(MOS_ARMY, { code: '1714', name: '' }).code, 'AML150.111714')
  assert.equal(matchMos(MOS_ARMY, { code: '111714', name: '' }).code, 'AML150.111714')
  assert.equal(matchMos(MOS_AF, { code: '99999', name: '전혀다른특기' }), null)
  assert.ok(similarity('항공기기체정비', '항공기기체정버') > 0.8)
})

test('날짜·병과(특기) 글자 읽기', () => {
  assert.equal(parseDate('2021. 03. 2.'), '2021-03-02')
  assert.equal(parseDate('2022.12.31'), '2022-12-31')
  assert.equal(parseDate('2022. 2. 30.'), '')
  assert.equal(parseDate('없음'), '')
  assert.deepEqual(parseMos('31413(항공기기체정비)'), { code: '31413', name: '항공기기체정비' })
  assert.deepEqual(parseMos('보병 (111101)'), { code: '111101', name: '보병' })
})

// 글자 인식 결과와 비슷한 모양의 가짜 증명서
const FAKE_CERT = [
  '문서 확인번호 : 1234-5678-9012-3456',
  '병적증명서',
  '성 명 홍길동   주민등록번호 000101-3000000',
  '주 소 대전광역시 어딘가',
  'ㅇ 군별 공군',
  'ㅇ 계급 병장',
  'ㅇ 군번 2112345678',
  'ㅇ 역종 예비역',
  'ㅇ 병과(특기) 31413(항공기기체정비)',
  'ㅇ 입영(임관)/소집일자 2021. 03. 2.',
  'ㅇ 전역(소집해제)일자 2022. 12. 1.',
  'ㅇ 전역(소집해제)사유(구분) _ 만기',
  '병역사항',
]

test('병적증명서: 병역사항만 읽고 인적사항은 버린다', () => {
  const { isCertificate, values } = parseCertificateLines(FAKE_CERT)
  assert.equal(isCertificate, true)
  assert.deepEqual(values, {
    branch: '공군', rank: '병장', mil_number: '2112345678', reserve_type: '예비역',
    mos: { code: '31413', name: '항공기기체정비' },
    enlist_date: '2021-03-02', discharge_date: '2022-12-01', discharge_type: '만기',
  })
  const text = JSON.stringify(values)
  assert.ok(!text.includes('홍길동') && !text.includes('000101') && !text.includes('대전'))
})

test('병적증명서가 아니면 isCertificate=false', () => {
  assert.equal(parseCertificateLines(['재학증명서', '성명 홍길동']).isCertificate, false)
  assert.deepEqual(parseCertificateLines([]).values, {})
})

test('도우미에게 보낼 요약에는 군번·날짜가 없다', () => {
  const { values } = parseCertificateLines(FAKE_CERT)
  const s = certificateSummary(values)
  assert.match(s, /군별 공군/)
  assert.match(s, /31413 항공기기체정비/)
  assert.ok(!s.includes('2112345678') && !s.includes('2021'))
  assert.equal(looksLikeSensitiveNumber(s), false)                 // 채팅 차단에 걸리지 않는다
})

test('PDF 글자 조각을 줄로 묶기', () => {
  const items = [
    { str: '공군', transform: [1, 0, 0, 1, 120, 500] },
    { str: '군별', transform: [1, 0, 0, 1, 50, 501] },
    { str: '계급 병장', transform: [1, 0, 0, 1, 50, 480] },
  ]
  assert.deepEqual(groupTextItems(items), ['군별 공군', '계급 병장'])
})

const FIELDS = [
  ['branch', '군별'], ['mil_number', '군번'], ['rank', '계급'], ['reserve_type', '역종'], ['mos', '주특기'],
  ['corps', '병과'], ['discharge_type', '전역구분'], ['enlist_date', '입대일자'], ['discharge_unit', '전역부대'],
].map(([field_key, label]) => ({ field_key, label }))

test('답변 정리표 읽기: 목록·굵은 글씨·표·한 줄 여러 개', () => {
  const reply = [
    '정리하면 다음과 같아요.',
    '- **군별**: 공군',
    '- 계급 : 병장',
    '- 주특기: 항공기기체정비',
    '| 병과 | 항공무기정비 |',
    '역종: 예비역, 전역 구분: 만기전역',
    '- 군번: 입력 칸에 직접 넣어 주세요',
    '- 전역부대: ?',
  ].join('\n')
  assert.deepEqual(parseAnswerUpdates(reply, FIELDS), {
    branch: '공군', rank: '병장', mos: '항공기기체정비', corps: '항공무기정비',
    reserve_type: '예비역', discharge_type: '만기전역',
  })
})

test('답변에 정리표가 없으면 null', () => {
  assert.equal(parseAnswerUpdates('주특기 후보는 항공기기체정비와 대공포운용이에요. 어느 쪽인가요?', FIELDS), null)
  assert.equal(parseAnswerUpdates('', FIELDS), null)
  // 「주특기」 안의 「특기」나 문장 속 콜론에 속지 않는다
  assert.deepEqual(parseAnswerUpdates('참고: 주특기: 대공포운용', FIELDS), { mos: '대공포운용' })
})
