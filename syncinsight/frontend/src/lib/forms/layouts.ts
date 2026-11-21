// 서식 원본(src/assets/forms) 위에 값을 올릴 위치. 단위는 PDF 좌표(pt, 왼쪽 위가 0), 원본 크기 595×841.
// 위치는 원본 PDF의 글자 위치와 공식 작성예시에서 잰 값이다. 양식이 바뀌면 여기만 고친다.
//
// 항목 종류
//   text  : 한 줄 글자. align:'right'면 x가 오른쪽 끝. maxW를 넘으면 글자를 줄인다
//   box   : 여러 줄 글자 (x,y,w,h 안에 맞춰 줄바꿈·글자 크기 조절)
//   cover : 원본 글자를 흰색으로 가림 (수신처 「○○○」 등을 바꿔 쓸 때)
//   sign  : 서명 그림
// value(d)는 화면 값 d로 넣을 글자를 만든다. 빈 값이면 그리지 않는다.

// 서식 원본 PDF: `?url`로 불러오면 빌드할 때 dist/assets/ 에 함께 들어가고 그 주소가 온다 (별도 설정 없음)
import statementPdf from '../../assets/forms/statement.pdf?url'
import deferPdf from '../../assets/forms/defer.pdf?url'
import confirmPdf from '../../assets/forms/confirm.pdf?url'
import basicDeferPdf from '../../assets/forms/basic-defer.pdf?url'

export const PAGE = { width: 595, height: 841 }

/** 서식에 넣을 값 {이름: 글자}. 화면 상태는 toLayoutData로 바꿔서 넘긴다 */
export type LayoutData = Readonly<Record<string, string | undefined>>
/** 글자 조각 [글자, 크기] — 한 줄 안에서 크기가 다른 글자 (「… 귀하」) */
export type Run = [string, number]
export type LayoutValue = string | Run[] | null | undefined
export interface LayoutItem {
  kind: 'text' | 'box' | 'cover' | 'sign'
  page: number
  x: number
  y: number
  w?: number
  h?: number
  size?: number
  minSize?: number
  maxW?: number
  lineHeight?: number
  align?: 'right'
  value?: (d: LayoutData) => LayoutValue
  when?: (d: LayoutData) => unknown
}
export interface FormLayout {
  /** 서식 원본 PDF 주소 */
  url: string
  pages: number[]
  items: LayoutItem[]
}

/** 화면 상태 → 서식 값: 글자는 그대로, 참/거짓은 '1'/'' (예: 행정정보 동의), 그 밖의 값(객체 등)은 뺀다 */
export function toLayoutData(o: Record<string, unknown>): LayoutData {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'string') out[k] = v
    else if (typeof v === 'number') out[k] = String(v)
    else if (typeof v === 'boolean') out[k] = v ? '1' : ''
  }
  return out
}

/** '2000-01-05' → '2000. 01. 05.' */
export const dotDate = (iso: string | undefined): string => (iso ? iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/, '$1. $2. $3.') : '')
const ymd = (iso: string | undefined): string[] => (iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/)?.slice(1).map((v, i) => (i ? String(Number(v)) : v)) || []

/** 개인사유서 (예비군 교육훈련 훈령 별표 8) */
export const STATEMENT_LAYOUT: FormLayout = {
  url: statementPdf,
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

const trainingDays = (d: LayoutData): string => {
  const [y, m, day] = ymd(d.training_date)
  if (!y) return ''
  const end = ymd(d.training_end_date)
  const tail = end[0] && d.training_end_date !== d.training_date
    ? (end[1] === m && end[0] === y ? `  ~ ${end[2]} 일` : `  ~ ${end[1]} 월 ${end[2]} 일`)
    : ''
  return `${y} 년   ${m}  월   ${day}  일${tail}`
}

/** 병역이행일 등 연기신청서 (병역법 시행규칙 별지 제103호의2, 예비군 병력동원훈련) */
export const DEFER_LAYOUT: FormLayout = {
  url: deferPdf,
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

/** 연기사유별 확인서의 줄: 위독·사망=0, 재난=1 (저소득층·농어업은 우리 사유 목록에 없음) */
export const CONFIRM_ROWS: Readonly<Record<string, number>> = { FAMILY_CRITICAL: 0, FAMILY_DEATH: 0, DISASTER: 1 }
const CONFIRM_Y = [266.2, 329.6]          // 줄마다 [  ] 위치
const CONFIRM_UNTIL_Y = [274.4, 337.8]    // 줄마다 「년 월 일까지」 위치
const untilText = (d: LayoutData): string => { const [y, m, day] = ymd(d.defer_until); return y ? `${y} 년   ${m}  월   ${day}  일까지` : '' }
const confirmRow = (d: LayoutData): number | undefined => (d.reason_code ? CONFIRM_ROWS[d.reason_code] : undefined)

/** 직계 존비속 위독, 재난 등 연기사유별 확인서 (병력동원훈련소집 및 전시근로소집 점검 규정 별지 제12호, 동원훈련용) */
export const CONFIRM_LAYOUT: FormLayout = {
  url: confirmPdf,
  pages: [0],
  items: [
    { kind: 'text', page: 0, x: 165, y: 152.4, size: 10, maxW: 160, value: (d) => d.name },
    { kind: 'text', page: 0, x: 382, y: 152.4, size: 10, maxW: 136, value: (d) => dotDate(d.birth_date) },
    { kind: 'text', page: 0, x: 184, y: 177.8, size: 10, maxW: 143, value: (d) => d.email },
    { kind: 'text', page: 0, x: 405, y: 177.8, size: 10, maxW: 114, value: (d) => d.phone },
    ...[0, 1].flatMap((row): LayoutItem[] => [
      { kind: 'text', page: 0, x: 143.6, y: CONFIRM_Y[row] - 0.4, size: 10, value: (d) => (confirmRow(d) === row ? '√' : '') },
      { kind: 'cover', page: 0, x: 309, y: CONFIRM_UNTIL_Y[row] - 0.6, w: 114, h: 11.5, when: (d) => confirmRow(d) === row && d.defer_until },
      { kind: 'text', page: 0, x: 309.7, y: CONFIRM_UNTIL_Y[row], size: 9.4, maxW: 116, value: (d) => (confirmRow(d) === row ? untilText(d) : '') },
    ]),
    { kind: 'cover', page: 0, x: 402, y: 629.5, w: 120, h: 10.5, when: (d) => d.apply_date },
    {
      kind: 'text', page: 0, x: 521, y: 630.7, size: 8.8, align: 'right',
      value: (d) => { const [y, m, day] = ymd(d.apply_date); return y ? `${y} 년      ${m} 월      ${day} 일` : '' },
    },
    { kind: 'text', page: 0, x: 352, y: 671.8, size: 9.7, maxW: 60, value: (d) => d.name },
    { kind: 'sign', page: 0, x: 414, y: 660, w: 48, h: 30, value: (d) => d.signature },
    { kind: 'cover', page: 0, x: 76, y: 695.5, w: 194, h: 16 },
    { kind: 'text', page: 0, x: 77.5, y: 697.3, size: 12.9, value: () => [['대전ㆍ충남지방병무청장 ', 12.9], ['귀하', 10]] },
  ],
}

const dotted = (iso: string | undefined): string => { const [y, m, d] = ymd(iso); return y ? `${y}. ${m}. ${d}.` : '' }

/** 예비군 동원 및 교육훈련 연기원서 (향토예비군 설치법 시행규칙 별지 제19호서식, 학교 기본훈련 등 예비군중대 제출용)
 *  원본 파일은 개정령 별지에서 받은 것이라 맨 위 「[별지 194]」 표시를 가린다. 「중대장 확인」·접수번호 칸은 비워 둔다. */
export const BASIC_DEFER_LAYOUT: FormLayout = {
  url: basicDeferPdf,
  pages: [0],
  items: [
    { kind: 'cover', page: 0, x: 57, y: 55.5, w: 54, h: 16 },
    // 칸 제목 아래 줄에 값을 쓴다 (왼쪽 칸 x 125 / 오른쪽 칸 x 352)
    { kind: 'text', page: 0, x: 125, y: 184.2, size: 10, maxW: 210, value: (d) => d.name },
    { kind: 'text', page: 0, x: 352, y: 184.2, size: 10, maxW: 180, value: (d) => dotDate(d.birth_date) },
    { kind: 'text', page: 0, x: 125, y: 215.4, size: 10, maxW: 210, value: (d) => d.phone },
    { kind: 'text', page: 0, x: 352, y: 215.4, size: 10, maxW: 180, value: (d) => d.householder },
    { kind: 'text', page: 0, x: 125, y: 246.6, size: 10, maxW: 405, value: (d) => d.address },
    { kind: 'text', page: 0, x: 125, y: 277.8, size: 10, maxW: 210, value: (d) => d.mil_branch },
    { kind: 'text', page: 0, x: 352, y: 277.8, size: 10, maxW: 180, value: (d) => d.mil_reserve },
    { kind: 'text', page: 0, x: 125, y: 309, size: 10, maxW: 210, value: (d) => d.mil_rank },
    { kind: 'text', page: 0, x: 352, y: 309, size: 10, maxW: 180, value: (d) => d.mil_number },
    { kind: 'text', page: 0, x: 72, y: 340.2, size: 10, maxW: 264, value: (d) => d.basic_unit },
    { kind: 'text', page: 0, x: 352, y: 340.2, size: 10, maxW: 180, value: (d) => d.basic_course },
    { kind: 'text', page: 0, x: 72, y: 371.4, size: 10, maxW: 264, value: (d) => d.basic_place },
    { kind: 'cover', page: 0, x: 378, y: 373.4, w: 121, h: 11.8, when: (d) => d.defer_from },
    { kind: 'text', page: 0, x: 352, y: 374.2, size: 9.6, maxW: 180, value: (d) => (d.defer_from ? `${dotted(d.defer_from)}  ∼  ${dotted(d.defer_to || d.defer_from)}` : '') },
    { kind: 'box', page: 0, x: 72, y: 406, w: 456, h: 31, size: 10, minSize: 7, lineHeight: 1.5, value: (d) => d.reason_text },
    // 제출일·제출인·관계
    { kind: 'cover', page: 0, x: 431, y: 483, w: 101, h: 11.2, when: (d) => d.apply_date },
    {
      kind: 'text', page: 0, x: 531, y: 484.4, size: 9.1, align: 'right',
      value: (d) => { const [y, m, day] = ymd(d.apply_date); return y ? `${y} 년      ${m} 월      ${day} 일` : '' },
    },
    { kind: 'text', page: 0, x: 352, y: 506.4, size: 10.1, maxW: 66, value: (d) => d.name },
    { kind: 'sign', page: 0, x: 424, y: 495, w: 48, h: 29, value: (d) => d.signature },
    { kind: 'text', page: 0, x: 372, y: 531.8, size: 10.1, maxW: 74, value: (d) => d.name },          // ( 대원 이름 의 관계 )
    { kind: 'text', page: 0, x: 472, y: 531.8, size: 10.1, maxW: 52, value: (d) => (d.name ? '본인' : '') },
  ],
}
