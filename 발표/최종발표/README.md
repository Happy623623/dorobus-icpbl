# 최종 발표 (10분, 시연 포함)

- 공개본(슬라이드, PowerPoint · PDF로 내려받기): https://claude.ai/artifact/N28Z1x6pHWhEzb1hccCbeM
- 이 폴더의 `project/`는 그 슬라이드의 원본 사본이다(장마다 `slides/<id>.html`, 공통 모양 `deck.css`, 차례 `deck.json`). 장마다 끝의 `<aside>`가 말할 것과 시간이다.
- 계획 · 근거 논문 서지: `기획/34-최종-발표.md`. DB 장의 원본: `db/schema.sql` · `db/ER.md`.

## 그림 (12/7)
- `그림/`: 발표에 쓴 게임 장면. 앱 화면을 그대로 찍지 않고, 화면 위 판(체력 막대 · 채팅 · 지도 · 이름표)을 숨기고 카메라를 잡아 다시 그린 것이다. `cut-*`는 배경이 투명한 오려낸 그림, `ui-*`는 화면 판만 잘라 낸 것, `logo-a.png`는 붓글씨 제목.
- 다시 그리기: `tools/render.mjs`(+ `page-helpers.js`)를 `/opt/homebrew/bin/node`로 실행한다(크롬 창 없이, 프로젝트의 `tests/e2e/cdp.mjs` 사용). 이름을 주면 그 그림만 다시 그린다. 원래 출력 폴더는 세션 임시 폴더이니 경로를 고쳐 쓴다.
- 슬라이드의 그림 주소(`/_blob/…`)는 공개본에 올린 파일이다. 이 폴더의 그림과 내용이 같다.
