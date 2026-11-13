서식 원본 (PDF 출력 바탕 파일용, 지식베이스 적재 대상 아님)

- [별표 8] 개인 사유서(예비군 교육훈련 훈령).pdf          → 개인사유서 화면 (PERSONAL_STATEMENT)
- [별지 제103호의2서식] 병역이행일 등 연기신청서(병역법 시행규칙).pdf → 연기신청서 화면, 동원훈련 출력 (DEFER_APPLICATION)
- [별지 제103호의2서식] 병역이행일 등 연기신청서(작성예시).pdf    → 칸 위치 참고용 (화면에서 쓰지 않음)

화면은 frontend/vite.config.js가 /forms/statement.pdf, /forms/defer.pdf 로 내려준다.
칸 위치는 frontend/src/forms/layouts.js (PDF 좌표, pt). 양식을 바꾸면 좌표도 다시 맞춘다.
