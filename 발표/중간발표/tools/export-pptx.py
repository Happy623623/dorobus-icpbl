#!/usr/bin/env python3
# 중간발표.html → 도로랜드-중간발표.pptx — 장마다 지금 화면을 그림 한 장으로 찍어 16:9에 꽉 채우고, 대본은 발표자 노트로, 버튼은 누르는 링크로
#   실행(저장소 맨 위에서): python3 -m venv ~/.venvs/doroland-pptx && ~/.venvs/doroland-pptx/bin/pip install playwright==1.64.0 python-pptx==1.0.2 && ~/.venvs/doroland-pptx/bin/python 발표/중간발표/tools/export-pptx.py
#   필요: Google Chrome(/Applications — Playwright가 channel="chrome"으로 그대로 씀, 브라우저를 따로 받지 않음) · 인터넷(구글 폰트) · 위 파이썬 패키지 둘
#   옵션: --url (기본: 이 폴더의 중간발표.html 을 file:// 로. 8742 서버 주소도 됨, ?edit 은 붙이지 않는다) · --scale (그림 배율, 기본 2 = 3840×2160)
#         --shots DIR (찍은 PNG 둘 곳, 기본은 임시 폴더 — 저장소에 넣지 않는다) · --out (기본: 발표/중간발표/도로랜드-중간발표.pptx)
# - 찍기: 무대 1920×1080, 무대 밖 도구(#hud 음악 켜기 · 대본 · 전체 대본 · 전체 화면, #nav ◀ ▶, 장 넘김 잎사귀 #wipe)는 숨긴다.
#   장마다 새로 열어(#sN) 글꼴(document.fonts.ready)과 들어오는 애니메이션이 끝난 뒤 찍는다. 끝이 있는 애니메이션은 끝 상태로,
#   계속 도는 것(불꽃 · 구름 · 깜빡임)은 같은 순간(FREEZE_MS)에 멈춰 찍어서 다시 뽑아도 같은 그림이 나온다.
# - 노트: 질문 답변 장은 '15초 답: …' 다음 줄에 대본. 시연 장은 대본 · ※ 준비 · [시연 순서] 시각 [탭] 할 말.
# - 링크(슬라이드쇼에서 클릭): 장 안의 <a href> · 더블클릭으로 여는 칸(data-open, 4장 관람차 줄) → 웹 주소, 질문 목록 칸(data-go) → 그 답 장, '↩ 질문 목록'(data-q-back) → 목록 장.
#   100% 투명한 채우기 사각형에 건다('채우기 없음'이면 파워포인트에서 테두리만 눌린다).
# - 글이 그림에 박히므로 발표장 PC에 글꼴 · 인터넷이 없어도 똑같이 보인다. 대신 글을 고친 뒤엔 이 스크립트를 다시 돌려야 한다.
import argparse
import io
import sys
import tempfile
from pathlib import Path

from lxml import etree
from PIL import Image
from playwright.sync_api import sync_playwright
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn
from pptx.util import Emu

HERE = Path(__file__).resolve().parent.parent              # 발표/중간발표
W, H = 1920, 1080                                          # 무대 크기
SLIDE_W, SLIDE_H = 12192000, 6858000                       # 파워포인트 16:9 기본(13.333 × 7.5 in)
PX = SLIDE_W / W                                           # 무대 1px = 6350 EMU
LIMIT = 30 * 1024 * 1024                                   # 팀에 보낼 파일 상한
SETTLE_MS = 3500                                           # 들어오는 애니메이션(가장 늦은 것 약 2.5초)이 끝날 때까지
FREEZE_MS = 11000                                          # 계속 도는 애니메이션을 멈출 순간 — 불꽃 4개가 다 보이고 전구 친구 눈이 떠 있을 때
FREEZE_AT = [['.er-dot', 3994]]                            # 따로 멈출 순간: ER 노란 길의 빛 점은 '성공 기록 → 전구' 선 한가운데(글자를 안 가림)
FONTS = ['Jua', 'Noto Sans KR', 'Fredoka', 'IBM Plex Mono']
HIDE_CSS = '#hud,#nav,#wipe,#notes,#all,#edToast{display:none!important}'

FONT_JS = """async () => {
  await document.fonts.ready;
  const by = {};
  document.fonts.forEach(f => { const k = f.family.replace(/["']/g, ''); (by[k] = by[k] || { loaded: 0, error: 0, other: 0 })[f.status === 'loaded' ? 'loaded' : f.status === 'error' ? 'error' : 'other']++; });
  return by;
}"""

# 끝이 있는 애니메이션은 끝 상태로, 계속 도는 것은 같은 순간에 멈춘다. 몇 개를 강제로 끝냈는지 돌려준다.
SETTLE_JS = """async ([freeze, at]) => {
  let finished = 0, frozen = 0;
  for (const a of document.getAnimations()) {
    const t = a.effect && a.effect.getComputedTiming();
    if (!t) continue;
    if (t.endTime === Infinity) {
      const el = a.effect.target, own = el && at.find(([sel]) => el.matches(sel));
      a.currentTime = own ? own[1] : freeze; a.pause(); frozen++;
    }
    else if (a.playState !== 'finished') { a.finish(); finished++; }
  }
  await document.fonts.ready;
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { finished, frozen };
}"""

# 장 정보: 이름 · 그림 설명 · 노트 줄 · 링크 자리(무대 px)
INFO_JS = """(n) => {
  const slides = [...document.querySelectorAll('#stage .slide')], sl = slides[n];
  const clean = s => s.replace(/\\s+/g, ' ').trim();
  const R = el => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  const st = document.querySelector('#stage').getBoundingClientRect();
  // 노트 한 줄 = [[글, 굵게], …] — <b>(버튼 이름 등) · 시각 · 탭은 굵게
  const runs = (node, bold = false, out = []) => {
    for (const ch of node.childNodes) {
      if (ch.nodeType === 3) out.push([ch.textContent, bold]);
      else if (ch.nodeType === 1) {
        if (ch.matches('span.tab')) out.push([` [탭 ${clean(ch.textContent)}] `, true]);
        else runs(ch, bold || ch.matches('b, strong'), out);
      }
    }
    return out;
  };
  const tidy = rs => {                       // 공백 한 칸으로 · 같은 굵기끼리 합치기
    const out = [];
    for (let [t, b] of rs) {
      t = t.replace(/\\s+/g, ' ');
      const prev = out[out.length - 1];
      if (!prev || / $/.test(prev[0])) t = t.replace(/^ /, '');
      if (!t) continue;
      if (prev && prev[1] === b) prev[0] += t; else out.push([t, b]);
    }
    if (out.length) out[out.length - 1][0] = out[out.length - 1][0].replace(/ $/, '');
    return out.filter(r => r[0]);
  };
  const notes = [];
  const qa = sl.querySelector('aside.qa');
  if (qa) notes.push(tidy([['15초 답: ', true], ...runs(qa)]));
  const note = sl.querySelector('aside.note');
  if (note) for (const el of note.children) {
    if (el.matches('ol.dsteps')) {
      notes.push([['[시연 순서]', true]]);
      for (const li of el.querySelectorAll(':scope > li')) {
        const c = li.cloneNode(true), t = c.querySelector('time');
        if (t) t.remove();
        notes.push(tidy([[t ? clean(t.textContent) + ' ' : '', true], ...runs(c)]));
      }
    } else if (el.matches('.cue')) notes.push(tidy([['※ ', false], ...runs(el)]));
    else notes.push(tidy(runs(el)));
  }
  for (let i = notes.length - 1; i >= 0; i--) if (!notes[i].length) notes.splice(i, 1);
  const qi = slides.findIndex(s => s.id === 's-qindex');
  const links = [];
  sl.querySelectorAll('a[href]').forEach(a => { if (!a.closest('aside')) links.push({ url: a.href, label: clean(a.textContent), rect: R(a) }); });
  sl.querySelectorAll('[data-open]').forEach(el => links.push({ url: el.dataset.open, label: '도로랜드 열기 · ' + clean((el.querySelector('.to em') || el).textContent), rect: R(el) }));
  sl.querySelectorAll('[data-go]').forEach(el => links.push({ to: +el.dataset.go, label: clean(el.querySelector('b') ? el.querySelector('b').textContent : el.textContent), rect: R(el) }));
  if (qi >= 0) sl.querySelectorAll('[data-q-back]').forEach(el => links.push({ to: qi, label: clean(el.textContent), rect: R(el) }));
  const h = sl.querySelector('h2, .logo, .end-t');
  const title = h ? clean(h.getAttribute('aria-label') || h.textContent) : sl.dataset.name;
  return { count: slides.length, id: sl.id, name: sl.dataset.name, on: sl.classList.contains('on'), title, notes, links,
           stage: [st.left, st.top, st.width, st.height] };
}"""


def shoot(url, scale, shots):
    """장마다 새로 열어 찍는다. [(장 정보, PNG 경로)] 를 돌려준다."""
    out = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        ctx = browser.new_context(viewport={'width': W, 'height': H}, device_scale_factor=scale, reduced_motion='no-preference')
        n, total = 0, None
        while total is None or n < total:
            page = ctx.new_page()
            page.goto(f'{url}#s{n + 1}', wait_until='load')
            page.add_style_tag(content=HIDE_CSS)
            page.wait_for_load_state('networkidle')
            fonts = page.evaluate(FONT_JS)
            missing = [f for f in FONTS if fonts.get(f, {}).get('loaded', 0) == 0]
            if missing:
                sys.exit(f'글꼴을 못 받았어요: {", ".join(missing)} — 인터넷 연결을 확인하세요 ({fonts})')
            page.wait_for_timeout(SETTLE_MS)
            settled = page.evaluate(SETTLE_JS, [FREEZE_MS, FREEZE_AT])
            info = page.evaluate(INFO_JS, n)
            total = info['count']
            if not info['on'] or [round(v) for v in info['stage']] != [0, 0, W, H]:
                sys.exit(f'{n + 1}장: 무대가 1920×1080 으로 안 맞았어요 ({info["stage"]}, on={info["on"]})')
            png = shots / f'slide-{n + 1:02d}.png'
            page.screenshot(path=str(png), clip={'x': 0, 'y': 0, 'width': W, 'height': H}, animations='allow')
            print(f'{n + 1:2d}/{total} {info["name"]:<10} 그림 {png.stat().st_size / 1e6:4.1f}MB · 링크 {len(info["links"])} · '
                  f'끝으로 민 애니메이션 {settled["finished"]} · 멈춘 반복 {settled["frozen"]}')
            out.append((info, png))
            page.close()
            n += 1
        browser.close()
    return out


def transparent_box(slide, rect, label):
    """누를 자리: 100% 투명 채우기 · 선 없음 · 테마 스타일(그림자 등) 없음."""
    x, y, w, h = rect
    shp = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Emu(round(x * PX)), Emu(round(y * PX)), Emu(round(w * PX)), Emu(round(h * PX)))
    style = shp._element.find(qn('p:style'))
    if style is not None:
        shp._element.remove(style)
    shp.fill.solid()
    shp.fill.fore_color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    clr = shp._element.spPr.find(qn('a:solidFill')).find(qn('a:srgbClr'))
    etree.SubElement(clr, qn('a:alpha')).set('val', '0')
    shp.line.fill.background()
    shp.name = f'링크: {label}'
    shp._element.nvSpPr.cNvPr.set('descr', label)
    return shp


def tidy_package(prs, cover_png):
    """python-pptx가 빠뜨리는 것 채우기: 노트 마스터 목록(없으면 macOS 훑어보기가 멈춘다) · 16:9인데 남는 type="screen4x3" · 파일 미리보기 그림."""
    pres = prs.part._element
    pres.find(qn('p:sldSz')).attrib.pop('type', None)
    rid = next((r for r, rel in prs.part.rels.items() if rel.reltype == RT.NOTES_MASTER), None)
    if rid and pres.find(qn('p:notesMasterIdLst')) is None:
        lst = etree.Element(qn('p:notesMasterIdLst'))
        etree.SubElement(lst, qn('p:notesMasterId')).set(qn('r:id'), rid)
        pres.find(qn('p:sldMasterIdLst')).addnext(lst)               # 순서: sldMasterIdLst → notesMasterIdLst → sldIdLst
    for part in prs.part.package.iter_parts():
        if str(part.partname) == '/docProps/thumbnail.jpeg':         # 기본 틀의 빈 미리보기 → 표지 (미리보기용이라 JPEG)
            buf = io.BytesIO()
            Image.open(cover_png).convert('RGB').resize((512, 288), Image.LANCZOS).save(buf, 'JPEG', quality=88)
            part._blob = buf.getvalue()


def build(shots, out):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Emu(SLIDE_W), Emu(SLIDE_H)
    blank = prs.slide_layouts[6]
    cp = prs.core_properties
    cp.title, cp.author, cp.last_modified_by, cp.subject = '모여봐요 도로랜드 — IC-PBL 중간발표', '데베이야', '데베이야', '중간발표.html 화면을 그림으로 옮긴 발표 파일'
    slides = []
    for i, (info, png) in enumerate(shots, 1):
        s = prs.slides.add_slide(blank)
        pic = s.shapes.add_picture(str(png), 0, 0, width=prs.slide_width, height=prs.slide_height)
        pic.name = f'화면 {i} · {info["name"]}'
        pic._element.nvPicPr.cNvPr.set('descr', f'{i}장 {info["name"]} — {info["title"]}')
        tf = s.notes_slide.notes_text_frame
        tf.text = ''
        for k, line in enumerate(info['notes']):
            para = tf.paragraphs[0] if k == 0 else tf.add_paragraph()
            for text, bold in line:
                r = para.add_run()
                r.text = text
                if bold:
                    r.font.bold = True
        slides.append(s)
    links = 0
    for s, (info, _) in zip(slides, shots):
        for ln in info['links']:
            shp = transparent_box(s, ln['rect'], ln['label'])
            if 'url' in ln:
                shp.click_action.hyperlink.address = ln['url']
            else:
                shp.click_action.target_slide = slides[ln['to']]
            links += 1
    tidy_package(prs, shots[0][1])
    prs.save(str(out))
    return len(slides), links


def main():
    ap = argparse.ArgumentParser(description='중간발표.html → pptx (화면 그림 + 발표자 노트 + 링크)')
    ap.add_argument('--url', default=(HERE / '중간발표.html').as_uri())
    ap.add_argument('--scale', type=float, default=2.0)
    ap.add_argument('--shots', type=Path)
    ap.add_argument('--out', type=Path, default=HERE / '도로랜드-중간발표.pptx')
    a = ap.parse_args()
    if '?edit' in a.url:
        sys.exit('?edit 없이 여세요 (고치기 표시가 찍힐 수 있어요)')
    shots = a.shots or Path(tempfile.mkdtemp(prefix='doroland-pptx-'))
    shots.mkdir(parents=True, exist_ok=True)
    print(f'찍기: {a.url} · 배율 {a.scale} ({round(W * a.scale)}×{round(H * a.scale)}) · 그림 → {shots}')
    taken = shoot(a.url, a.scale, shots)
    n, links = build(taken, a.out)
    size = a.out.stat().st_size
    print(f'만듦: {a.out} · {n}장 · 링크 {links}개 · {size / 1024 / 1024:.1f}MB')
    if size > LIMIT:
        sys.exit('30MB를 넘었어요 — --scale 을 낮춰 다시 뽑으세요 (예: --scale 1.5)')


if __name__ == '__main__':
    main()
