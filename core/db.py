"""DB 연결 도우미."""
from contextlib import contextmanager
import psycopg
from psycopg.rows import dict_row
from core.config import DATABASE_URL


@contextmanager
def get_conn():
    with psycopg.connect(DATABASE_URL, row_factory=dict_row) as conn:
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
