서식 원본 (PDF 출력 바탕 파일용, 지식베이스 적재 대상 아님)

- [별표 8] 개인 사유서(예비군 교육훈련 훈령).pdf          → 개인사유서 화면 (PERSONAL_STATEMENT)
- [별지 제103호의2서식] 병역이행일 등 연기신청서(병역법 시행규칙).pdf → 연기신청서 화면, 동원훈련 출력 (DEFER_APPLICATION)
- [별지 제103호의2서식] 병역이행일 등 연기신청서(작성예시).pdf    → 칸 위치 참고용 (화면에서 쓰지 않음)
- [별지 제12호서식] 직계 존비속 위독, 재난 등 연기사유별 확인서(병력동원훈련소집 및 전시근로소집점검 규정).pdf
      → 연기신청서 화면, 동원훈련 + 위독·사망·재난 사유일 때 함께 출력 (REASON_CONFIRMATION)

- [별지 제19호서식] 예비군 동원 및 교육훈련 연기원서(향토예비군 설치법 시행규칙).pdf
      → 연기신청서 화면, 학교 기본훈련 등 예비군중대에 종이로 낼 때 (DEFER_BASIC). 법령 개정령의 별지에서 받은 파일이라 맨 위 「[별지 194]」는 화면에서 가림

화면은 frontend/vite.config.js가 /forms/statement.pdf, /forms/defer.pdf, /forms/confirm.pdf, /forms/basic-defer.pdf 로 내려준다.
칸 위치는 frontend/src/forms/layouts.js (PDF 좌표, pt). 양식을 바꾸면 좌표도 다시 맞춘다.
