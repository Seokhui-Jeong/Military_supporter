// 충남대 포털(cnuit.cnu.ac.kr) 예비군신고 화면의 칸 찾기 설정. 2026-11-19 포털 조사 반영 (docs/EXTENSION.md).
//
// 포털 화면 구조 (eXBuilder6 계열, 클래스 이름이 cl-…):
//   - 칸에 id가 없고, 제목(div.cl-text)과 입력 칸이 HTML로 이어져 있지 않다 → 화면에서 「제목 바로 오른쪽 칸」을 찾는다
//   - 글자 칸 .cl-inputbox / 날짜 칸 .cl-dateinput : 안의 input.cl-text 에 값을 넣는다
//   - 선택 상자 .cl-combobox : 열어서 목록 항목(선택지 이름)을 누른다. 주특기·병과는 글자를 쳐서 목록을 거르는 상자
//   - 수정할 수 없는 상태면 칸에 .cl-disabled 가 붙는다 → 「잠김」으로 알림
//
//   key    : 도우미(frontend PortalReport) 칸 이름 = DB form_field.field_key
//   label  : 포털 화면의 칸 제목 (띄어쓰기 무시하고 같아야 함)
//   kind   : combo(선택 상자) / text(글자) / date(날짜)
//   format : date 칸에 넣을 모양 'YYYY-MM-DD' | 'YYYYMMDD' | 'YYYY.MM.DD'  ※ 포털에서 확인 필요
//   wait   : 이 칸을 고른 뒤 기다릴 시간(ms). 군별·계급을 바꾸면 주특기 목록을 다시 불러오므로 잠깐 기다린다

export const PORTAL_MAP = {
  status: 'REAL',
  // 실제 포털, 개발용 모의 포털(4174), 도우미 사이트의 포털 입력 연습 화면(/mock-portal.html)
  urls: ['^https://cnuit\\.cnu\\.ac\\.kr/', '^http://(localhost|127\\.0\\.0\\.1):4174/', '^http://(localhost|127\\.0\\.0\\.1)(:\\d+)?/(.*/)?mock-portal\\.html'],
  pageText: '예비군',
  fields: [
    { key: 'branch', label: '군별', kind: 'combo', wait: 600 },
    { key: 'mil_number', label: '군번', kind: 'text' },
    { key: 'rank', label: '계급', kind: 'combo', wait: 600 },
    { key: 'reserve_type', label: '역종', kind: 'combo' },
    { key: 'mos', label: '주특기', kind: 'combo' },
    { key: 'corps', label: '병과', kind: 'combo' },
    { key: 'discharge_type', label: '전역구분', kind: 'combo' },
    { key: 'discharge_position', label: '전역직책', kind: 'text' },
    { key: 'enlist_date', label: '입대일자', kind: 'date', format: 'YYYY-MM-DD' },
    { key: 'discharge_date', label: '전역일자', kind: 'date', format: 'YYYY-MM-DD' },
    { key: 'discharge_unit', label: '전역부대', kind: 'text' },
    { key: 'transfer_date', label: '전입일자', kind: 'date', format: 'YYYY-MM-DD' },
    { key: 'transfer_reason', label: '전입사유', kind: 'text' },
  ],
}

// 도우미 화면 주소 (여기서 보낸 값만 받는다).
//   5173·4173: 기존 화면(frontend/, 시연용)   5174: 싱크인사이트용 화면(syncinsight/frontend/)
// 싱크인사이트 플랫폼 주소가 정해지면 아래 목록과 manifest.json(content_scripts의 helper-bridge.js matches)에 함께 추가한다.
export const HELPER_ORIGINS = [
  'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173',
  'http://localhost:5174', 'http://127.0.0.1:5174',
]

export const KEEP_MINUTES = 30   // 받은 값은 30분 뒤 지운다 (브라우저를 닫아도 지워짐)
