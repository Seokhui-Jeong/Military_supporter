"""라우터 묶음 확인: 9개 API가 prefix /tools/yebigun-helper 아래에 그대로 있고, 예전 /api 경로는 없다.
(경로 목록은 OpenAPI 문서에서 읽는다. FastAPI 버전에 따라 app.routes 모양이 달라서)"""
from fastapi import FastAPI

from app.main import app
from app.tools.yebigun_helper import router

EXPECTED = {
    ("POST", "/tools/yebigun-helper/chat"),
    ("GET", "/tools/yebigun-helper/codes/{code_type}"),
    ("GET", "/tools/yebigun-helper/forms/{form_code}/fields"),
    ("POST", "/tools/yebigun-helper/forms/{form_code}/validate"),
    ("GET", "/tools/yebigun-helper/training-types"),
    ("GET", "/tools/yebigun-helper/defer-reasons"),
    ("GET", "/tools/yebigun-helper/deadline"),
    ("GET", "/tools/yebigun-helper/schedule"),
    ("GET", "/tools/yebigun-helper/schedule/departments"),
}


def routes(target: FastAPI) -> set[tuple[str, str]]:
    return {(m.upper(), p) for p, ops in target.openapi()["paths"].items() for m in ops}


def test_nine_apis_under_one_prefix():
    assert EXPECTED <= routes(app)
    assert ("GET", "/tools/yebigun-helper/health") in routes(app)


def test_no_old_api_paths():
    assert not any(p.startswith("/api") for _, p in routes(app))


def test_platform_main_needs_one_line():
    # 싱크인사이트 병합: 플랫폼 main.py가 app.include_router(router) 한 줄로 붙인다
    platform = FastAPI()
    platform.include_router(router)
    assert EXPECTED <= routes(platform)
