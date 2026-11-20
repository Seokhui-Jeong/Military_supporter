-- 3214 동원훈련 연기신청서의 개인정보 항목을 조건부 필수로 (2026-11-20 결정)
--  연기신청서(별지 제103호의2)는 3214 동원훈련일 때만 출력해 병무청에 낸다.
--  그래서 성명·생년월일·휴대전화번호·주소는 훈련 종류가 MOBIL_3214일 때만 필수이고, 학교 기본훈련이면 비워 둬도 된다.
--  화면(frontend/src/pages/Defer.jsx PROFILE_REQUIRED)은 이미 이렇게 동작하므로 서버 검증(validate_form)을 맞춘다.
--  - form_field.required는 FALSE 그대로 두고, 조건은 validation_rule.params.when으로 표현한다
--  - skip_in_chat: 에이전트(대화)에서는 이 항목을 묻지 않는다 (화면 프로필에서 입력하는 개인정보)
-- 여러 번 실행해도 안전함
BEGIN;

INSERT INTO validation_rule (rule_code, form_id, check_type, target_fields, params, severity, message, fix_hint, req_id)
VALUES ('VR-DF-REQ-3214',
        (SELECT form_id FROM form_template WHERE form_code = 'DEFER_APPLICATION'),
        'REQUIRED',
        ARRAY['name', 'birth_date', 'phone', 'address']::text[],
        '{"when": {"training_type": "MOBIL_3214"}, "skip_in_chat": true}'::jsonb,
        'ERROR',
        '3214 동원훈련 연기신청서에 필요한 항목이 비어 있습니다.',
        '연기신청서 화면의 내 정보(성명·생년월일·휴대전화번호·주소)를 채워 주세요.',
        'FR-VF-02')
ON CONFLICT (rule_code) DO UPDATE
SET form_id = EXCLUDED.form_id, check_type = EXCLUDED.check_type, target_fields = EXCLUDED.target_fields,
    params = EXCLUDED.params, severity = EXCLUDED.severity, message = EXCLUDED.message,
    fix_hint = EXCLUDED.fix_hint, req_id = EXCLUDED.req_id, is_active = TRUE;

-- /api/forms/DEFER_APPLICATION/fields 를 보는 쪽에도 조건을 알린다
UPDATE form_field
SET help_text = '3214 동원훈련이면 필수'
WHERE form_id = (SELECT form_id FROM form_template WHERE form_code = 'DEFER_APPLICATION')
  AND field_key IN ('birth_date', 'phone')
  AND help_text IS NULL;
UPDATE form_field
SET help_text = '3214 동원훈련이면 필수 (연기신청서 출력용)'
WHERE form_id = (SELECT form_id FROM form_template WHERE form_code = 'DEFER_APPLICATION')
  AND field_key = 'name';
UPDATE form_field
SET help_text = '3214 동원훈련이면 필수'
WHERE form_id = (SELECT form_id FROM form_template WHERE form_code = 'DEFER_APPLICATION')
  AND field_key = 'address' AND help_text IS NULL;

COMMIT;
