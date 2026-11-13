// 서식 원본(data/forms) 위에 값을 올릴 위치. 단위는 PDF 좌표(pt, 왼쪽 위가 0), 원본 크기 595×841.
// 위치는 원본 PDF의 글자 위치와 공식 작성예시에서 잰 값이다. 양식이 바뀌면 여기만 고친다.
//
// 항목 종류
//   text  : 한 줄 글자. align:'right'면 x가 오른쪽 끝. maxW를 넘으면 글자를 줄인다
//   box   : 여러 줄 글자 (x,y,w,h 안에 맞춰 줄바꿈·글자 크기 조절)
//   cover : 원본 글자를 흰색으로 가림 (수신처 「○○○」 등을 바꿔 쓸 때)
//   sign  : 서명 그림
// value(d)는 화면 값 d로 넣을 글자를 만든다. 빈 값이면 그리지 않는다.

export const PAGE = { width: 595, height: 841 }

/** '2000-01-05' → '2000. 01. 05.' */
export const dotDate = (iso) => (iso ? iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1. $2. $3.') : '')
const ymd = (iso) => (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)?.slice(1).map((v, i) => (i ? String(Number(v)) : v)) || []

/** 개인사유서 (예비군 교육훈련 훈령 별표 8) */
export const STATEMENT_LAYOUT = {
  file: 'statement.pdf',
  pages: [0],
  items: [
    { kind: 'text', page: 0, x: 195, y: 110.6, size: 10, maxW: 132, value: (d) => d.name },
    { kind: 'text', page: 0, x: 376, y: 110.6, size: 10, maxW: 124, value: (d) => dotDate(d.birth_date) },
    { kind: 'text', page: 0, x: 205, y: 134.6, size: 10, maxW: 122, value: (d) => d.email },
    { kind: 'text', page: 0, x: 386, y: 134.6, size: 10, maxW: 114, value: (d) => d.phone },
    { kind: 'box', page: 0, x: 176, y: 170, w: 320, h: 344, size: 11, minSize: 8, lineHeight: 1.75, value: (d) => d.reason_text },
    { kind: 'text', page: 0, x: 386, y: 548.6, size: 9, align: 'right', value: (d) => ymd(d.write_date)[0] },
    { kind: 'text', page: 0, x: 435, y: 548.6, size: 9, align: 'right', value: (d) => ymd(d.write_date)[1] },
    { kind: 'text', page: 0, x: 484, y: 548.6, size: 9, align: 'right', value: (d) => ymd(d.write_date)[2] },
    { kind: 'text', page: 0, x: 292, y: 575.8, size: 12.8, maxW: 76, value: (d) => d.name },
    { kind: 'cover', page: 0, x: 371, y: 575, w: 54, h: 14, when: (d) => d.signature },     // 빨간 「직인(서명)」 글자
    { kind: 'sign', page: 0, x: 366, y: 562, w: 64, h: 38, value: (d) => d.signature },
    { kind: 'cover', page: 0, x: 94, y: 602.5, w: 146, h: 17 },                              // 「○○○예비군지휘관 귀하」
    { kind: 'text', page: 0, x: 95.9, y: 605.1, size: 12.9, value: () => [['충남대학교 예비군연대 지휘관 ', 12.9], ['귀하', 10]] },
  ],
}

const trainingDays = (d) => {
  const [y, m, day] = ymd(d.training_date)
  if (!y) return ''
  const end = ymd(d.training_end_date)
  const tail = end[0] && d.training_end_date !== d.training_date
    ? (end[1] === m && end[0] === y ? `  ~ ${end[2]} 일` : `  ~ ${end[1]} 월 ${end[2]} 일`)
    : ''
  return `${y} 년   ${m}  월   ${day}  일${tail}`
}

/** 병역이행일 등 연기신청서 (병역법 시행규칙 별지 제103호의2, 예비군 병력동원훈련) */
export const DEFER_LAYOUT = {
  file: 'defer.pdf',
  pages: [0, 1],
  items: [
    // 구분: 입영ㆍ소집일 연기 / 병역사항: 예비군(병력동원훈련소집 대상자) / 입영ㆍ소집일 연기란
    { kind: 'text', page: 0, x: 125, y: 169, size: 9, value: () => '√' },
    { kind: 'text', page: 0, x: 126.8, y: 363.2, size: 9.6, value: () => '√' },
    { kind: 'text', page: 0, x: 84, y: 498.8, size: 10.7, value: () => '√' },
    // 병역의무자
    { kind: 'text', page: 0, x: 145.2, y: 189, size: 9.6, maxW: 240, value: (d) => d.name },
    { kind: 'text', page: 0, x: 435.8, y: 189, size: 9.6, maxW: 96, value: (d) => dotDate(d.birth_date) },
    { kind: 'text', page: 0, x: 161.5, y: 212.5, size: 9.6, maxW: 224, value: (d) => d.tel },
    { kind: 'text', page: 0, x: 452, y: 212.5, size: 9.6, maxW: 82, value: (d) => d.phone },
    { kind: 'text', page: 0, x: 177.7, y: 236.1, size: 9.6, maxW: 355, value: (d) => d.email },
    { kind: 'text', page: 0, x: 145.2, y: 259.7, size: 9.6, maxW: 388, value: (d) => d.address },
    { kind: 'text', page: 0, x: 181.8, y: 283.2, size: 9.6, maxW: 205, value: (d) => d.notice_receiver || d.name },
    { kind: 'text', page: 0, x: 456.1, y: 283.2, size: 9.6, maxW: 76, value: (d) => (d.name || d.notice_receiver ? d.receiver_relation || '본인' : '') },
    // 입영ㆍ소집일 연기
    { kind: 'cover', page: 0, x: 121.5, y: 503, w: 116, h: 11, when: (d) => d.training_date },
    { kind: 'text', page: 0, x: 126.8, y: 504.5, size: 9.6, maxW: 200, value: trainingDays },
    { kind: 'text', page: 0, x: 331.6, y: 504.5, size: 9.6, maxW: 200, value: (d) => d.unit },
    { kind: 'box', page: 0, x: 121, y: 539, w: 205, h: 29, size: 9.6, minSize: 6.5, lineHeight: 1.6, value: (d) => d.reason_text },
    // 신청일·신청인·수신
    { kind: 'cover', page: 0, x: 419.5, y: 596.3, w: 116, h: 11, when: (d) => d.apply_date },
    {
      kind: 'text', page: 0, x: 534, y: 597.5, size: 8.8, align: 'right',
      value: (d) => { const [y, m, day] = ymd(d.apply_date); return y ? `${y} 년      ${m} 월      ${day} 일` : '' },
    },
    { kind: 'text', page: 0, x: 395.3, y: 620.5, size: 9.6, maxW: 52, value: (d) => d.name },
    { kind: 'sign', page: 0, x: 446, y: 607, w: 46, h: 30, value: (d) => d.signature },
    { kind: 'text', page: 0, x: 386.2, y: 638.5, size: 9.6, value: (d) => (d.name ? '본인' : '') },
    { kind: 'cover', page: 0, x: 62, y: 651, w: 145, h: 16 },
    { kind: 'text', page: 0, x: 63.1, y: 652.5, size: 13, value: () => [['대전ㆍ충남지방병무청장 ', 13], ['귀하', 10]] },
    // 뒤쪽: 행정정보 공동이용 동의서 (동의할 때만)
    { kind: 'text', page: 1, x: 350, y: 593, size: 9.6, maxW: 90, value: (d) => (d.consent ? d.name : '') },
    { kind: 'sign', page: 1, x: 444, y: 584, w: 44, h: 28, value: (d) => (d.consent ? d.signature : '') },
  ],
}
