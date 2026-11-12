"""환경변수 읽기. 값은 프로젝트 맨 위의 .env 파일에 둔다 (.env는 Git에 올리지 않음)."""
import os
from pathlib import Path
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env")

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://postgres:yebigun@localhost:5432/yebigun")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")          # openai 라이브러리가 자동으로 읽음
EMBED_MODEL = os.getenv("EMBED_MODEL", "BAAI/bge-m3")  # 1024차원, DB의 vector(1024)와 맞아야 함
EMBED_BACKEND = os.getenv("EMBED_BACKEND", "bge-m3")   # 테스트용으로만 'fake' 사용
SCHOOL_CODE = os.getenv("SCHOOL_CODE", "CNU")
DATA_RAW = ROOT / "data" / "raw"
