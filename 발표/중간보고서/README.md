# 중간보고서 (IC-PBL M유형)

학교 양식 `[양식]기업명-IC-PBL M유형_중간보고서_표지(과제명)-2026년.pptx` 의 표지는 그대로 두고,
양식의 레이아웃("1. 제목 및 내용 (기본)", "2. 중간 삽입 제목", "4. 최종 페이지")으로 본문 23장을 덧붙인다(멘토 피드백 6장 포함).

## 다시 만들기

양식 원본은 `양식/` 폴더에 있다(읽기만 한다).

맥 미니:
```bash
~/.venvs/doroland-pptx/bin/python tools/build-report.py
```

노트북(맥·윈도우 같음, 이 폴더에서):
```bash
git fetch origin && git checkout junwoo/two-year-journey && git pull
python -m pip install python-pptx Pillow lxml      # 윈도우는 python 대신 py 도 됨
python tools/build-report.py                        # → 도로-IC-PBL M유형_중간보고서_데베이야-2026년.pptx
python tools/build-report.py <다른 양식.pptx> -o <출력.pptx>
```

- 필요한 것: python-pptx, Pillow, lxml
- 그림 두 장(아이디어, DB 전체 구조)은 `../중간발표/도로랜드-중간발표.pptx` 에서 잘라 쓴다(`--deck` 로 바꿀 수 있음).
- 같은 입력이면 같은 파일이 나온다(zip 안 날짜 고정). 양식 파일은 읽기만 한다.
- 내용(문장·숫자)은 `tools/build-report.py` 의 `s_*` 함수 안에 있다. 고칠 때는 스크립트를 고치고 다시 만든다.
