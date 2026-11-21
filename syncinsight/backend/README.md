# Backend — 학생예비군 도우미 (싱크인사이트 Backend 축)

Spring Boot 중계 서버입니다. 프론트가 `/api/tools/yebigun-helper/**`로 보낸 요청을 Core(FastAPI)에 **그대로** 넘기고,
응답을 싱크인사이트 공통 응답 `{success, code, message, data}`로 감싸서 돌려줍니다. 로직은 모두 Core에 있습니다.

**병합 위치:** `sync-insight-backend/src/main/java/kr/co/plani/sysncinsight/api/tools/yebigunhelper/`
(`YebigunHelperApplication.java`는 로컬 단독 실행용이라 병합할 때 넣지 않음)

## 구조

| 파일 | 역할 |
|------|------|
| `controller/YebigunHelperController.java` | `/api/tools/yebigun-helper/**` (GET·POST) 받아 Core로 중계, CommonResponse로 감싸기 |
| `client/YebigunHelperCoreClient.java` | WebClient로 Core 호출 (경로·쿼리·JSON 본문 그대로, 본문은 로그에 남기지 않음) |
| `dto/CommonResponse.java` | `{success, code, message, data}` |

엔드포인트마다 DTO를 만들지 않으므로 Core에 API가 늘어도 이 코드는 바꾸지 않습니다.

## 응답 규칙

| Core 결과 | HTTP | 응답 |
|-----------|------|------|
| 2xx | 200 | `{"success":true,"code":"200","message":"SUCCESS","data":<Core 응답>}` |
| 4xx·5xx | Core와 같음 | `{"success":false,"code":"422","message":"입력값이 올바르지 않습니다.","data":<Core 응답>}` (FastAPI `detail`이 문장이면 그것을 message로) |
| 연결 안 됨·시간 초과 | 502 | `{"success":false,"code":"502","message":"Core에 연결하지 못했습니다. ..."}` |
| `..`가 든 경로 | 400 | 다른 도구 경로로 빠져나가는 것 차단 |

## 로컬 실행 (Windows PowerShell)

필요: **JDK 17** (Gradle은 `gradlew.bat`이 알아서 받음)

```powershell
# 1) Core 먼저: 지금은 기존 FastAPI 그대로 (저장소 루트에서)
uvicorn backend.app.main:app --reload            # :8000

# 2) 이 폴더에서 Backend 실행
cd syncinsight\backend
.\gradlew.bat bootRun --console=plain             # :18082, "Started YebigunHelperApplication" 나오면 성공

# 3) 확인 (다른 PowerShell 창)
Invoke-RestMethod "http://localhost:18082/api/tools/yebigun-helper/training-types"
Invoke-RestMethod "http://localhost:18082/api/tools/yebigun-helper/schedule?department=컴퓨터융합학부&year=2026"
```

테스트 (가짜 Core를 띄워 확인하므로 FastAPI·DB 없이 돌아감):

```powershell
.\gradlew.bat test
```

## 환경 변수

| 변수 | 기본값 | 설명 |
|------|--------|------|
| `CORE_BASE_URL` | `http://localhost:8000` | Core 주소. 싱크인사이트 Core로 옮긴 뒤에는 `http://localhost:8010` |
| `YEBIGUN_HELPER_CORE_PATH` | `/api` | Core 안의 기본 경로. 옮긴 뒤에는 `/tools/yebigun-helper` |
| `YEBIGUN_HELPER_CORE_TIMEOUT` | `90s` | 챗봇 답변이 10~30초 걸릴 수 있어 넉넉히 |

## 아직 안 된 것

- 프론트(`frontend/src/api.js`)는 아직 FastAPI `/api`를 직접 부르고 응답을 그대로 읽습니다.
  이 Backend를 거치려면 주소를 `/api/tools/yebigun-helper/...`로 바꾸고 `body.data`를 읽도록 고쳐야 합니다 (프론트 위젯화 때 함께).
- 인증(JWT)은 싱크인사이트 답변을 받은 뒤 정합니다 (샘플은 플랫폼이 처리하는 구조로 보임).
