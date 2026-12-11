#!/bin/sh
# 조각(src/)을 이어 붙여 발표 페이지 한 장(중간발표.html)을 만들고, 대본.md 를 다시 뽑는다
#   sh 발표/중간발표/build.sh
# 순서: 머리 → 스타일 → 본편(3-plain) → 질문 답변(4-qa) → 스크립트(그림 · 음악 · 넘기기)
set -e
cd "$(dirname "$0")"
{
cat src/0-head.html
printf '<style>\n'; cat src/1-core.css src/2-slides.css; printf '</style>\n<div id="view"><div id="stage">\n'
cat src/3-plain.html src/4-qa.html
printf '</div></div>\n<script>\n'; cat src/7-build.js src/8-music.js src/6-app.js; printf '</script>\n'
} > 중간발표.html
tmp="${TMPDIR:-/tmp}/midterm-check-$$.js"
cat src/7-build.js src/8-music.js src/6-app.js > "$tmp"
node --check "$tmp" && rm -f "$tmp" && echo "문법 OK"
node tools/export-script.mjs
