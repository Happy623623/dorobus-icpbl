"""이야기 선 검사 — 웹툰 원문을 거스르는 낱말과 원인 문장.

근거: 자료/웹툰-브리프-2026-10-19.md 6-2절(재개장 뒤 건드리면 안 되는 비밀·설정),
7-3절(쓰면 안 되는 표현), 프로토타입/SPEC.md 11절(이야기 선).

금지어 목록은 이 파일에만 둔다(생성 프롬프트·예시에 옮겨 적지 않는다 — 적으면 오히려 그 낱말을 부른다).
"""

from __future__ import annotations

import re

_HANGUL = "가-힣"
# 짧은 이름 뒤에 붙는 조사. '렌즈'·'리코더'처럼 다른 낱말 속 글자는 걸리지 않게 앞뒤를 본다.
_JOSA = "(?:이랑|에게|한테|께서|이|가|은|는|을|를|의|와|과|도|만|아|야|랑)?"


def _name(word: str) -> str:
    return rf"(?<![{_HANGUL}A-Za-z]){word}{_JOSA}(?![{_HANGUL}])"


def _phrase(text: str) -> str:
    return r"\s*".join(map(re.escape, text.split()))


# (정규식, 보여 줄 낱말, 이유)
FORBIDDEN = [
    (_phrase("일루아"), "일루아", "웹툰 비밀: 섬의 심장(브리프 6-2 #1)"),
    (r"ILLUA", "ILLUA", "웹툰 비밀: 연구실 화면(6-2 #9)"),
    (_phrase("원류민"), "원류민", "웹툰 비밀: 원류민(6-2 #6)"),
    (_name("노아"), "노아", "웹툰 비밀: 선대 인물(6-2 #7)"),
    (_name("루나"), "루나", "웹툰 비밀: 선대 인물(6-2 #7)"),
    (_name("렌"), "렌", "웹툰 비밀: 선대 인물(6-2 #7)"),
    (_phrase("환원"), "환원", "웹툰 비밀: 환원 시험(6-2 #1·#10)"),
    (_phrase("응축"), "응축", "웹툰 비밀: 일루아 응축(6-2 #1)"),
    (_phrase("큐브"), "큐브", "웹툰 비밀: 큐브(6-2 #11)"),
    (_phrase("이상 현상"), "이상 현상", "재개장 뒤엔 이상 현상이 없다(원문 L2131)"),
    (_phrase("범죄수사과"), "범죄수사과", "웹툰 설정: 범죄수사과(6-2 #19)"),
    (_phrase("가라앉"), "가라앉", "웹툰 비밀: 섬이 가라앉음(6-2 #2)"),
    (_phrase("옛 물길"), "옛 물길", "웹툰 비밀: 길을 아는 자만(6-2 #18)"),
    (_phrase("핏줄"), "핏줄", "웹툰 비밀: 제로·리코의 핏줄(6-2 #5)"),
    (_phrase("초대장"), "초대장", "초대장 발신인 비밀과 겹침(6-2 #5, 7-3)"),
    (_phrase("코덱스"), "코덱스", "인물: 코덱스의 정체·탓(SPEC 11)"),
    (_phrase("영업 종료"), "영업 종료", "원문 금지 문구(7-3)"),
    (r"X-404", "X-404", "웹툰 비밀: 연구실(6-2 #9)"),
    (_phrase("폭풍"), "폭풍", "날씨 재난은 일루아 약화와 묶여 있다(6-2)"),
    (_phrase("지진"), "지진", "재난 원인 금지(SPEC 11)"),
    (_phrase("번개"), "번개", "날씨 재난 금지(SPEC 11)"),
    (_phrase("토네이도"), "토네이도", "날씨 재난 금지(6-2)"),
    (_phrase("태풍"), "태풍", "날씨 재난 금지(6-2 취지)"),
    (_phrase("신입사원"), "신입사원", "아이에게 소속을 붙이지 않는다(7-2, SPEC 11)"),
    (_phrase("신입직원"), "신입직원", "아이에게 소속을 붙이지 않는다(7-3)"),
    (_name("자일로"), "자일로", "인물에게 새 대사를 주지 않는다 — 고장 글에 인물 이름을 쓰지 않는다(SPEC 11)"),
    (_name("제로"), "제로", "인물에게 새 대사를 주지 않는다(SPEC 11)"),
    (_name("리코"), "리코", "인물에게 새 대사를 주지 않는다(SPEC 11)"),
]
_FORBIDDEN_RE = [(re.compile(p), w, why) for p, w, why in FORBIDDEN]

# 원인 문장은 원문이 보여 주는 평범한 말로(브리프 6-2 끝, SPEC 11): "잘못 연결된 곳", "헐거워진", "바닷바람에 흔들려"
PLAIN_CAUSE = re.compile(r"잘못\s*연결|헐거워|바닷바람|(?:잘못|거꾸로)\s*들어")
# 누군가의 탓으로 만드는 말(코덱스 탓 금지의 취지)
BLAME = re.compile(r"일부러|누군가|범인|몰래|저주|(?<![가-힣])탓")
# 네이티 색: 빨강·보라 금지(붉은빛 = 불안정 경고, 브리프 6-2 #4)
NATIVE_BAD = re.compile(r"빨강|빨간|붉|보라|red|purple", re.I)


def scan_text(text: str) -> list:
    """글 하나에서 금지어를 찾는다 → [{'word', 'why', 'at'}]."""
    hits = []
    for rx, word, why in _FORBIDDEN_RE:
        for m in rx.finditer(text or ""):
            hits.append({"word": word, "why": why, "at": m.group(0)})
    return hits


def _strings(obj, path=""):
    if isinstance(obj, str):
        yield path, obj
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from _strings(v, f"{path}.{k}" if path else str(k))
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from _strings(v, f"{path}[{i}]")


def check_fault(fault: dict) -> dict:
    """고장 하나의 모든 글을 본다 → {'ok', 'hits', 'problems'}."""
    hits, problems = [], []
    for path, text in _strings({k: v for k, v in fault.items() if k not in ("schema", "source")}):
        for h in scan_text(text):
            hits.append({**h, "field": path})
    for h in hits:
        problems.append(f"{h['field']}에 '{h['at']}' — {h['why']}")

    cause = fault.get("cause", "") or ""
    if not PLAIN_CAUSE.search(cause):
        problems.append("원인 문장에 평범한 말('잘못 연결된 곳'·'헐거워진'·'바닷바람에 흔들려'·'잘못 들어갔어요')이 없어요")
    m = BLAME.search(cause)
    if m:
        problems.append(f"원인 문장이 누군가의 탓처럼 읽혀요('{m.group(0)}')")
    for i, n in enumerate(fault.get("native") or []):
        if isinstance(n, dict):
            for v in n.values():
                if isinstance(v, str) and NATIVE_BAD.search(v):
                    problems.append(f"native[{i}]에 빨강·보라 계열 색 — 네이티는 하늘·초록·노랑·흰색만")
    return {"ok": not problems, "hits": hits, "problems": problems}
