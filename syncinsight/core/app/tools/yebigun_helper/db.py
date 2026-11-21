"""DB 연결 도우미."""
from contextlib import contextmanager
import psycopg
from psycopg.rows import dict_row
from .config import DATABASE_URL


@contextmanager
def get_conn():
    if not DATABASE_URL:
        raise RuntimeError("DATABASE_URL 환경변수가 없습니다. syncinsight/core/.env 또는 환경변수로 넣어 주세요 (ENV.template.md).")
    # DB가 꺼져 있거나 주소가 틀리면 하염없이 기다리지 말고 10초 뒤 오류를 낸다
    with psycopg.connect(DATABASE_URL, row_factory=dict_row, connect_timeout=10) as conn:
        yield conn


def get_agent_mode(mode_code: str) -> dict:
    """agent_mode 테이블에서 사용 중인 최신 버전 한 행을 가져온다."""
    with get_conn() as conn:
        row = conn.execute(
            """SELECT mode_code, version, name, system_prompt, allowed_tools, model_name
               FROM agent_mode WHERE mode_code = %s AND is_active
               ORDER BY version DESC LIMIT 1""",
            (mode_code,),
        ).fetchone()
    if row is None:
        raise ValueError(f"알 수 없는 모드: {mode_code}")
    return row
