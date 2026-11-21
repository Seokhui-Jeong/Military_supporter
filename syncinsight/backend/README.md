# 학생예비군 도우미 — Backend

싱크인사이트 외부 도구 `YEBIGUN_HELPER_TOOL`의 **Backend 축**(Spring Boot 중계 서버)입니다.
화면이 `/api/tools/yebigun-helper/**`로 보낸 요청을 Core(FastAPI)에 **그대로** 넘기고, 응답을 싱크인사이트 공통 응답 `{success, code, message, data}`로 감싸서 돌려줍니다. 로직은 모두 Core에 있습니다.
(1~5장은 싱크인사이트 외부 도구 개발 가이드 부록 A.1 양식, 6장부터는 개발 참고)

**병합 위치:** `sync-insight-backend/src/main/java/kr/co/plani/sysncinsight/api/tools/yebigunhelper/`
(`YebigunHelperApplication.java`는 로컬 단독 실행용이라 병합할 때 넣지 않음)

## 1. 도구 개요
- 목적: 충남대 학생예비군이 포털 예비군신고·훈련 연기신청서·개인사유서를 빠짐없이 준비하고 학과 훈련 일정을 확인하도록 돕는다
- 주요 사용자: 충남대 재학생 예비군 (학부·대학원)
- 제공 기능 (Backend): 화면 ↔ Core 중계 (`/api/tools/yebigun-helper/**` GET·POST), CommonResponse 감싸기, Core 장애 시 502 대체 응답, 다른 도구 경로 차단

## 2. 축 구성
- [x] Frontend (`syncinsight/frontend`)
- [x] Backend (이 폴더)
- [x] Core (`syncinsight/core`)

## 3. 빌드·실행

### Backend
- Java 17, Spring Boot 3.3.10, Gradle (wrapper 포함, 별도 설치 불필요)
- 명령: `./gradlew clean build` (Windows: `.\gradlew.bat clean build`) — 컴파일 + 테스트 7개
- 테스트만: `./gradlew test` (가짜 Core를 띄워 확인하므로 Core·DB 없이 돈다)
- 실행: `./gradlew bootRun` → `:18082`, 로그에 `Started YebigunHelperApplication`이면 성공

```powershell
# Core(:8010)를 먼저 켠다 — syncinsight\core README 참고
cd syncinsight\backend
.\gradlew.bat bootRun --console=plain
# 다른 창에서 확인
Invoke-RestMethod "http://localhost:18082/api/tools/yebigun-helper/health"        # success: True, data.status: ok
```

`80% EXECUTING`은 서버가 떠 있는 동안 Gradle이 보여 주는 표시입니다 (오류 아님, 종료는 Ctrl+C).

## 4. 환경 변수

| 변수명 | 설명 | 예시 형식 (기본값) |
|--------|------|-----------|
| `CORE_BASE_URL` | Core 주소 | `http://localhost:8010` |
| `YEBIGUN_HELPER_CORE_PATH` | Core 안의 이 도구 경로 | `/tools/yebigun-helper` |
| `YEBIGUN_HELPER_CORE_TIMEOUT` | (선택) Core 응답 최대 대기. AI 답변이 10~30초 걸림 | `90s` |

비밀값은 없습니다. 노트북 시연용 FastAPI(`:8000/api`)를 거치려면 `CORE_BASE_URL=http://localhost:8000`, `YEBIGUN_HELPER_CORE_PATH=/api`로 켭니다.

## 5. 외부 의존성
- DB: 없음 (DB는 Core만 쓴다)
- Core/API: Core `{CORE_BASE_URL}{YEBIGUN_HELPER_CORE_PATH}/…` — Spring WebFlux **WebClient**로 호출 (명세: `../API_SPEC.md`)
- 기타: 인증(JWT)은 플랫폼에 맡기고 자체 인증 코드는 없음

## 6. 구조

| 파일 | 역할 |
|------|------|
| `controller/YebigunHelperController.java` | `/api/tools/yebigun-helper/**` (GET·POST) 받아 Core로 중계, CommonResponse로 감싸기 |
| `client/YebigunHelperCoreClient.java` | WebClient로 Core 호출 (경로·쿼리·JSON 본문 그대로, 본문은 로그에 남기지 않음) |
| `dto/CommonResponse.java` | `{success, code, message, data}` |

엔드포인트마다 DTO를 만들지 않으므로 Core에 API가 늘어도 이 코드는 바꾸지 않습니다.

## 7. 응답 규칙

| Core 결과 | HTTP | 응답 |
|-----------|------|------|
| 2xx | 200 | `{"success":true,"code":"200","message":"SUCCESS","data":<Core 응답>}` |
| 4xx·5xx | Core와 같음 | `{"success":false,"code":"422","message":"입력값이 올바르지 않습니다.","data":<Core 응답>}` (FastAPI `detail`이 문장이면 그것을 message로) |
| 연결 안 됨·시간 초과 | 502 | `{"success":false,"code":"502","message":"Core에 연결하지 못했습니다. 잠시 뒤 다시 시도해 주세요."}` (Core 주소는 응답에 넣지 않고 서버 로그에만 남김) |
| `..`가 든 경로 | 400 | 다른 도구 경로로 빠져나가는 것 차단 |

## 8. 로그

- 기본 레벨은 INFO입니다. 시작할 때 Core 주소 한 줄, Core 호출이 실패할 때 경로·주소·원인만 남깁니다.
- 요청·응답 본문은 개인정보가 있을 수 있어 어느 레벨에서도 남기지 않습니다.
- 중계 경로와 상태 코드를 보려면: `.\gradlew.bat bootRun --args="--logging.level.kr.co.plani.sysncinsight.api.tools.yebigunhelper=DEBUG"`

## 9. 패키지 이름 확인 (2026-11-22)

`kr.co.plani.sysncinsight.api.tools.yebigunhelper`

- 싱크인사이트 샘플(SAMPLE_CHATBOT_TOOL)의 Java 소스·README·`tool-manifest.json`이 모두 `kr.co.plani.sysncinsight`(**sysnc**, `sync`가 아님)를 씁니다 (19곳 모두 같은 철자).
- 병합 위치도 샘플 README 기준 `sync-insight-backend/src/main/java/kr/co/plani/sysncinsight/api/tools/<도구>/`입니다.
- 그래서 샘플과 같은 철자를 그대로 씁니다. 가이드 PDF에는 패키지 이름이 나오지 않으므로, 철자가 의도된 것인지는 싱크인사이트 질문에 함께 넣어 확인합니다.
