-- 연기사유별 확인서 서식 확보 반영 (2026-11-19)
--  병력동원훈련소집 및 전시근로소집 점검 규정 [별지 제12호서식] 「직계 존비속 위독, 재난 등 연기사유별 확인서」 (2026.1.15. 신설)
--  - 동원훈련(병무청) 연기용. 연기신청서(별지 제103호의2)와 함께 낸다
--  - 사유 4가지: 직계 존·비속 위독·사망 / 천재지변 등 재난 / 저소득층 생계보장(부자가정 포함) / 농·어업 종사
--  - 연기 기한은 동원훈련 시작일부터 최대 60일
-- 화면: 연기신청서에서 동원훈련 + 위독·사망·재난 사유를 고르면 함께 출력 (frontend/src/forms/layouts.js CONFIRM_LAYOUT)
-- 여러 번 실행해도 안전함
BEGIN;

UPDATE form_template
SET name = '직계 존비속 위독, 재난 등 연기사유별 확인서(동원훈련)',
    legal_basis = '병력동원훈련소집 및 전시근로소집 점검 규정 별지 제12호서식',
    template_file = '[별지 제12호서식] 직계 존비속 위독, 재난 등 연기사유별 확인서(병력동원훈련소집 및 전시근로소집점검 규정).pdf',
    status = 'ACTIVE'
WHERE form_code = 'REASON_CONFIRMATION';

DELETE FROM form_field WHERE form_id = (SELECT form_id FROM form_template WHERE form_code = 'REASON_CONFIRMATION');

INSERT INTO form_field (form_id, field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level, help_text, sort_order)
SELECT (SELECT form_id FROM form_template WHERE form_code = 'REASON_CONFIRMATION'), v.* FROM (VALUES
  ('name',          '성명',              'TEXT',   NULL::text, TRUE,  NULL::text,                       'USER',         NULL::text,              'PERSONAL', NULL::text, 0),
  ('birth_date',    '생년월일',          'DATE',   NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'PERSONAL', NULL, 1),
  ('email',         '전자우편',          'TEXT',   NULL,       TRUE,  '^[^@\s]+@[^@\s]+\.[^@\s]+$',     'USER',         NULL,                    'PERSONAL', NULL, 2),
  ('phone',         '휴대전화 번호',     'TEXT',   NULL,       TRUE,  '^01[016789]-?\d{3,4}-?\d{4}$',   'USER',         NULL,                    'PERSONAL', NULL, 3),
  ('reason_code',   '연기사유',          'SELECT', NULL,       TRUE,  NULL,                             'USER',         NULL,                    'NONE',     '위독·사망(FAMILY_CRITICAL·FAMILY_DEATH) / 재난(DISASTER)', 4),
  ('training_date', '동원훈련 시작일',   'DATE',   NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'NONE',     NULL, 5),
  ('defer_until',   '연기가 필요한 기간(까지)', 'DATE', NULL,  TRUE,  '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'NONE',     '동원훈련 시작일부터 최대 60일', 6),
  ('apply_date',    '작성일',            'DATE',   NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',            'TODAY',        NULL,                    'NONE',     NULL, 7),
  ('signature',     '서명',              'SIGN',   NULL,       FALSE, NULL,                             'USER',         NULL,                    'PERSONAL', '비워 두면 출력 후 직접 서명', 8),
  ('recipient',     '수신',              'TEXT',   NULL,       TRUE,  NULL,                             'SCHOOL_CONST', '대전ㆍ충남지방병무청장', 'NONE',     NULL, 9)
) AS v(field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level, help_text, sort_order);

COMMIT;
