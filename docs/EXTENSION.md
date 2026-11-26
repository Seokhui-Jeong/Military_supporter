# 포털 자동입력 크롬 확장 설계 메모 v0.2 (2026-11-19)

WBS: 포털 자동입력 크롬 확장 (11-24~11-28, 정석희). 요구사항 FR-RG(예비군신고) 보조 기능.

## 목표와 원칙

- 도우미에서 정리한 예비군정보 13개 값을 포털 예비군신고 칸에 **학생이 버튼을 눌렀을 때만** 채운다
- **「신고」 버튼은 누르지 않는다** (자동 제출 없음). 포털 로그인 정보는 다루지 않는다
- 값은 같은 브라우저 안에서만 오간다 (서버 전송 없음). 확장은 30분 뒤 지운다 (`chrome.storage.session`: 브라우저를 닫아도 지워짐)
- 정해진 도우미 주소에서 보낸 값만 받는다 (`HELPER_ORIGINS`)

## 흐름

```
[도우미 /report]  「크롬 확장으로 보내기」
   └ window.postMessage {source:'yebigun-helper', type:'SAVE', payload:{values, labels}}
[helper-bridge.js] (도우미 화면에 붙은 확장 스크립트)
   └ chrome.runtime.sendMessage SAVE → [background.js] 주소 확인 → storage.session (30분)
[포털 예비군신고 화면] portal-panel.js: 주소·「예비군」 글자 확인 → 오른쪽 아래 창
   └ 「포털 칸에 채우기」 → background.js → chrome.scripting.executeScript(world:'MAIN', 모든 프레임)
       └ fillPortal() (fill-portal.js, 북마클릿과 공유): portal-map.js의 칸마다
            1) component 있으면 화면 프레임워크 부품 API ($p.getComponentById(id).setValue)
            2) 아니면 CSS selector로 칸 찾기 → select는 포털 코드(AML…)로, 없으면 이름으로 고름 → input/change 이벤트
       └ 칸별 결과(넣음 / 칸을 못 찾음 / 선택지에 없음)를 창에 표시
```

- 선택형 값은 포털 코드(`AML110.30` 등)로 보낸다. 우리 DB의 드롭박스 코드가 포털 데이터(`예비군정보 드롭박스.json`)에서 왔으므로 같을 것으로 예상 → 실제 포털에서 확인 필요
- 날짜는 칸마다 `format`(YYYYMMDD 등)으로 바꿔 넣는다
- 포털은 화면 프레임워크(데이터셋 이름 `ds_out…`으로 보아 WebSquare·Nexacro류)일 가능성이 높다. 이 경우 칸이 일반 `<select>`가 아니어서 부품 API로 넣어야 한다 → 조사 결과에 따라 `fillPortal`에 해당 프레임워크 방식 추가

## 포털 칸 조사 (석희 님이 할 일)

포털 예비군신고 화면을 연 상태에서:

1. F12(개발자 도구) → **Console** 탭
2. 콘솔 위쪽의 `top` 목록에서 예비군신고 칸이 들어 있는 프레임(iframe)을 고른다 (모르면 `top`부터 하나씩)
3. 아래 코드를 붙여 넣고 Enter → 결과가 클립보드에 복사된다. **입력값은 읽지 않고** 칸의 id·종류·옆 제목만 모은다
4. 복사된 결과(JSON)를 Claude에게 붙여 준다. 화면 캡처는 개인정보가 보이므로 보내지 않는다

```js
(() => {
  const near = (el) => {
    const td = el.closest('td'), tr = el.closest('tr')
    const t = td?.previousElementSibling?.innerText || tr?.querySelector('th')?.innerText || el.getAttribute('title') || el.getAttribute('aria-label') || ''
    return t.trim().replace(/\s+/g, ' ').slice(0, 20)
  }
  const sel = 'input:not([type=hidden]),select,textarea,[class*="w2selectbox"],[class*="w2input"],[class*="w2inputCalendar"],[class*="w2textarea"],[class*="nexa"]'
  const fields = [...document.querySelectorAll(sel)].map((e) => ({
    tag: e.tagName.toLowerCase(), id: e.id, name: e.getAttribute('name') || '', type: e.getAttribute('type') || '',
    cls: String(e.className).slice(0, 60), label: near(e), options: e.tagName === 'SELECT' ? e.options.length : undefined,
  }))
  const info = {
    url: location.origin + location.pathname, frames: window.frames.length,
    framework: { WebSquare: typeof WebSquare !== 'undefined', $p: typeof $p !== 'undefined', nexacro: typeof nexacro !== 'undefined' },
    fields,
  }
  copy(JSON.stringify(info, null, 1))
  console.log('복사했어요: 칸', fields.length, '개', info.framework)
})()
```

조사 결과로 할 일: `portal-map.js`의 `urls`(포털 주소), 칸별 `selector`/`component`, 날짜 `format`을 실제 값으로 바꾸고 `status: 'REAL'`로 표시 → 포털에서 시험(신고 버튼은 누르지 않음).

## 포털 조사 결과 (2026-11-19, 정석희 조사)

- 주소: `https://cnuit.cnu.ac.kr/main.do` (한 화면 안에서 메뉴 이동)
- 화면 프레임워크: 클래스 이름이 `cl-…` (eXBuilder6 계열). 전역 객체(`cpr`)는 밖에서 보이지 않음 → 부품 API 대신 화면 조작으로 넣는다
- **칸에 id가 없고**, 제목(`div.cl-text`)과 칸이 HTML로 이어지지 않는다 (위치로만 나란함) → **제목 바로 오른쪽 칸**을 화면 좌표로 찾는다
- 칸 종류
  | 칸 | 부품 | 넣는 방법 |
  |---|---|---|
  | 군번·전역직책·전역부대·전입사유 | `.cl-inputbox` > `input.cl-text` | 값 넣고 input·change·blur 이벤트 |
  | 입대일자·전역일자·전입일자 | `.cl-dateinput` > `input.cl-text` | 위와 같음 (날짜 모양 `YYYY-MM-DD`, 실제 포털에서 확인) |
  | 군별·계급·역종·전역구분 | `.cl-combobox` > `div.cl-text.cl-preventinput[role=combobox]` (글자 칸 없음) | 눌러서 목록을 열고 선택지 이름이 같은 항목을 누름 |
  | 주특기·병과 | `.cl-combobox[role=combobox]` > `input.cl-text` (글자를 쳐서 거르는 상자) | 이름을 쳐서 목록을 거른 뒤 항목을 누름 |
- 수정할 수 없는 상태에서는 모든 칸에 `.cl-disabled` → 확장은 「잠김」으로 알리고 아무것도 넣지 않음 (조사 시점에는 이미 신고한 상태라 잠겨 있었음)
- 같은 화면에 자택전화·이메일·휴대전화(3칸으로 보임)·주소 칸이 있음 → 대원신고절차의 「전화번호 2개 이상·이메일」은 포털에서 확인·입력하는 칸 (예비군연대 문의 3번은 해결)
- 군별·계급을 고른 뒤 주특기 목록이 다시 불러와질 수 있어 0.6초 기다린 뒤 다음 칸으로 넘어감

## 남은 일

- [x] 실제 포털 칸 조사·`portal-map.js` 반영 (11-19)
- [x] 같은 부품 검증 (11-19): 신고를 마친 계정이라 예비군신고 칸은 잠겨 있고 수정 버튼도 없음 → 잠긴 칸은 강제로 열지 않고,
      **조회 화면의 같은 부품(선택 상자 등)**에 확장과 같은 방식(`yb.fill`)으로 값을 넣어 「조회」가 그 값으로 바뀌는 것을 확인 (포털 내부 값까지 반영됨)
      날짜 칸(.cl-dateinput)은 학적변동 화면의 「전역일자」에 `2025-03-02` 모양으로 들어가는 것을 확인 → `format: 'YYYY-MM-DD'` 유지 (저장하지 않음)
- [ ] 실제 예비군신고 칸에서 시험: 신고 기간에 신고 전 학생 화면에서 확인 (「신고」는 학생이 직접)
  - 날짜 칸 모양(`YYYY-MM-DD`/`YYYYMMDD`), 선택 상자 목록이 열리는지, 주특기 거르기가 되는지
- [ ] 선택 상자 목록이 길어 일부만 그려지는 경우(가상 스크롤) 대응
- [x] 싱크인사이트용 화면 개발 주소(localhost:5174)를 `HELPER_ORIGINS`에 추가 (manifest는 localhost 모든 포트라 그대로)
- [ ] 싱크인사이트 플랫폼 주소를 `HELPER_ORIGINS`·`manifest.json`에 추가 (주소를 받은 뒤). 포털 입력 연습 화면(`/mock-portal.html`)도 그 주소에서 쓰려면 `portal-map.js` `urls`에 추가
- [x] v0.3 (11-26): 설치 없이 쓰는 북마클릿 「포털 자동 입력」(학생 기본 방법, 같은 프레임 주소의 iframe 포함), 칸 채우기 코드를 `fill-portal.js`로 분리해 확장과 공유, 확장 zip 내려받기·새 버전 안내(선택), 포털 입력 연습 화면을 도우미 사이트에서 열기 (`syncinsight/frontend` `npm run sync-extension`)
- [ ] 실제 포털에서 북마클릿 확인: 포털의 보안 정책(CSP)이 북마클릿을 막는지, 칸이 다른 주소의 프레임에 있는지 (신고 기간에)
