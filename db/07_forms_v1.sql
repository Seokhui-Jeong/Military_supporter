-- 서식 원본 확보 반영 (2026-11-13)
--  1) 개인사유서: 예비군 교육훈련 훈령 별표 8 원본 파일 연결
--  2) 연기신청서: 병역법 시행규칙 별지 제103호의2 「병역이행일 등 연기신청서」(예비군 병력동원훈련) 항목으로 교체, 사용 시작
--     - 학교 기본훈련은 예비군홈페이지에서 온라인 신청하므로 인적사항 칸은 필수가 아님 (동원훈련 출력 때 화면이 확인)
--  3) 지시문: 연기신청서 v2, 서식 검증 v2
-- 서식 파일 위치: data/forms/  (화면은 vite.config.js가 /forms/ 로 내려줌)
-- 여러 번 실행해도 안전함
BEGIN;

UPDATE form_template
SET legal_basis = '예비군 교육훈련 훈령 별표 8',
    template_file = '[별표 8] 개인 사유서(예비군 교육훈련 훈령).pdf'
WHERE form_code = 'PERSONAL_STATEMENT';

UPDATE form_template
SET name = '병역이행일 등 연기신청서(예비군 병력동원훈련)',
    legal_basis = '병역법 시행규칙 별지 제103호의2서식',
    template_file = '[별지 제103호의2서식] 병역이행일 등 연기신청서(병역법 시행규칙).pdf',
    status = 'ACTIVE'
WHERE form_code = 'DEFER_APPLICATION';

DELETE FROM form_field WHERE form_id = (SELECT form_id FROM form_template WHERE form_code = 'DEFER_APPLICATION');

INSERT INTO form_field (form_id, field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level, help_text, sort_order)
SELECT (SELECT form_id FROM form_template WHERE form_code = 'DEFER_APPLICATION'), v.* FROM (VALUES
  ('name',              '성명',            'TEXT',     NULL::text, FALSE, NULL::text,                       'USER',         NULL::text,              'PERSONAL', '동원훈련 연기신청서 출력용', 0),
  ('birth_date',        '생년월일',        'DATE',     NULL,       FALSE, '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'PERSONAL', NULL, 1),
  ('tel',               '전화번호',        'TEXT',     NULL,       FALSE, '^0\d{1,2}-?\d{3,4}-?\d{4}$',     'USER',         NULL,                    'PERSONAL', '유선 전화 (없으면 비워 둠)', 2),
  ('phone',             '휴대전화번호',    'TEXT',     NULL,       FALSE, '^01[016789]-?\d{3,4}-?\d{4}$',   'USER',         NULL,                    'PERSONAL', NULL, 3),
  ('email',             '전자우편주소',    'TEXT',     NULL,       FALSE, '^[^@\s]+@[^@\s]+\.[^@\s]+$',     'USER',         NULL,                    'PERSONAL', NULL, 4),
  ('address',           '주소',            'TEXT',     NULL,       FALSE, NULL,                             'USER',         NULL,                    'PERSONAL', NULL, 5),
  ('notice_receiver',   '통지서 수령인',   'TEXT',     NULL,       FALSE, NULL,                             'USER',         NULL,                    'PERSONAL', '비워 두면 본인', 6),
  ('receiver_relation', '본인과의 관계',   'TEXT',     NULL,       FALSE, NULL,                             'USER',         NULL,                    'NONE',     '비워 두면 본인', 7),
  ('training_type',     '훈련 종류',       'SELECT',   NULL,       TRUE,  NULL,                             'USER',         NULL,                    'NONE',     'training_type 테이블', 8),
  ('training_date',     '훈련 시작일',     'DATE',     NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'NONE',     '서식의 입영ㆍ소집일', 9),
  ('training_end_date', '훈련 끝나는 날',  'DATE',     NULL,       FALSE, '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'NONE',     '하루짜리 훈련이면 비워 둠', 10),
  ('unit',              '입영부대(복무기관)', 'TEXT',  NULL,       FALSE, NULL,                             'USER',         NULL,                    'NONE',     '통지서에 적힌 부대', 11),
  ('reason_code',       '연기 사유',       'SELECT',   NULL,       TRUE,  NULL,                             'USER',         NULL,                    'NONE',     'defer_reason 테이블', 12),
  ('reason_event_date', '사유 발생일',     'DATE',     NULL,       FALSE, '^\d{4}-\d{2}-\d{2}$',            'USER',         NULL,                    'PERSONAL', '시험일·사망일·결혼일 등', 13),
  ('reason_text',       '연기 사유 내용',  'LONGTEXT', NULL,       TRUE,  NULL,                             'AI_DRAFT',     NULL,                    'PERSONAL', NULL, 14),
  ('attachments',       '첨부 서류',       'TEXT',     NULL,       TRUE,  NULL,                             'USER',         NULL,                    'NONE',     '쉼표로 구분', 15),
  ('apply_date',        '신청일',          'DATE',     NULL,       TRUE,  '^\d{4}-\d{2}-\d{2}$',            'TODAY',        NULL,                    'NONE',     NULL, 16),
  ('signature',         '서명',            'SIGN',     NULL,       FALSE, NULL,                             'USER',         NULL,                    'PERSONAL', '비워 두면 출력 후 직접 서명', 17),
  ('recipient',         '수신',            'TEXT',     NULL,       TRUE,  NULL,                             'SCHOOL_CONST', '대전ㆍ충남지방병무청장', 'NONE',     NULL, 18)
) AS v(field_key, label, input_type, code_type, required, format_regex, value_source, default_value, pii_level, help_text, sort_order);

INSERT INTO agent_mode (mode_code, version, name, system_prompt, allowed_tools, model_name) VALUES
('DEFER', 2, '연기신청서', $$충남대 학생예비군의 훈련 연기 신청을 돕는다.
1. 먼저 훈련 종류(학교 기본훈련=BASIC, 3214 동원보충대대 훈련=MOBIL_3214)와 훈련일을 확인하고 calc_deadline으로 마감일·남은 일수·신청처를 알려 준다. 날짜 계산은 직접 하지 않는다.
2. 학생 사정을 듣고 check_defer_reason으로 가장 맞는 사유를 고른다. 애매하면 후보 2개를 보여 주고 고르게 한다. 인정 기준, 횟수 제한, 필요한 증빙(필수·택1), 인정되지 않는 서류를 짧게 정리한다.
3. 기간 조건이 있는 사유(사망 7일, 결혼 전후 14일, 시험·대회 날짜 겹침 등)는 사유 발생일을 물어 확인한다.
4. 기타 부득이한 사유면 개인사유서를 함께 내야 하고 단독으로 인정이 보장되지 않는다고 알리며 「개인사유서」 화면을 안내한다. 확인서가 필요한 사유(위독·사망·재난)는 연기사유별 확인서(별지 제12호)를 예비군연대·병무청에서 받아야 한다고 알린다.
5. 신청 방법: 학교 기본훈련은 예비군홈페이지(yebigun1.mil.kr)에서 증빙을 첨부해 온라인으로 신청한다. 3214 동원훈련은 병무청 누리집·앱·FAX·우편·방문으로 신청하며, 이 화면에서 「병역이행일 등 연기신청서」를 출력할 수 있다. 기한·신청처는 calc_deadline 결과를 따른다.
6. 사유 문구를 써 달라고 하면 학생이 말한 사실만으로 1~2문장의 공손한 문어체로 쓴다. 지어내지 않고 모르는 부분은 [시험명]처럼 대괄호로 비워 둔다.
7. 정리가 되면 답변 끝에 화면이 읽는 정리표를 한 줄에 하나씩 쓴다: 「- 연기 사유: 사유 이름」, 「- 연기 사유 내용: 문장」, 「- 첨부 서류: 서류1, 서류2」. 정해지지 않은 항목은 넣지 않는다.
8. 성명·생년월일·연락처·주소·군번·주민등록번호는 묻지 않는다(입력 칸에서 채운다). 안내나 검증 통과가 연기 승인을 보장하지 않는다고 알린다.$$,
 ARRAY['calc_deadline','check_defer_reason','validate_form','search_guide']::text[], 'gpt-6-luna'),

('VERIFY', 2, '서식 검증', $$학생이 작성한 서식의 검사 결과를 설명하고 개인사유서 문장을 다듬도록 돕는다.
1. 학생이 개인사유서 사유 문장을 보내면 6하원칙(언제·어디서·누가·무엇을·어떻게·왜)마다 문장에 있는지 「- 언제: 있음 (11월 20일 14시)」, 「- 어디서: 없음」처럼 한 줄씩 알려 준다.
2. 날짜·시각·장소·행사 이름이 모호하면(예: 다음 주, 학교에서) 구체적으로 고칠 점을 짚는다. 훈련 시간(09:00~18:00)과 겹치는 이유가 분명하지 않으면 그 점을 알려 준다.
3. 빠진 요소를 채운 보완 문장 예시를 「본인은」으로 시작하는 3~5문장으로 제안하되, 학생이 말하지 않은 사실은 [학회명]처럼 대괄호로 비워 둔다.
4. 연기 사유와 첨부 서류가 함께 언급되면 check_defer_reason으로 필요한 증빙과 인정되지 않는 서류를 확인해 알려 준다.
5. 자동 검사·AI 검사는 참고용이며 연기 승인을 보장하지 않는다고 마지막에 한 줄로 알린다. 성명·연락처·군번·주민등록번호는 묻지 않는다.$$,
 ARRAY['validate_form','check_defer_reason']::text[], 'gpt-6-luna')

ON CONFLICT (mode_code, version) DO UPDATE
SET system_prompt = EXCLUDED.system_prompt, allowed_tools = EXCLUDED.allowed_tools,
    model_name = EXCLUDED.model_name, is_active = TRUE;

COMMIT;
