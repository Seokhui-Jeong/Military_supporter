"""환경변수 읽기.

- 로컬: syncinsight/core/.env (Git에 올리지 않음, ENV.template.md 참고). 이미 설정된 환경변수가 있으면 그것이 우선이다.
- 싱크인사이트: 플랫폼이 환경변수로 넣어 준다 (DATABASE_URL, OPENAI_API_KEY).
"""
import os
from pathlib import Path

from dotenv import load_dotenv

PKG_DIR = Path(__file__).resolve().parent          # app/tools/yebigun_helper
CORE_DIR = PKG_DIR.parents[2]                       # syncinsight/core (로컬 실행 위치)
load_dotenv(CORE_DIR / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:yebigun@localhost:5432/yebigun")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")          # openai 라이브러리가 자동으로 읽음
EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-m3")  # 1024차원, DB의 vector(1024)와 맞아야 함
EMBED_BACKEND = os.getenv("EMBED_BACKEND", "bge-m3")   # 테스트용으로만 'fake' 사용
SCHOOL_CODE = os.getenv("SCHOOL_CODE", "CNU")
# 지식베이스 적재 대상 폴더 (적재 스크립트만 씀). 기본값은 저장소의 data/raw
DATA_RAW = Path(os.getenv("KB_DATA_DIR", str(CORE_DIR.parents[1] / "data" / "raw")))
