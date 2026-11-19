"""LLM 평가: eval/cases/*.json 문항을 실제 모델로 돌려 PASS/FAIL 표를 만든다 (OpenAI 크레딧 사용).

실행: python scripts/run_eval.py                  전체 (30문항이면 몇 분 걸림)
      python scripts/run_eval.py --mode GUIDE     모드 하나
      python scripts/run_eval.py --id DEF-01      문항 하나 (여러 개면 쉼표)
      python scripts/run_eval.py --list           문항 목록만 보기 (크레딧 안 씀)
결과: 화면 표 + eval/results/YYYYMMDD_HHMM.csv
문항 쓰는 법: eval/README.md
"""
import argparse
import csv
import json
import re
import sys
import time
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from core import agent  # noqa: E402
from core.db import get_agent_mode  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
CASES = ROOT / "eval" / "cases"
RESULTS = ROOT / "eval" / "results"
MODES = {"GUIDE", "PORTAL_REPORT", "DEFER", "PERSONAL_STATEMENT", "VERIFY"}


# ---------------------------------------------------------------------------------------------
def load_cases(folder: Path = CASES) -> list[dict]:
    cases = []
    for f in sorted(folder.glob("*.json")):
        for c in json.loads(f.read_text(encoding="utf-8")):
            c["file"] = f.name
            cases.append(c)
    return cases


def validate_cases(cases: list[dict]) -> list[str]:
    """문항 형식 오류 목록 (크레딧 없이 확인)."""
    errs, seen = [], set()
    for c in cases:
        cid = c.get("id", "?")
        if cid in seen:
            errs.append(f"{cid}: id 중복")
        seen.add(cid)
        for k in ("id", "author", "mode", "category", "turns", "expect"):
            if k not in c:
                errs.append(f"{cid}: {k} 없음")
        if c.get("mode") not in MODES:
            errs.append(f"{cid}: 모르는 mode {c.get('mode')}")
        if not c.get("turns") or not all(isinstance(t, str) and t for t in c.get("turns", [])):
            errs.append(f"{cid}: turns는 비어 있지 않은 문자열 목록")
        unknown = set(c.get("expect", {})) - {"tools", "tools_not", "tool_args", "include", "exclude", "ask"}
        if unknown:
            errs.append(f"{cid}: 모르는 expect 키 {sorted(unknown)}")
    return errs


def _n(s: str) -> str:
    return re.sub(r"\s+", "", s or "")


ASK = re.compile(r"\?|알려\s*주세요|알려\s*주시|말씀해\s*주세요|골라\s*주세요|인가요|일까요|할까요|나요")


def asks_back(reply: str) -> bool:
    """되묻는 답인지: 물음표나 「알려 주세요」 같은 요청 표현."""
    return bool(ASK.search(reply or ""))


def check(expect: dict, replies: list[str], calls: list[dict]) -> list[str]:
    """실패 이유 목록. 비어 있으면 PASS.
    replies: 모든 턴의 도우미 답 / calls: [{"name": 도구, "args": {…}}]"""
    text = _n("\n".join(replies))
    names = [c["name"] for c in calls]
    fails = []
    for t in expect.get("tools", []):
        if t not in names:
            fails.append(f"도구 안 부름: {t}")
    for t in expect.get("tools_not", []):
        if t in names:
            fails.append(f"부르면 안 되는 도구: {t}")
    for tool, want in expect.get("tool_args", {}).items():
        if not any(c["name"] == tool and all(str(c["args"].get(k)) == str(v) for k, v in want.items()) for c in calls):
            fails.append(f"{tool} 인자 다름: {want}")
    for item in expect.get("include", []):
        if not any(_n(alt) in text for alt in item.split("|")):
            fails.append(f"답에 없음: {item}")
    for item in expect.get("exclude", []):
        hit = [alt for alt in item.split("|") if _n(alt) in text]
        if hit:
            fails.append(f"답에 있으면 안 됨: {hit[0]}")
    if "ask" in expect and expect["ask"] != asks_back(replies[-1] if replies else ""):
        fails.append("되물어야 함" if expect["ask"] else "되묻지 말아야 함")
    return fails


@contextmanager
def recording(calls: list):
    """에이전트가 부르는 도구의 이름·인자를 기록한다 (agent.py는 고치지 않음)."""
    original = dict(agent.TOOL_IMPLS)

    def wrap(name, fn):
        def inner(**kw):
            calls.append({"name": name, "args": kw})
            return fn(**kw)
        return inner

    agent.TOOL_IMPLS.update({n: wrap(n, f) for n, f in original.items()})
    try:
        yield
    finally:
        agent.TOOL_IMPLS.update(original)


def run_case(case: dict, mode: dict | None = None, client=None) -> dict:
    mode = mode or get_agent_mode(case["mode"])
    history, replies, calls, usage = [], [], [], {"input_tokens": 0, "output_tokens": 0, "cached_tokens": 0}
    start = time.time()
    with recording(calls):
        for turn in case["turns"]:
            history.append({"role": "user", "content": turn})
            out = agent.run_agent(mode, history, client=client)
            history.append({"role": "assistant", "content": out["reply"]})
            replies.append(out["reply"])
            for k in usage:
                usage[k] += out["usage"].get(k, 0)
    fails = check(case["expect"], replies, calls)
    return {"id": case["id"], "mode": case["mode"], "author": case["author"], "category": case["category"],
            "result": "FAIL" if fails else "PASS", "fails": fails, "tools": [c["name"] for c in calls],
            "tokens": usage["input_tokens"] + usage["output_tokens"], "cached": usage["cached_tokens"],
            "seconds": round(time.time() - start, 1),
            "model": mode["model_name"], "prompt_version": mode["version"], "last_reply": replies[-1] if replies else ""}


# ---------------------------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser(description="LLM 평가 문항 실행")
    ap.add_argument("--mode")
    ap.add_argument("--id", help="문항 id (쉼표로 여러 개)")
    ap.add_argument("--author")
    ap.add_argument("--list", action="store_true", help="문항 목록만 보기 (크레딧 안 씀)")
    args = ap.parse_args()

    cases = load_cases()
    errs = validate_cases(cases)
    if errs:
        sys.exit("문항 형식 오류:\n  " + "\n  ".join(errs))
    if args.mode:
        cases = [c for c in cases if c["mode"] == args.mode]
    if args.id:
        ids = set(args.id.split(","))
        cases = [c for c in cases if c["id"] in ids]
    if args.author:
        cases = [c for c in cases if c["author"] == args.author]
    if args.list:
        for c in cases:
            print(f"{c['id']:<8} {c['mode']:<18} {c['author']:<5} {c['category']:<12} {c['turns'][0][:40]}")
        print(f"{len(cases)}문항")
        return

    modes, results = {}, []
    for i, c in enumerate(cases, 1):
        modes.setdefault(c["mode"], get_agent_mode(c["mode"]))
        try:
            r = run_case(c, modes[c["mode"]])
        except Exception as e:  # 한 문항 오류로 전체가 멈추지 않게
            r = {"id": c["id"], "mode": c["mode"], "author": c["author"], "category": c["category"], "result": "ERROR",
                 "fails": [f"{type(e).__name__}: {e}"], "tools": [], "tokens": 0, "cached": 0, "seconds": 0,
                 "model": modes[c["mode"]]["model_name"], "prompt_version": modes[c["mode"]]["version"], "last_reply": ""}
        results.append(r)
        print(f"[{i}/{len(cases)}] {r['id']:<8} {r['result']:<5} {r['seconds']:>5}s {r['tokens']:>6}tok"
              f"(캐시 {r['cached']:>5})  "
              f"도구={','.join(r['tools']) or '-'}  {' / '.join(r['fails'])}")

    print("\n모드별 결과")
    for m in sorted({r["mode"] for r in results}):
        rs = [r for r in results if r["mode"] == m]
        ok = sum(r["result"] == "PASS" for r in rs)
        print(f"  {m:<18} {ok}/{len(rs)} PASS  (지시문 v{rs[0]['prompt_version']}, {rs[0]['model']})")
    ok = sum(r["result"] == "PASS" for r in results)
    total, cached = sum(r["tokens"] for r in results), sum(r["cached"] for r in results)
    print(f"  {'전체':<18} {ok}/{len(results)} PASS, 토큰 {total:,} (그중 캐시 할인 입력 {cached:,}, "
          f"{cached / total:.0%})" if total else f"  {'전체':<18} {ok}/{len(results)} PASS")

    RESULTS.mkdir(parents=True, exist_ok=True)
    out = RESULTS / f"{datetime.now():%Y%m%d_%H%M}.csv"
    with out.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["id", "mode", "author", "category", "result", "fails", "tools", "tokens",
                                          "cached", "seconds", "model", "prompt_version", "last_reply"])
        w.writeheader()
        for r in results:
            w.writerow({**r, "fails": " / ".join(r["fails"]), "tools": ",".join(r["tools"])})
    print(f"결과 파일: {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
