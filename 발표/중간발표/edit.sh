#!/bin/sh
# 글 바로 고치기 — 고치기 서버를 켜고 크롬으로 발표를 연다. 끄기: 이 창에서 Ctrl+C
#   sh 발표/중간발표/edit.sh
# 화면에서 E(또는 '✎ 글 고치기')를 누르고 글을 눌러 고친 뒤 Enter → src 원본에 저장되고 중간발표.html · 대본.md 가 다시 만들어진다.
set -e
cd "$(dirname "$0")"
URL='http://127.0.0.1:8742/%EC%A4%91%EA%B0%84%EB%B0%9C%ED%91%9C.html?edit'
ping() { curl -s --max-time 1 http://127.0.0.1:8742/__edit/ping 2>/dev/null | grep -q midterm-edit; }
open_page() {
  [ -n "$NO_OPEN" ] && return 0   # 시험할 때만: 브라우저를 열지 않는다
  open -a "Google Chrome" "$URL" 2>/dev/null || open "$URL"
}
if ping; then echo "고치기 서버가 이미 켜져 있어요 — 화면만 엽니다"; open_page; exit 0; fi
node tools/edit-server.mjs &
PID=$!
trap 'kill $PID 2>/dev/null' INT TERM EXIT
i=0
until ping; do
  i=$((i + 1))
  if [ $i -gt 50 ] || ! kill -0 $PID 2>/dev/null; then echo "고치기 서버가 안 켜졌어요"; exit 1; fi
  sleep 0.1
done
open_page
wait $PID
