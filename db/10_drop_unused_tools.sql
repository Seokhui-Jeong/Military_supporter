-- 만들지 않기로 한 도구를 지시문의 허용 도구 목록에서 뺀다 (2026-11-19)
-- 서식 PDF 출력·업로드 서식 읽기는 브라우저에서 처리하므로 fill_form_pdf·extract_form_text는 없다.
-- 없는 도구는 core/agent.py가 어차피 걸러 내지만, 목록과 실제가 어긋나지 않게 정리한다.
-- 여러 번 실행해도 안전함
BEGIN;

UPDATE agent_mode
SET allowed_tools = array_remove(array_remove(allowed_tools, 'fill_form_pdf'), 'extract_form_text')
WHERE allowed_tools && ARRAY['fill_form_pdf', 'extract_form_text']::text[];

COMMIT;
