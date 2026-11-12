-- =====================================================================
-- 학생예비군 도우미 DB 스키마 v0.1  (CNU T1 · 2026-11-05)
-- PostgreSQL 16 + pgvector + pg_trgm
-- LLM: OpenAI gpt-6-luna (개인사유서 모드는 gpt-6.1-terra). 모델 정보는 agent_mode 테이블에만 둠
-- 임베딩: bge-m3 (1024차원)
--
-- 설계 원칙
--  1) 학생 개인정보(성명·생년월일·연락처·군번·입대/전역일·서식 입력값)는 DB에 저장하지 않는다.
--     → 브라우저 저장소에만 둔다 (NFR-01·02). DB에는 코드·규칙·서식 정의·공지·일정만 둔다.
--  2) 다른 대학 확장을 위해 학교별 데이터는 school_id로 나눈다 (NFR-11).
--  3) 규정·검증 규칙·서식·프롬프트는 코드가 아니라 데이터로 관리한다 (NFR-09).
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ---------------------------------------------------------------------
-- A. 기관
-- ---------------------------------------------------------------------
CREATE TABLE school (
    school_id        SMALLSERIAL PRIMARY KEY,
    school_code      VARCHAR(20)  NOT NULL UNIQUE,          -- 'CNU'
    name             VARCHAR(100) NOT NULL,                 -- '충남대학교'
    reserve_unit     VARCHAR(100) NOT NULL,                 -- '충남대학교 예비군연대'
    contact_phone    VARCHAR(30),
    portal_menu_path TEXT,                                  -- 포털 예비군신고 메뉴 경로
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
COMMENT ON TABLE school IS '서비스 대상 학교. 다른 대학 확장 시 행 추가';

-- ---------------------------------------------------------------------
-- B. 포털 예비군신고 코드 (드롭박스)  — FR-RG-01·02, DR-01
-- ---------------------------------------------------------------------
CREATE TABLE portal_code (
    code_id          SERIAL PRIMARY KEY,
    school_id        SMALLINT     NOT NULL REFERENCES school(school_id),
    code_type        VARCHAR(20)  NOT NULL
                     CHECK (code_type IN ('BRANCH','RANK','RESERVE_TYPE','DISCHARGE_TYPE','MOS','CORPS')),
    code             VARCHAR(40)  NOT NULL,                 -- 포털 값 (예: AML110.30)
    label            VARCHAR(100) NOT NULL,                 -- 화면 표시명 (예: 공군)
    service          VARCHAR(10)  CHECK (service IN ('육군','해군','공군')),   -- 군 (BRANCH·MOS·CORPS)
    rank_group       VARCHAR(10)  CHECK (rank_group IN ('병사','부사관','장교')), -- 신분 (RANK·MOS)
    sub_label        VARCHAR(50),                           -- 군별 세부 구분 (전경·공익·해병 등)
    linked_corps     VARCHAR(50),                           -- MOS: 데이터상 연결 병과 (참고용)
    detail_class     VARCHAR(50),                           -- MOS: 세부분류 (육군 병사)
    mos_number       VARCHAR(20),                           -- MOS: 괄호 속 특기번호 (예: 1111)
    sort_order       INTEGER      NOT NULL DEFAULT 0,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    UNIQUE (school_id, code_type, code)
);
COMMENT ON TABLE portal_code IS '포털 예비군신고 화면의 드롭박스 선택지. 원본: 예비군정보 드롭박스.json';
CREATE INDEX idx_portal_code_lookup ON portal_code (school_id, code_type, service, rank_group);
CREATE INDEX idx_portal_code_label_trgm ON portal_code USING gin (label gin_trgm_ops);   -- 주특기 유사 검색

CREATE TABLE portal_code_alias (
    alias_id         SERIAL PRIMARY KEY,
    code_id          INTEGER      NOT NULL REFERENCES portal_code(code_id) ON DELETE CASCADE,
    alias            VARCHAR(100) NOT NULL,                 -- 학생이 쓰는 표현 (예: '항공기 정비', '전산병')
    UNIQUE (code_id, alias)
);
COMMENT ON TABLE portal_code_alias IS '주특기·병과 별칭. find_military_code 도구의 검색 정확도 보완';
CREATE INDEX idx_portal_code_alias_trgm ON portal_code_alias USING gin (alias gin_trgm_ops);

-- ---------------------------------------------------------------------
-- C. 서식 정의  — FR-RG·DF·PS, DR-03
-- ---------------------------------------------------------------------
CREATE TABLE form_template (
    form_id          SERIAL PRIMARY KEY,
    school_id        SMALLINT     REFERENCES school(school_id),   -- NULL = 전국 공통 서식
    form_code        VARCHAR(40)  NOT NULL,
    name             VARCHAR(100) NOT NULL,
    legal_basis      VARCHAR(200),                          -- 예: 별표 8 서식
    output_type      VARCHAR(10)  NOT NULL CHECK (output_type IN ('PDF','PORTAL')),
    page_size        VARCHAR(10)  DEFAULT 'A4',
    template_file    TEXT,                                  -- PDF 바탕 파일 경로
    status           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE'
                     CHECK (status IN ('ACTIVE','PENDING_SOURCE','RETIRED')),   -- PENDING_SOURCE = 공식 서식 확보 전
    version          INTEGER      NOT NULL DEFAULT 1,
    UNIQUE (form_code, version)
);
COMMENT ON TABLE form_template IS '도우미가 만드는 서식: 개인사유서, 연기원서, 연기사유별 확인서, 포털 예비군신고';

CREATE TABLE form_field (
    field_id         SERIAL PRIMARY KEY,
    form_id          INTEGER      NOT NULL REFERENCES form_template(form_id) ON DELETE CASCADE,
    field_key        VARCHAR(40)  NOT NULL,                 -- 예: name, birth_date, mil_number
    label            VARCHAR(60)  NOT NULL,
    input_type       VARCHAR(10)  NOT NULL CHECK (input_type IN ('TEXT','LONGTEXT','DATE','SELECT','SIGN')),
    code_type        VARCHAR(20),                           -- SELECT일 때 portal_code.code_type
    depends_on       VARCHAR(40),                           -- 연동 선택 (예: MOS는 BRANCH·RANK에 따라)
    required         BOOLEAN      NOT NULL DEFAULT TRUE,
    format_regex     TEXT,
    value_source     VARCHAR(15)  NOT NULL DEFAULT 'USER'
                     CHECK (value_source IN ('USER','TODAY','SCHOOL_CONST','AI_DRAFT')),
    default_value    TEXT,
    pii_level        VARCHAR(10)  NOT NULL DEFAULT 'NONE' CHECK (pii_level IN ('NONE','PERSONAL','SENSITIVE')),
    layout           JSONB,                                 -- PDF: {page,x,y,w,h,font_size} / PORTAL: {selector}
    help_text        TEXT,
    sort_order       INTEGER      NOT NULL DEFAULT 0,
    UNIQUE (form_id, field_key)
);
COMMENT ON TABLE form_field IS '서식 항목 정의. 값 자체는 저장하지 않음 (브라우저에만 저장)';
COMMENT ON COLUMN form_field.pii_level IS 'PERSONAL/SENSITIVE 항목은 서버 로그·DB에 남기지 않음';

-- ---------------------------------------------------------------------
-- D. 훈련 유형·연기 규칙  — FR-DF-01·02, FR-VF-04·05, DR-02
-- ---------------------------------------------------------------------
CREATE TABLE training_type (
    training_type    VARCHAR(20)  PRIMARY KEY,              -- BASIC, MOBIL_3214
    name             VARCHAR(50)  NOT NULL,
    handler_org      VARCHAR(100) NOT NULL,                 -- 연기 처리 기관
    apply_channel    VARCHAR(200) NOT NULL,                 -- 신청 경로
    deadline_days    SMALLINT     NOT NULL,                 -- 훈련일 N일 전까지
    late_rule        TEXT,                                  -- 마감 후 처리 안내
    source_ref       TEXT
);

CREATE TABLE defer_reason (
    reason_id        SERIAL PRIMARY KEY,
    reason_code      VARCHAR(30)  NOT NULL UNIQUE,
    name             VARCHAR(60)  NOT NULL,
    criteria         TEXT         NOT NULL,                 -- 인정 기준
    limit_note       TEXT,                                  -- 횟수 제한 (예: 편성기간 중 2회)
    time_window      JSONB,                                 -- 기간 조건 (예: {"anchor":"death_date","days_after":7})
    needs_personal_statement BOOLEAN NOT NULL DEFAULT FALSE,
    needs_confirmation_form  BOOLEAN NOT NULL DEFAULT FALSE, -- 별지 제12호 확인서
    source_ref       TEXT         NOT NULL,
    verified         BOOLEAN      NOT NULL DEFAULT FALSE,   -- 공식 출처로 검증했는지
    sort_order       INTEGER      NOT NULL DEFAULT 0
);
COMMENT ON TABLE defer_reason IS '연기 사유별 인정 기준. 출처: 연기 처리 기준 별표(2026. 1. 15. 개정)';

CREATE TABLE evidence_doc (
    evidence_id      SERIAL PRIMARY KEY,
    name             VARCHAR(80)  NOT NULL UNIQUE,          -- 진단서, 수험표, 소견서 ...
    description      TEXT
);

CREATE TABLE defer_reason_evidence (
    reason_id        INTEGER      NOT NULL REFERENCES defer_reason(reason_id) ON DELETE CASCADE,
    evidence_id      INTEGER      NOT NULL REFERENCES evidence_doc(evidence_id),
    requirement      VARCHAR(15)  NOT NULL CHECK (requirement IN ('REQUIRED','ONE_OF','OPTIONAL','NOT_ACCEPTED')),
    one_of_group     SMALLINT,                              -- ONE_OF 묶음 번호
    note             TEXT,
    PRIMARY KEY (reason_id, evidence_id)
);
COMMENT ON COLUMN defer_reason_evidence.requirement IS 'NOT_ACCEPTED = 인정되지 않는 서류 (예: 질병-소견서) → 검증 시 경고';

-- ---------------------------------------------------------------------
-- E. 검증 규칙  — FR-VF-02~07, DR-04
-- ---------------------------------------------------------------------
CREATE TABLE validation_rule (
    rule_id          SERIAL PRIMARY KEY,
    rule_code        VARCHAR(30)  NOT NULL UNIQUE,          -- 예: VR-PS-REQ-01
    form_id          INTEGER      REFERENCES form_template(form_id) ON DELETE CASCADE,  -- NULL = 모든 서식
    check_type       VARCHAR(15)  NOT NULL
                     CHECK (check_type IN ('REQUIRED','FORMAT','DATE_LOGIC','DEADLINE','EVIDENCE','AI_6W')),
    target_fields    TEXT[]       NOT NULL,
    params           JSONB        NOT NULL DEFAULT '{}'::jsonb,
    severity         VARCHAR(10)  NOT NULL CHECK (severity IN ('ERROR','WARNING')),
    message          TEXT         NOT NULL,                 -- 학생에게 보일 문구
    fix_hint         TEXT,
    req_id           VARCHAR(20),                           -- 요구사항 추적 (FR-VF-02 등)
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE
);
COMMENT ON TABLE validation_rule IS '서식 검증 규칙. 검증 엔진(validate_form 도구)이 읽어 실행';

-- ---------------------------------------------------------------------
-- F. 지식베이스 (RAG)  — FR-CB-01~03, FR-GD
-- ---------------------------------------------------------------------
CREATE TABLE kb_document (
    doc_id           SERIAL PRIMARY KEY,
    school_id        SMALLINT     REFERENCES school(school_id),  -- NULL = 전국 공통 (길라잡이·법령)
    title            VARCHAR(200) NOT NULL,
    doc_type         VARCHAR(20)  NOT NULL
                     CHECK (doc_type IN ('TRAINING_NOTICE','REPORT_NOTICE','GUIDEBOOK','REGULATION','INPUT_GUIDE','FAQ','LEAFLET')),
    source_url       TEXT,
    source_file      TEXT,
    issued_date      DATE,
    valid_from       DATE,
    valid_to         DATE,                                  -- 지난 공지는 검색 순위 낮춤
    status           VARCHAR(10)  NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('DRAFT','ACTIVE','ARCHIVED')),
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE kb_chunk (
    chunk_id         BIGSERIAL PRIMARY KEY,
    doc_id           INTEGER      NOT NULL REFERENCES kb_document(doc_id) ON DELETE CASCADE,
    chunk_index      INTEGER      NOT NULL,
    section_title    VARCHAR(200),
    page_no          INTEGER,
    content          TEXT         NOT NULL,
    token_count      INTEGER,
    embedding        vector(1024) NOT NULL,                 -- bge-m3
    embed_model      VARCHAR(50)  NOT NULL DEFAULT 'bge-m3',
    metadata         JSONB        NOT NULL DEFAULT '{}'::jsonb,
    UNIQUE (doc_id, chunk_index)
);
CREATE INDEX idx_kb_chunk_embedding ON kb_chunk USING hnsw (embedding vector_cosine_ops);
CREATE INDEX idx_kb_chunk_content_trgm ON kb_chunk USING gin (content gin_trgm_ops);   -- 키워드 보조 검색

-- ---------------------------------------------------------------------
-- G. 학과·훈련 일정·장소  — FR-SC, FR-RG-05, DR-06~09
-- ---------------------------------------------------------------------
CREATE TABLE college (
    college_id       SERIAL PRIMARY KEY,
    school_id        SMALLINT     NOT NULL REFERENCES school(school_id),
    name             VARCHAR(60)  NOT NULL,
    UNIQUE (school_id, name)
);

CREATE TABLE department (
    dept_id          SERIAL PRIMARY KEY,
    college_id       INTEGER      NOT NULL REFERENCES college(college_id),
    name             VARCHAR(80)  NOT NULL,
    is_graduate      BOOLEAN      NOT NULL DEFAULT FALSE,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    UNIQUE (college_id, name, is_graduate)
);

CREATE TABLE department_alias (
    alias_id         SERIAL PRIMARY KEY,
    dept_id          INTEGER      NOT NULL REFERENCES department(dept_id) ON DELETE CASCADE,
    alias            VARCHAR(80)  NOT NULL,                 -- 예: '컴퓨터 융합합부'
    alias_type       VARCHAR(10)  NOT NULL CHECK (alias_type IN ('TYPO','OLD_NAME','MERGED','SHORT')),
    UNIQUE (dept_id, alias)
);
CREATE INDEX idx_department_alias_trgm ON department_alias USING gin (alias gin_trgm_ops);

CREATE TABLE training_place (
    place_id         SERIAL PRIMARY KEY,
    name             VARCHAR(100) NOT NULL,                 -- 동구 서구 예비군훈련장
    place_type       VARCHAR(10)  NOT NULL CHECK (place_type IN ('BASIC','MOBIL')),
    address          TEXT,
    lat              NUMERIC(9,6),
    lng              NUMERIC(9,6),
    valid_from       DATE,
    valid_to         DATE
);

CREATE TABLE notice (
    notice_id        SERIAL PRIMARY KEY,
    school_id        SMALLINT     NOT NULL REFERENCES school(school_id),
    title            VARCHAR(200) NOT NULL,
    posted_date      DATE,
    base_date        DATE,                                  -- 인원 현황 기준일
    source_url       TEXT,
    source_file      TEXT,
    parse_status     VARCHAR(12)  NOT NULL DEFAULT 'COLLECTED'
                     CHECK (parse_status IN ('COLLECTED','PARSED','IN_REVIEW','CONFIRMED','REJECTED')),
    doc_id           INTEGER      REFERENCES kb_document(doc_id),   -- 같은 공지를 RAG 문서로도 사용
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE training_session (
    session_id       SERIAL PRIMARY KEY,
    school_id        SMALLINT     NOT NULL REFERENCES school(school_id),
    notice_id        INTEGER      REFERENCES notice(notice_id),
    training_type    VARCHAR(20)  NOT NULL REFERENCES training_type(training_type),
    year             SMALLINT     NOT NULL,
    round_label      VARCHAR(20)  NOT NULL,                 -- 1차, 2차, 3차(고발차수), 3214, 전입 지연자
    train_date       DATE         NOT NULL,
    start_time       TIME         NOT NULL DEFAULT '09:00',
    end_time         TIME         NOT NULL DEFAULT '18:00',
    place_id         INTEGER      REFERENCES training_place(place_id),
    target_note      TEXT,                                  -- 예: 대학원생만, 1차 불참자만
    headcount        INTEGER,
    review_status    VARCHAR(10)  NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING','CONFIRMED')),
    UNIQUE (school_id, train_date, round_label)
);
COMMENT ON COLUMN training_session.review_status IS 'CONFIRMED만 학생에게 노출 (FR-SC-01 검수)';

CREATE TABLE training_session_dept (
    session_id       INTEGER      NOT NULL REFERENCES training_session(session_id) ON DELETE CASCADE,
    dept_id          INTEGER      NOT NULL REFERENCES department(dept_id),
    raw_dept_name    VARCHAR(100),                          -- 공지 원문 표기
    headcount        INTEGER,
    PRIMARY KEY (session_id, dept_id)
);

CREATE TABLE report_period (
    period_id        SERIAL PRIMARY KEY,
    school_id        SMALLINT     NOT NULL REFERENCES school(school_id),
    year             SMALLINT     NOT NULL,
    semester         SMALLINT     NOT NULL CHECK (semester IN (1,2)),
    target           VARCHAR(20)  NOT NULL CHECK (target IN ('복학','편입·신입')),
    start_date       DATE         NOT NULL,
    end_date         DATE         NOT NULL,
    notice_id        INTEGER      REFERENCES notice(notice_id),
    CHECK (start_date <= end_date)
);
COMMENT ON TABLE report_period IS '예비군 전입신고 기간 (FR-RG-05 D-day)';

CREATE TABLE bus_dispatch (                                   -- 선택 기능 (FR-SC-05)
    dispatch_id      SERIAL PRIMARY KEY,
    session_id       INTEGER      NOT NULL REFERENCES training_session(session_id) ON DELETE CASCADE,
    college_id       INTEGER      NOT NULL REFERENCES college(college_id),
    bus_no           VARCHAR(20),
    gather_time      TIME,
    gather_place     VARCHAR(100),
    lat              NUMERIC(9,6),
    lng              NUMERIC(9,6),
    source           TEXT,                                  -- 학생회 공지 출처
    registered_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- H. 에이전트 운영  — 단일 에이전트 + 화면별 모드
-- ---------------------------------------------------------------------
CREATE TABLE agent_mode (
    mode_code        VARCHAR(20)  NOT NULL,                 -- GUIDE, PORTAL_REPORT, DEFER, PERSONAL_STATEMENT, VERIFY
    version          INTEGER      NOT NULL DEFAULT 1,
    name             VARCHAR(50)  NOT NULL,
    system_prompt    TEXT         NOT NULL,
    allowed_tools    TEXT[]       NOT NULL,                 -- 이 모드에서 쓸 수 있는 도구
    model_name       VARCHAR(50)  NOT NULL DEFAULT 'gpt-6-luna',
    temperature      NUMERIC(3,2) NOT NULL DEFAULT 0.2,
    is_active        BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    PRIMARY KEY (mode_code, version)
);
COMMENT ON TABLE agent_mode IS '화면별 모드의 지시문·도구 목록. 모델 교체는 model_name만 바꿈';

CREATE TABLE eval_case (
    case_id          SERIAL PRIMARY KEY,
    mode_code        VARCHAR(20)  NOT NULL,
    category         VARCHAR(30)  NOT NULL,                 -- 주특기 찾기, 사유 분류, 6하원칙 초안, 문답
    input_text       TEXT         NOT NULL,                 -- 가짜 데이터만 사용
    expected         JSONB        NOT NULL,                 -- 기대 도구 호출·값·핵심 문구
    last_result      VARCHAR(10)  CHECK (last_result IN ('PASS','FAIL')),
    last_model       VARCHAR(50),
    last_run_at      TIMESTAMPTZ
);
COMMENT ON TABLE eval_case IS '모델·프롬프트 회귀 테스트 문항 (수용 기준 검증용)';

CREATE TABLE chat_log (                                       -- 선택: 품질 개선용, 개인정보 마스킹 후 30일 보관
    log_id           BIGSERIAL PRIMARY KEY,
    session_hash     CHAR(64)     NOT NULL,                 -- 브라우저 세션의 해시 (사용자 식별 불가)
    mode_code        VARCHAR(20)  NOT NULL,
    user_text_masked TEXT,                                  -- 이름·번호·날짜 등 마스킹
    tool_calls       JSONB,                                 -- 도구 이름과 마스킹된 인자
    retrieved_chunks BIGINT[],
    response_masked  TEXT,
    feedback         SMALLINT     CHECK (feedback IN (-1, 1)),
    model_name       VARCHAR(50),
    latency_ms       INTEGER,
    created_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    expires_at       TIMESTAMPTZ  NOT NULL DEFAULT now() + INTERVAL '30 days'
);
CREATE INDEX idx_chat_log_expires ON chat_log (expires_at);
COMMENT ON TABLE chat_log IS '개인정보 원문 저장 금지. 매일 expires_at 지난 행 삭제';
