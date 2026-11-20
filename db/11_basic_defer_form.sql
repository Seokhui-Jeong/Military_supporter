-- 예비군 동원 및 교육훈련 연기원서 서식 확보 반영 (2026-11-20)
--  향토예비군 설치법 시행규칙 [별지 제19호서식]. 학교 기본훈련 등 소속 예비군중대에 종이로 낼 때 (처리 기관: 소속 예비군중대, 처리기간 1일)
--  - 학교 기본훈련 연기는 보통 예비군홈페이지 온라인 신청. 이 원서는 종이 제출·갑작스러운 사유(전화 신고 후 3일 안 제출)용
--  - 「중대장 확인」·접수번호·접수일 칸은 처리 기관이 쓰므로 비워 둔다
-- 화면: 연기신청서 → 학교 기본훈련 → 「종이 연기원서도 만들기」 (frontend/src/forms/layouts.js BASIC_DEFER_LAYOUT)
-- 여러 번 실행해도 안전함
BEGIN;

INSERT INTO form_template (school_id, form_code, name, legal_basis, output_type, template_file, status)
SELECT NULL, 'DEFER_BASIC', '예비군 동원 및 교육훈련 연기원서', '향토예비군 설치법 시행규칙 별지 제19호서식', 'PDF',
       '[별지 제19호서식] 예비군 동원 및 교육훈련 연기원서(향토예비군 설치법 시행규칙).pdf', 'ACTIVE'
WHERE NOT EXISTS (SELECT 1 FROM form_template WHERE form_code = 'DEFER_BASIC');

DELETE FROM form_field WHERE form_id = (SELECT form_id FROM form_template WHERE form_code = 'DEFER_BASIC');

INSERT INTO form_field (form_id, field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level, help_text, sort_order)
SELECT (SELECT form_id FROM form_template WHERE form_code = 'DEFER_BASIC'), v.* FROM (VALUES
  ('name',          '성명',                       'TEXT',     NULL::text, TRUE,  NULL::text,                     'USER',  NULL::text, 'PERSONAL', NULL::text, 0),
  ('birth_date',    '생년월일',                   'DATE',     NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',          'USER',  NULL,       'PERSONAL', NULL, 1),
  ('phone',         '연락처',                     'TEXT',     NULL,       TRUE,  '^0\d{1,2}-?\d{3,4}-?\d{4}$',   'USER',  NULL,       'PERSONAL', NULL, 2),
  ('householder',   '세대주 성명 및 세대주와의 관계', 'TEXT', NULL,       FALSE, NULL,                           'USER',  NULL,       'PERSONAL', '예: 본인', 3),
  ('address',       '주소',                       'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'PERSONAL', NULL, 4),
  ('mil_branch',    '군별',                       'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'NONE',     NULL, 5),
  ('mil_reserve',   '역종',                       'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'NONE',     NULL, 6),
  ('mil_rank',      '계급',                       'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'NONE',     NULL, 7),
  ('mil_number',    '군번',                       'TEXT',     NULL,       TRUE,  '^[0-9]+$',                     'USER',  NULL,       'SENSITIVE', '숫자만', 8),
  ('basic_unit',    '소속 및 직책',               'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'NONE',     '교육훈련 소집통지서에 적힌 대로', 9),
  ('basic_course',  '훈련 과정',                  'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'NONE',     '교육훈련 소집통지서에 적힌 대로', 10),
  ('basic_place',   '훈련 장소',                  'TEXT',     NULL,       TRUE,  NULL,                           'USER',  NULL,       'NONE',     '교육훈련 소집통지서에 적힌 대로', 11),
  ('defer_from',    '연기 기간(시작)',            'DATE',     NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',          'USER',  NULL,       'NONE',     NULL, 12),
  ('defer_to',      '연기 기간(끝)',              'DATE',     NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',          'USER',  NULL,       'NONE',     NULL, 13),
  ('reason_text',   '연기 사유',                  'LONGTEXT', NULL,       TRUE,  NULL,                           'USER',  NULL,       'PERSONAL', '질병·구속·관혼상제 등을 간단히', 14),
  ('apply_date',    '제출일',                     'DATE',     NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',          'TODAY', NULL,       'NONE',     NULL, 15),
  ('signature',     '서명',                       'SIGN',     NULL,       FALSE, NULL,                           'USER',  NULL,       'PERSONAL', '비워 두면 출력 후 직접 서명', 16)
) AS v(field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level, help_text, sort_order);

COMMIT;
