#!/usr/bin/env python3
# 대본.md → 대본.pdf · 대본.docx — 팀원이 노트북 · 폰으로 열고 인쇄도 하는 발표 대본 두 벌. 글은 대본.md 그대로, 모양만 꾸민다
#   실행(저장소 맨 위에서): python3 -m venv ~/.venvs/doroland-pptx && ~/.venvs/doroland-pptx/bin/pip install playwright==1.64.0 python-docx==1.2.0 && ~/.venvs/doroland-pptx/bin/python 발표/중간발표/tools/export-script-doc.py
#   필요: Google Chrome(/Applications — Playwright가 channel="chrome"으로 그대로 씀) · 인터넷(PDF 글꼴: 구글 폰트 Jua · Noto Sans KR) · 위 파이썬 패키지 둘
#   옵션: --src (기본: 이 폴더의 대본.md) · --pdf (기본: 대본.pdf) · --docx (기본: 대본.docx)
# - PDF: 대본.md → HTML(A4 세로, 왼쪽 칸에 장 번호 · 시간 구간) → 헤드리스 크롬 page.pdf(). 쪽 번호는 아래 오른쪽, 장 · 질문은 PDF 책갈피로.
# - Word: python-docx. 글꼴은 동아시아까지 맑은 고딕(받는 컴퓨터에 Jua · Noto가 없을 수 있어서). 제목 = 제목 1, 장 = 제목 2, 질문 = 제목 3(탐색 창).
#   시연 순서는 시각 | 할 일 2칸 표(탭 · 내어쓰기는 맥 미리보기 · 웹 뷰어마다 다르게 그려서). 준비 글은 옅은 바탕 문단.
# - 읽는 꼴은 대본.md 의 것만: # 제목 · ## 장(옆에 `시간`) · 문단 · **굵게** · `시각` · > 준비 글 · 1. 시연 순서 · --- · **Q1. …** _(부록 …)_ + 답.
#   그 밖의 꼴이 나오면 멈춘다(말없이 빠뜨리지 않으려고). 다 만든 뒤 두 파일 글자를 대본.md 와 대조해서 다르면 멈춘다.
import argparse
import html
import re
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Mm, Pt, RGBColor
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent.parent              # 발표/중간발표
FONTS = ['Jua', 'Noto Sans KR']
WORD_FONT = 'Malgun Gothic'                                 # = 맑은 고딕 (Word가 영문 이름으로 찾는다)
INK, SOFT, FAINT = '4B3720', '6B5338', '9C8668'             # 발표 화면 잉크 갈색 계열(종이에 맞게 조금 진하게)
MINT, KHAKI = '1F7A69', '84702F'                            # 장 번호 · 시연 시각 / 시간 구간
CUE_BG, SAY_BG = 'E6F3EE', 'FFF2B3'                         # 준비 상자 / 시연 중 할 말(“…”) 형광펜
TAB = {'a': '2160B3', 'b': 'B24159', 'ab': '1F7A69'}         # [A] · [B] · [A·B]

# ───────── 대본.md 읽기 ─────────
CH_RE = re.compile(r'^(\d+)\. (.+?)\s+`([^`]+)`(.*)$')      # ## 1. 표지  `0:00 – 0:12` (시연 3분 포함)
STEP_RE = re.compile(r'^`([^`]+)` (.*)$')                   # 1. `0:00` [A] …
Q_RE = re.compile(r'^\*\*Q(\d+)\. (.+?)\*\* _\((.+)\)_$')    # **Q1. …?** _(부록 1 · …)_
TAB_RE = re.compile(r'\[(A|B|A·B)\]')
SAY_RE = re.compile(r'“[^”]*”')
NOBR_RE = re.compile(r'((?:localhost|https?://)\S+|\S+·\S+)')    # 주소 · '전화번호·링크·욕설은' 은 한 줄에(줄 첫머리에 · 가 오거나 주소가 잘리지 않게)
TAB_KEY = {'A': 'a', 'B': 'b', 'A·B': 'ab'}


def blocks_of(md):
    """줄 단위로 덩어리를 나눈다: h1 · h2 · p · cue · step · hr · q."""
    out, para = [], []

    def flush():
        if not para:
            return
        m = Q_RE.match(para[0])
        if m:
            if len(para) < 2:
                sys.exit(f'질문에 답 줄이 없어요: {para[0]}')
            out.append(('q', {'no': m[1], 'q': m[2], 'ref': m[3], 'a': ' '.join(para[1:])}))
        else:
            out.append(('p', ' '.join(para)))
        para.clear()

    for n, line in enumerate(md.split('\n'), 1):
        s = line.rstrip()
        if not s.strip():
            flush()
        elif s.startswith('# '):
            flush(); out.append(('h1', s[2:]))
        elif s.startswith('## '):
            flush(); out.append(('h2', s[3:]))
        elif s.startswith('> '):
            flush(); out.append(('cue', s[2:]))
        elif re.match(r'\d+\. ', s):
            flush()
            m = STEP_RE.match(re.sub(r'^\d+\. ', '', s))
            if not m:
                sys.exit(f'{n}줄: 시연 순서 줄은 `시각` 으로 시작해야 해요: {s}')
            out.append(('step', {'at': m[1], 'text': m[2]}))
        elif s.strip() == '---':
            flush(); out.append(('hr', None))
        elif re.match(r'(#{3,}|[-*+] |\||```|\s)', s):
            sys.exit(f'{n}줄: 이 스크립트가 모르는 꼴이에요 — 스크립트에 먼저 가르쳐 주세요: {s}')
        else:
            para.append(s)
    flush()
    return out


def structure(md):
    """{title, intro:[덩어리], parts:[{kind:'ch'|'qs', head, blocks, new_page}]}"""
    doc = {'title': None, 'intro': [], 'parts': []}
    new_page = False
    for kind, data in blocks_of(md):
        if kind == 'h1':
            if doc['title'] is not None:
                sys.exit('# 제목이 둘이에요')
            doc['title'] = data
        elif kind == 'hr':
            new_page = True                                  # --- 다음 장은 새 쪽에서
        elif kind == 'h2':
            m = CH_RE.match(data)
            head = {'no': m[1], 'name': m[2], 'time': m[3], 'extra': m[4].strip()} if m else {'text': data}
            doc['parts'].append({'kind': 'ch' if m else 'qs', 'head': head, 'blocks': [], 'new_page': new_page})
            new_page = False
        elif doc['parts']:
            doc['parts'][-1]['blocks'].append((kind, data))
        else:
            doc['intro'].append((kind, data))
    if doc['title'] is None:
        sys.exit('# 제목이 없어요')
    return doc


def runs(src, say=False, br_before=''):
    """한 줄 글 → [(글, 꼴)]. 꼴: bold(**) · code(`) · tab([A] [B] [A·B]) · say(“…”, 시연 순서에서만) · br(이 빈칸에서 줄 바꿈)."""
    chars, bold, code, i = [], False, False, 0
    while i < len(src):
        if src.startswith('**', i):
            bold, i = not bold, i + 2
            continue
        if src[i] == '`':
            code, i = not code, i + 1
            continue
        chars.append({'ch': src[i], 'bold': bold, 'code': code, 'tab': None, 'say': False, 'br': False})
        i += 1
    if bold or code:
        sys.exit(f'** 나 ` 가 닫히지 않았어요: {src}')
    plain = ''.join(c['ch'] for c in chars)
    for m in TAB_RE.finditer(plain):
        for k in range(m.start(), m.end()):
            chars[k]['tab'] = TAB_KEY[m[1]]
    if say:
        for m in SAY_RE.finditer(plain):
            for k in range(m.start(), m.end()):
                chars[k]['say'] = True
    for k in range(1, len(chars)):
        if chars[k]['ch'] in br_before and chars[k - 1]['ch'] == ' ':
            chars[k - 1]['br'] = True
    out = []
    for c in chars:
        key = (c['bold'], c['code'], c['tab'], c['say'], c['br'])
        if out and out[-1][1] == key and not c['br']:
            out[-1][0] += c['ch']
        else:
            out.append([c['ch'], key])
    return [(t, dict(zip(('bold', 'code', 'tab', 'say', 'br'), k))) for t, k in out]


def strip_md(md):
    """대조용: 대본.md 에서 마크다운 기호만 뺀 글(줄 목록). 위 읽기 코드와 따로 — 같은 실수를 두 번 하지 않으려고."""
    out = []
    for line in md.split('\n'):
        if line.strip() == '---':
            continue
        line = re.sub(r'^(#{1,6} |> |\d+\. )', '', line)
        line = line.replace('**', '').replace('`', '')
        line = re.sub(r'_\((.*?)\)_', r'(\1)', line)
        if line.strip():
            out.append(line)
    return out


def squash(s):
    return re.sub(r'\s+', '', s)


def compare(name, got, md_lines):
    """빈칸 · 줄바꿈을 뺀 글이 통째로 같은지. 다르면 처음 어긋난 곳을 보여 주고 멈춘다."""
    want, have = squash(''.join(md_lines)), squash(got)
    if want == have:
        return
    k = next((i for i, (a, b) in enumerate(zip(want, have)) if a != b), min(len(want), len(have)))
    sys.exit(f'{name}: 글이 대본.md 와 달라요 ({k}번째 글자부터)\n  대본.md: …{want[max(0, k - 30):k + 30]}\n  {name}: …{have[max(0, k - 30):k + 30]}')


# ───────── PDF (HTML → 크롬) ─────────
CSS = """
:root{--ink:#4b3720;--soft:#6b5338;--faint:#9c8668;--mint:#1f7a69;--khaki:#84702f;--cue:#e6f3ee;--butter:rgba(251,229,129,.85);
  --tab-a:#2160b3;--tab-b:#b24159;--gut:25mm;--gap:5mm;
  --f-title:"Jua","Noto Sans KR",sans-serif;--f-body:"Noto Sans KR",sans-serif}
@page{size:A4 portrait}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff;color:var(--ink);font:400 13.5pt/1.82 var(--f-body);word-break:keep-all;overflow-wrap:break-word;
  font-kerning:normal;text-rendering:optimizeLegibility}
h1,h2,h3,p,ol{margin:0;padding:0}
b{font-weight:700}

/* 첫 머리 */
.top{padding-bottom:7mm;margin-bottom:9mm;border-bottom:1.2pt solid #e4dccb}
.top h1{font:400 23pt/1.25 var(--f-title);letter-spacing:-.2pt}
.top p{margin-top:2.6mm;font-size:11.5pt;line-height:1.7;color:var(--soft)}
.top p + p{margin-top:1.2mm;font-size:10.5pt;color:var(--faint)}

/* 장: 왼쪽 칸 = 번호 · 시간 구간, 오른쪽 = 제목 · 말할 글 */
.ch + .ch{margin-top:10mm}
.lead{display:grid;grid-template-columns:var(--gut) 1fr;column-gap:var(--gap);grid-template-rows:auto auto auto 1fr;break-inside:avoid}
.lead .no{grid-area:1/1;align-self:baseline;font:400 30pt/1 var(--f-title);color:var(--mint);letter-spacing:-.5pt}
.lead h2{grid-area:1/2;align-self:baseline;font:400 21pt/1.25 var(--f-title)}
.lead .time{grid-area:2/1;margin-top:2.4mm;font:400 11.5pt/1.3 var(--f-title);color:var(--khaki);white-space:nowrap}
.lead .extra{grid-area:3/1;margin-top:1mm;font-size:9.5pt;line-height:1.4;color:var(--faint)}
.lead > :last-child:not(.no,h2,.time,.extra){grid-column:2;grid-row:2/5;margin-top:2.6mm}
.rest{margin-left:calc(var(--gut) + var(--gap))}
.lead + .rest > :first-child{margin-top:3.4mm}
p + p,.rest > p{margin-top:3.4mm}

/* 준비 · 안내 글: 말하지 않는 글이라 작게, 옅은 바탕 */
.cue{margin-top:4.5mm;padding:3.4mm 4.6mm 3.6mm;background:var(--cue);border-radius:2.4mm;font-size:11.2pt;line-height:1.72;color:var(--soft);break-inside:avoid}
.cue b{color:var(--ink)}
.cue + *{margin-top:4.5mm}

/* 시연 순서: 시각을 크게 왼쪽에 */
.steps{list-style:none;margin-top:5mm}
.steps li{display:grid;grid-template-columns:15mm 1fr;column-gap:2mm;padding:2.2mm 0 2.4mm;border-top:.6pt solid #ece5d6;
  font-size:12.6pt;line-height:1.72;break-inside:avoid}
.steps li:last-child{border-bottom:.6pt solid #ece5d6}
.steps .at{font:400 14.5pt/1.5 var(--f-title);color:var(--mint);font-variant-numeric:tabular-nums}
.tab{font-family:var(--f-title);font-weight:400;color:var(--tab-a)}
.tab.b{color:var(--tab-b)} .tab.ab{color:var(--mint)}
.nw{white-space:nowrap}
mark{background:linear-gradient(transparent 62%,var(--butter) 62%);color:inherit;padding:0 .4mm;
  -webkit-box-decoration-break:clone;box-decoration-break:clone}

/* 예상 질문: 새 쪽 */
.qs{break-before:page}
.qs > h2{font:400 23pt/1.25 var(--f-title);padding-bottom:6mm;margin-bottom:8mm;border-bottom:1.2pt solid #e4dccb}
.qs > h2 .sub{display:block;margin-top:2mm;font:400 11.5pt/1.6 var(--f-body);color:var(--soft)}
.q{display:grid;grid-template-columns:var(--gut) 1fr;column-gap:var(--gap);break-inside:avoid}
.q + .q{margin-top:8mm}
.q .no{grid-row:1/3;font:400 22pt/1.15 var(--f-title);color:var(--mint)}
.q h3{grid-column:2;font:400 16.5pt/1.4 var(--f-title)}
.q .ref{grid-column:2;margin-top:.6mm;font-size:10pt;line-height:1.5;color:var(--faint)}
.q p{grid-column:2;margin-top:2.4mm}
"""

FOOTER = ('<div style="width:100%;box-sizing:border-box;padding:0 17mm;text-align:right;font-size:8pt;color:#9c8668;'
          'font-family:-apple-system,\'Apple SD Gothic Neo\',sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>')


def h(text, say=False, br_before=''):
    """한 줄 글 → HTML 조각."""
    out = []
    for t, a in runs(text, say, br_before):
        if a['br']:
            out.append('<br>')
            continue
        s = ''.join(f'<span class="nw">{html.escape(x, quote=False)}</span>' if k % 2 else html.escape(x, quote=False)
                    for k, x in enumerate(NOBR_RE.split(t)))
        if a['tab']:
            s = f'<span class="tab {a["tab"]}">{s}</span>'
        if a['bold']:
            s = f'<b>{s}</b>'
        if a['say']:
            s = f'<mark>{s}</mark>'
        out.append(s)
    return ''.join(out)


def html_block(kind, data):
    if kind == 'p':
        return f'<p>{h(data)}</p>'
    if kind == 'cue':
        return f'<p class="cue">{h(data, br_before="②③④")}</p>'
    if kind == 'q':
        return (f'<div class="q"><span class="no">Q{data["no"]}.</span><h3>{h(data["q"])}</h3>'
                f'<span class="ref">({html.escape(data["ref"])})</span><p>{h(data["a"])}</p></div>')
    sys.exit(f'HTML로 못 옮기는 덩어리: {kind}')


def html_blocks(blocks):
    out, steps = [], []
    for kind, data in blocks + [('end', None)]:
        if kind == 'step':
            steps.append(f'<li><span class="at">{html.escape(data["at"])}</span><div>{h(data["text"], say=True)}</div></li>')
            continue
        if steps:
            out.append('<ol class="steps">' + ''.join(steps) + '</ol>')
            steps = []
        if kind != 'end':
            out.append(html_block(kind, data))
    return out


def build_html(doc):
    parts = [f'<header class="top"><h1>{h(doc["title"])}</h1>' + ''.join(html_blocks(doc['intro'])) + '</header>']
    for part in doc['parts']:
        hd, body = part['head'], html_blocks(part['blocks'])
        if part['kind'] == 'ch':
            extra = f'<span class="extra">{html.escape(hd["extra"])}</span>' if hd['extra'] else ''
            first = body[0] if body and body[0].startswith('<p>') else ''   # 제목과 첫 문단은 한 덩어리로(쪽 끝에 제목만 남지 않게)
            rest = body[1:] if first else body
            parts.append(f'<section class="ch"><div class="lead"><span class="no">{hd["no"]}.</span><h2>{h(hd["name"])}</h2>'
                         f'<span class="time">{html.escape(hd["time"])}</span>{extra}{first}</div>'
                         + (f'<div class="rest">{"".join(rest)}</div>' if rest else '') + '</section>')
        else:
            main, _, sub = hd['text'].partition(' — ')
            title = h(main) + (f' <span class="sub">— {h(sub)}</span>' if sub else '')
            parts.append(f'<section class="qs"><h2>{title}</h2>{"".join(body)}</section>')
    return ('<!doctype html><html lang="ko"><head><meta charset="utf-8">'
            f'<title>{html.escape(doc["title"])}</title>'
            '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
            '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&family=Noto+Sans+KR:wght@400;700&display=block">'
            f'<style>{CSS}</style></head><body>{"".join(parts)}</body></html>')


FONT_JS = """async () => {
  await document.fonts.ready;
  const by = {};
  document.fonts.forEach(f => { const k = f.family.replace(/["']/g, ''); (by[k] = by[k] || { loaded: 0, error: 0, other: 0 })[f.status === 'loaded' ? 'loaded' : f.status === 'error' ? 'error' : 'other']++; });
  return by;
}"""


def build_pdf(doc, md_lines, out):
    with tempfile.TemporaryDirectory(prefix='doroland-script-') as tmp:
        src = Path(tmp) / '대본.html'
        src.write_text(build_html(doc), encoding='utf-8')
        with sync_playwright() as p:
            browser = p.chromium.launch(channel='chrome', headless=True)
            page = browser.new_page()
            page.emulate_media(media='print')
            page.goto(src.as_uri(), wait_until='networkidle')
            fonts = page.evaluate(FONT_JS)
            missing = [f for f in FONTS if fonts.get(f, {}).get('loaded', 0) == 0]
            if missing:
                sys.exit(f'글꼴을 못 받았어요: {", ".join(missing)} — 인터넷 연결을 확인하세요 ({fonts})')
            compare('PDF용 HTML', page.evaluate('document.body.innerText'), md_lines)
            page.pdf(path=str(out), format='A4', print_background=True, prefer_css_page_size=True,
                     margin={'top': '17mm', 'bottom': '19mm', 'left': '17mm', 'right': '17mm'},
                     display_header_footer=True, header_template='<span></span>', footer_template=FOOTER,
                     outline=True, tagged=True)
            browser.close()
    return len(re.findall(rb'/Type\s*/Page\b(?!s)', out.read_bytes()))


# ───────── Word ─────────
def rgb(hexstr):
    return RGBColor.from_string(hexstr)


def set_fonts(rpr):
    """rPr 의 글꼴을 영문 · 한글(eastAsia) · 복합 모두 맑은 고딕으로. 테마 글꼴 지정은 지운다(남아 있으면 이름보다 앞선다)."""
    f = rpr.find(qn('w:rFonts'))
    if f is None:
        f = OxmlElement('w:rFonts')
        rpr.insert(0, f)
    for k in ('asciiTheme', 'hAnsiTheme', 'eastAsiaTheme', 'cstheme'):
        f.attrib.pop(qn(f'w:{k}'), None)
    for k in ('ascii', 'hAnsi', 'eastAsia', 'cs'):
        f.set(qn(f'w:{k}'), WORD_FONT)


def style_font(style, size, color=INK, bold=None):
    style.font.size = Pt(size)
    style.font.color.rgb = rgb(color)
    if bold is not None:
        style.font.bold = bold
    style.font.italic = False
    set_fonts(style.element.get_or_add_rPr())


# 문단 · 글자 속성은 순서가 정해져 있다(어기면 Word가 '읽을 수 없는 내용'이라 한다) — 각 요소 뒤에 와야 하는 것들
AFTER_SHD_P = ('w:tabs', 'w:suppressAutoHyphens', 'w:kinsoku', 'w:wordWrap', 'w:overflowPunct', 'w:topLinePunct', 'w:autoSpaceDE',
               'w:autoSpaceDN', 'w:bidi', 'w:adjustRightInd', 'w:snapToGrid', 'w:spacing', 'w:ind', 'w:contextualSpacing', 'w:mirrorIndents',
               'w:suppressOverlap', 'w:jc', 'w:textDirection', 'w:textAlignment', 'w:textboxTightWrap', 'w:outlineLvl', 'w:divId',
               'w:cnfStyle', 'w:rPr', 'w:sectPr', 'w:pPrChange')
AFTER_SHD_R = ('w:fitText', 'w:vertAlign', 'w:rtl', 'w:cs', 'w:em', 'w:lang', 'w:eastAsianLayout', 'w:specVanish', 'w:oMath')


def shade(el_pr, fill):
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), fill)
    el_pr.insert_element_before(shd, *(AFTER_SHD_P if el_pr.tag == qn('w:pPr') else AFTER_SHD_R))


def box(ppr, fill):
    """문단 바탕색 + 같은 색 테두리(= 안쪽 여백)."""
    bdr = OxmlElement('w:pBdr')
    for side in ('top', 'left', 'bottom', 'right'):
        e = OxmlElement(f'w:{side}')
        e.set(qn('w:val'), 'single'); e.set(qn('w:sz'), '4'); e.set(qn('w:space'), '6'); e.set(qn('w:color'), fill)
        bdr.append(e)
    ppr.insert_element_before(bdr, 'w:shd', *AFTER_SHD_P)
    shade(ppr, fill)


def field(par, instr):
    fld = OxmlElement('w:fldSimple')
    fld.set(qn('w:instr'), instr)
    r = OxmlElement('w:r')
    rpr = OxmlElement('w:rPr')
    for tag, val in (('w:color', FAINT), ('w:sz', '16')):          # 8pt
        e = OxmlElement(tag)
        e.set(qn('w:val'), val)
        rpr.append(e)
    r.append(rpr)
    t = OxmlElement('w:t')
    t.text = '1'
    r.append(t)
    fld.append(r)
    par._p.append(fld)


def add_runs(par, text, say=False, br_before='', **base):
    for t, a in runs(text, say, br_before):
        if a['br']:
            par.add_run().add_break(WD_BREAK.LINE)
            continue
        r = par.add_run(t)
        if a['bold']:
            r.bold = True
        if a['tab']:
            r.font.color.rgb = rgb(TAB[a['tab']])
        if a['say']:
            shade(r._element.get_or_add_rPr(), SAY_BG)
        for k, v in base.items():
            setattr(r.font, k, v)
    return par


def word_styles(d):
    st = d.styles
    rpr_default = st.element.find(qn('w:docDefaults')).find(qn('w:rPrDefault')).find(qn('w:rPr'))
    set_fonts(rpr_default)
    lang = rpr_default.find(qn('w:lang'))
    if lang is None:
        lang = OxmlElement('w:lang')
        rpr_default.append(lang)
    lang.set(qn('w:eastAsia'), 'ko-KR')                       # 한글 줄바꿈 · 맞춤법을 한국어로
    for f in st.element.iter(qn('w:rFonts')):                # 안 쓰는 기본 스타일(표제 · 인용 · 표 …)도 테마 글꼴 대신 맑은 고딕 — 나중에 누가 써도 같게
        set_fonts(f.getparent())

    normal = st['Normal']
    style_font(normal, 13)
    pf = normal.paragraph_format
    pf.line_spacing, pf.space_before, pf.space_after = 1.4, Pt(0), Pt(8)
    ww = OxmlElement('w:wordWrap')                            # '한글 단어 잘림 허용' 끔 = 어절 단위로 줄 바꿈(PDF와 같게)
    ww.set(qn('w:val'), '0')
    normal.element.get_or_add_pPr().insert_element_before(ww, *AFTER_SHD_P[AFTER_SHD_P.index('w:overflowPunct'):])

    for name, size, before, after in (('Heading 1', 22, 0, 4), ('Heading 2', 17, 22, 6), ('Heading 3', 14, 16, 2)):
        s = st[name]
        style_font(s, size, INK, bold=True)
        s.paragraph_format.space_before, s.paragraph_format.space_after = Pt(before), Pt(after)
        s.paragraph_format.line_spacing = 1.2
        s.paragraph_format.keep_with_next = True
        if name + ' Char' in {x.name for x in st}:           # 짝인 문자 스타일(기본 틀엔 파란 테마색)도 같게
            style_font(st[name + ' Char'], size, INK, bold=True)

    def para_style(name, size, color, before=0, after=8, spacing=1.4):
        s = st.add_style(name, WD_STYLE_TYPE.PARAGRAPH)
        s.base_style = normal
        style_font(s, size, color)
        s.paragraph_format.space_before, s.paragraph_format.space_after = Pt(before), Pt(after)
        s.paragraph_format.line_spacing = spacing
        return s

    para_style('대본 머리말', 11.5, SOFT, after=3)
    para_style('대본 단축키', 10.5, FAINT, after=14)
    cue = para_style('준비 상자', 11, SOFT, before=6, after=12, spacing=1.35)
    cue.paragraph_format.left_indent = cue.paragraph_format.right_indent = Pt(7)
    cue.paragraph_format.keep_together = True
    box(cue.element.get_or_add_pPr(), CUE_BG)
    step = para_style('시연 순서', 12, INK, before=3, after=3, spacing=1.3)
    step.paragraph_format.keep_together = True
    ref = para_style('부록 표시', 10, FAINT, after=3)
    ref.paragraph_format.keep_with_next = True


def word_block(d, kind, data):
    if kind == 'p':
        add_runs(d.add_paragraph(), data)
    elif kind == 'cue':
        par = d.add_paragraph(style='준비 상자')
        box(par._p.get_or_add_pPr(), CUE_BG)                  # 스타일에도 있지만 문단에도 — 맥 미리보기 등 스타일 서식을 덜 읽는 프로그램용
        add_runs(par, data, br_before='②③④')
    elif kind == 'q':
        hd = d.add_heading(level=3)
        r = hd.add_run(f'Q{data["no"]}.')
        r.font.color.rgb = rgb(MINT)
        add_runs(hd, ' ' + data['q'])
        d.add_paragraph(f'({data["ref"]})', style='부록 표시')
        add_runs(d.add_paragraph(), data['a']).paragraph_format.keep_together = True
    else:
        sys.exit(f'Word로 못 옮기는 덩어리: {kind}')


STEP_LINE = 'ECE5D6'                                       # 시연 순서 줄 사이 옅은 선(PDF와 같은 색)


def steps_table(d, steps, width):
    """시연 순서 = 테두리 없는 2칸 표(시각 | 할 일). 탭 · 내어쓰기는 프로그램마다 다르게 그려서(맥 미리보기 · 웹 뷰어) 표로 맞춘다."""
    widths = [Mm(17), width - Mm(17)]
    t = d.add_table(rows=0, cols=2)
    t.autofit = False                                         # = tblLayout fixed
    tblpr = t._tbl.tblPr
    tblw = tblpr.find(qn('w:tblW'))                           # 표 너비도 본문 폭으로 못 박기(기본은 auto)
    tblw.set(qn('w:type'), 'dxa'); tblw.set(qn('w:w'), str(round(width / 635)))
    borders = OxmlElement('w:tblBorders')
    for side in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV'):
        e = OxmlElement(f'w:{side}')
        on = side in ('top', 'bottom', 'insideH')
        e.set(qn('w:val'), 'single' if on else 'nil')
        if on:
            e.set(qn('w:sz'), '4'); e.set(qn('w:space'), '0'); e.set(qn('w:color'), STEP_LINE)
        borders.append(e)
    tblpr.insert_element_before(borders, 'w:shd', 'w:tblLayout', 'w:tblCellMar', 'w:tblLook', 'w:tblCaption', 'w:tblDescription', 'w:tblPrChange')
    mar = OxmlElement('w:tblCellMar')
    for side, v in (('top', 40), ('left', 0), ('bottom', 40), ('right', 113)):
        e = OxmlElement(f'w:{side}')
        e.set(qn('w:w'), str(v)); e.set(qn('w:type'), 'dxa')
        mar.append(e)
    tblpr.insert_element_before(mar, 'w:tblLook', 'w:tblCaption', 'w:tblDescription', 'w:tblPrChange')
    for col, w in zip(t.columns, widths):
        col.width = w
    for stp in steps:
        row = t.add_row()
        row._tr.get_or_add_trPr().append(OxmlElement('w:cantSplit'))     # 한 단계가 두 쪽에 갈리지 않게
        for cell, w in zip(row.cells, widths):
            cell.width = w
        at, body = (c.paragraphs[0] for c in row.cells)
        at.style = body.style = '시연 순서'
        r = at.add_run(stp['at'])
        r.bold, r.font.size, r.font.color.rgb = True, Pt(13), rgb(MINT)
        add_runs(body, stp['text'], say=True)
    return t


def word_blocks(d, blocks, width):
    steps = []
    for kind, data in blocks + [('end', None)]:
        if kind == 'step':
            steps.append(data)
            continue
        if steps:
            steps_table(d, steps, width)
            steps = []
        if kind != 'end':
            word_block(d, kind, data)


def docx_text(d):
    """본문 글을 순서대로(표 안 글까지)."""
    out = []
    for item in d.iter_inner_content():
        if hasattr(item, 'rows'):
            out += [p.text for row in item.rows for c in row.cells for p in c.paragraphs]
        else:
            out.append(item.text)
    return '\n'.join(out)


def build_docx(doc, md_lines, out):
    d = Document()
    sec = d.sections[0]
    sec.orientation = WD_ORIENT.PORTRAIT
    sec.page_width, sec.page_height = Mm(210), Mm(297)
    sec.top_margin, sec.bottom_margin, sec.left_margin, sec.right_margin = Mm(18), Mm(18), Mm(20), Mm(20)
    sec.footer_distance = Mm(9)
    word_styles(d)
    cp = d.core_properties
    cp.title, cp.author, cp.last_modified_by, cp.subject = doc['title'], '데베이야', '데베이야', '대본.md 를 옮긴 발표 대본'
    cp.created = cp.modified = datetime.now(timezone.utc).replace(microsecond=0)   # 기본 틀의 2013년 날짜 · 'generated by python-docx' 대신
    cp.comments, cp.revision = '', 1
    zoom = d.settings.element.find(qn('w:zoom'))
    if zoom is not None and zoom.get(qn('w:percent')) is None:
        zoom.set(qn('w:percent'), '100')                      # 기본 틀에 빠져 있는 필수 속성

    foot = sec.footer.paragraphs[0]
    foot.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    field(foot, 'PAGE')
    foot.add_run(' / ')
    field(foot, 'NUMPAGES')
    for r in foot.runs:
        r.font.size, r.font.color.rgb = Pt(8), rgb(FAINT)

    add_runs(d.add_heading(level=1), doc['title'])
    styles = iter(['대본 머리말', '대본 단축키'])
    for kind, data in doc['intro']:
        if kind != 'p':
            sys.exit(f'머리말에 문단이 아닌 덩어리: {kind}')
        add_runs(d.add_paragraph(style=next(styles, '대본 단축키')), data)

    for part in doc['parts']:
        hd = part['head']
        par = d.add_heading(level=2)
        if part['kind'] == 'ch':
            r = par.add_run(f'{hd["no"]}.')
            r.font.color.rgb = rgb(MINT)
            add_runs(par, ' ' + hd['name'])
            r = par.add_run(f'  {hd["time"]}')
            r.bold, r.font.size, r.font.color.rgb = False, Pt(12.5), rgb(KHAKI)
            if hd['extra']:
                r = par.add_run(f' {hd["extra"]}')
                r.bold, r.font.size, r.font.color.rgb = False, Pt(10.5), rgb(FAINT)
        else:
            main, _, sub = hd['text'].partition(' — ')
            add_runs(par, main)
            if sub:
                par.add_run().add_break(WD_BREAK.LINE)
                r = par.add_run(f'— {sub}')
                r.bold, r.font.size, r.font.color.rgb = False, Pt(11.5), rgb(SOFT)
        if part['new_page']:
            par.paragraph_format.page_break_before = True
        word_blocks(d, part['blocks'], sec.page_width - sec.left_margin - sec.right_margin)
    d.save(str(out))

    back = Document(str(out))
    compare('Word', docx_text(back), md_lines)
    return back


def main():
    ap = argparse.ArgumentParser(description='대본.md → 대본.pdf · 대본.docx')
    ap.add_argument('--src', type=Path, default=HERE / '대본.md')
    ap.add_argument('--pdf', type=Path, default=HERE / '대본.pdf')
    ap.add_argument('--docx', type=Path, default=HERE / '대본.docx')
    a = ap.parse_args()
    md = a.src.read_text(encoding='utf-8')
    doc, md_lines = structure(md), strip_md(md)
    chs = [p for p in doc['parts'] if p['kind'] == 'ch']
    steps = sum(k == 'step' for p in doc['parts'] for k, _ in p['blocks'])
    qs = sum(k == 'q' for p in doc['parts'] for k, _ in p['blocks'])
    print(f'읽음: {a.src.name} · 장 {len(chs)} · 시연 순서 {steps} · 질문 {qs}')
    pages = build_pdf(doc, md_lines, a.pdf)
    print(f'만듦: {a.pdf} · {pages}쪽 · {a.pdf.stat().st_size / 1024:.0f}KB (글자 대조 통과)')
    build_docx(doc, md_lines, a.docx)
    print(f'만듦: {a.docx} · {a.docx.stat().st_size / 1024:.0f}KB (글자 대조 통과)')


if __name__ == '__main__':
    main()
