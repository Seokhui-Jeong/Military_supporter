# 제출 전 검증 결과

도구: 학생예비군 도우미 (`YEBIGUN_HELPER_TOOL`) · 싱크인사이트 외부 도구 개발 가이드 부록 A.4 양식
FE 칸은 정석희, BE·Core·API 칸은 박현민이 채웠다. 아래 표는 11-21~22 규격 제출 때 기록이고, 최종 발표 전 다시 돌린 결과는 맨 아래 「최종 점검 (2026-11-29)」에 있다.

| 단계 | 명령 | 결과 | 비고 |
|------|------|------|------|
| FE install | npm ci | PASS | 2026-11-21, Node 22.23.4 / npm 10.9.9, 새 폴더에서 `package-lock.json` 그대로 설치 (패키지 235개), `npm audit` 취약점 0건 |
| FE build | npm run build | PASS | 2026-11-21, `tsc -b`(strict) 오류 0 → `vite build` 완료, `dist/` 약 14MB (글자 인식 한국어 데이터·pdf.js 글꼴 포함, 외부 CDN 없음) |
| FE lint | npm run lint | PASS | 2026-11-21, ESLint 9 오류·경고 0. 테스트 `npm test`(Vitest) 7개 파일 43개 통과 |
| BE build | ./gradlew build | PASS | 2026-11-22, JDK 17, `./gradlew clean build` 성공 (bootJar 생성), 테스트 7개 통과 (가짜 Core로 GET·POST 중계, 422·404 처리, Core 꺼짐 502, 경로 차단). 실행 `./gradlew bootRun` → :18082 |
| Core install | poetry install | PASS | 2026-11-22, Python 3.11 + Poetry 2.x, `poetry.lock` 그대로 설치 (노트북 Windows `--extras embed` 포함, 클린 리눅스 Python 3.11.18). `poetry run pytest` 66개 통과 (DB 필요, `EMBED_BACKEND=fake`, OpenAI 크레딧 안 씀) |
| API check | API_SPEC 확인 | PASS | 2026-11-22, `API_SPEC.md` 엔드포인트 10개 = Core OpenAPI(`/docs`) 경로·메서드·쿼리 10개 일치. 응답 포맷(CommonResponse 성공·422·404·502·400)은 Backend 테스트로 확인. 노트북에서 화면 → Backend 18082 → Core 8010으로 화면 7개 동작 |

## FE 추가 확인 (2026-11-21)

- 보안 (가이드 7.1 2단계): `syncinsight/frontend`에 `.env`·키·토큰 없음, 저장소에 `node_modules/`·`dist/` 올라가지 않음 (`.gitignore`)
- 연동: 개발 서버로 Core 직결(`npm run dev`)과 Spring 경유(`npm run dev:spring`) 모두에서 화면 7개 동작, 가이드 도우미 답변 확인 (노트북)
- 배포 빌드(`vite preview`)에서 서식 미리보기·인쇄(A4), 스캔 PDF 글자 인식, 학과 일정 → 연기신청서 날짜 넘기기 확인
- 실사용 점검표 자동 점검 (PC 1280px·휴대폰 Pixel 7 크기): 27개 항목 통과 (나머지 10개는 본인 병적증명서·도우미 답변·실제 휴대폰이 필요해 직접 확인) — `docs/QA_CHECKLIST.md`
- CI: GitHub Actions `syncinsight-frontend` 작업이 PR마다 `npm ci → lint → test → build`

## BE·Core 추가 확인 (2026-11-22)

- 보안 (가이드 7.1 2단계): 제출 묶음(`git archive HEAD:syncinsight`, Git에 올라간 파일만)에 `.env`·키·토큰·운영 DB 접속 문자열 없음. Core는 `DATABASE_URL` 기본값을 두지 않음 (없으면 안내 오류)
- 제출 금지 파일 (가이드 4.3): `node_modules`·`dist`·`build`·`.gradle`·`bin`·`.env`·`data/private` 없음, lock 파일은 `frontend/package-lock.json`·`core/poetry.lock`만 (`yarn.lock`·`pnpm-lock` 없음)
- 버전 (가이드 7.1 3단계): `backend/build.gradle` Java 17·Spring Boot 3.3.10, `core/pyproject.toml` Python >=3.11,<3.12·FastAPI·Pydantic v2·poetry-core
- CI: GitHub Actions `syncinsight-backend`(`./gradlew build`)·`syncinsight-core`(Poetry + PostgreSQL, `poetry run pytest`) 작업이 PR마다 실행
- Core 지식베이스: 적재 후 조각 141개 (노트북, 11-21). 0개면 가이드 도우미가 안내문을 찾지 못하므로 설치 순서에 적재 확인을 넣음 (`core/README.md`)

## 최종 점검 (2026-11-29, 최종 발표 전)

| 단계 | 명령 | 결과 | 비고 |
|------|------|------|------|
| FE lint·test·build | `npm run lint`, `npm test`, `npm run build` | PASS | 테스트 49개 통과 (도우미 답의 굵은 글씨 처리 테스트 2개 추가, PR #36) |
| Core test | `poetry run pytest` | PASS | 71개 통과 |
| 초기 버전 test | 저장소 루트 `python -m pytest` | PASS | 73개 통과 (`tests/`, 루트 `core/`·`backend/`) |
| 3축 연동 | 노트북 DB → Core :8010 → Spring :18082 → 화면 :5174 | PASS | 화면 7개 정상, 응답 30~50ms, AI 도우미 첫 답변 정상 |
| 실사용 점검표 | `docs/QA_CHECKLIST.md` 자동 점검 | PASS | PC 23/23, 모바일 23/23 |
| AI 평가 | `python scripts/run_eval.py` | 28/30 | 실패 2개(VER-03, RPT-10)는 채점 문구 차이이고 답 내용은 정확 (`eval/results/20261129_1758.csv`) |
