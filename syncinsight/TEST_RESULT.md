# 제출 전 검증 결과

도구: 학생예비군 도우미 (`YEBIGUN_HELPER_TOOL`) · 싱크인사이트 외부 도구 개발 가이드 부록 A.4 양식
FE 칸은 정석희, BE·Core·API 칸은 박현민이 채운다. 제출 직전(12-04~05 3축 확인 때) 한 번 더 돌려 날짜를 고친다.

| 단계 | 명령 | 결과 | 비고 |
|------|------|------|------|
| FE install | npm ci | PASS | 2026-11-21, Node 22.23.4 / npm 10.9.9, 새 폴더에서 `package-lock.json` 그대로 설치 (패키지 235개), `npm audit` 취약점 0건 |
| FE build | npm run build | PASS | 2026-11-21, `tsc -b`(strict) 오류 0 → `vite build` 완료, `dist/` 약 14MB (글자 인식 한국어 데이터·pdf.js 글꼴 포함, 외부 CDN 없음) |
| FE lint | npm run lint | PASS | 2026-11-21, ESLint 9 오류·경고 0. 테스트 `npm test`(Vitest) 7개 파일 43개 통과 |
| BE build | ./gradlew build | | (박현민) |
| Core install | poetry install | | (박현민, B1 이후) |
| API check | API_SPEC 확인 | | (박현민) |

## FE 추가 확인 (2026-11-21)

- 보안 (가이드 7.1 2단계): `syncinsight/frontend`에 `.env`·키·토큰 없음, 저장소에 `node_modules/`·`dist/` 올라가지 않음 (`.gitignore`)
- 연동: 개발 서버로 Core 직결(`npm run dev`)과 Spring 경유(`npm run dev:spring`) 모두에서 화면 7개 동작, 가이드 도우미 답변 확인 (노트북)
- 배포 빌드(`vite preview`)에서 서식 미리보기·인쇄(A4), 스캔 PDF 글자 인식, 학과 일정 → 연기신청서 날짜 넘기기 확인
- 실사용 점검표 자동 점검 (PC 1280px·휴대폰 Pixel 7 크기): 27개 항목 통과 (나머지 10개는 본인 병적증명서·도우미 답변·실제 휴대폰이 필요해 직접 확인) — `docs/QA_CHECKLIST.md`
- CI: GitHub Actions `syncinsight-frontend` 작업이 PR마다 `npm ci → lint → test → build`
