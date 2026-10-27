#!/usr/bin/env python3
"""IC-PBL M유형 중간보고서 덱을 학교 양식에서 다시 만든다.

양식(표지 1장이 채워진 학교 pptx)을 열어 표지는 그대로 두고, 양식의 슬라이드 레이아웃으로
본문 슬라이드를 덧붙인다. 그림은 중간발표 덱(도로랜드-중간발표.pptx)의 그림을 잘라 쓴다.

    python tools/build-report.py [양식.pptx] [-o 출력.pptx] [--deck 중간발표.pptx]

같은 입력이면 같은 바이트가 나온다(zip 안 날짜를 1980-01-01로 고정).
"""
import argparse
import io
import zipfile
from pathlib import Path

from lxml import etree
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.dml import MSO_LINE_DASH_STYLE
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Emu, Inches, Pt

HERE = Path(__file__).resolve().parent.parent  # 발표/중간보고서
FORM = Path("/Users/user/orca/projects/doroland/.orca/drops/"
            "[양식]기업명-IC-PBL M유형_중간보고서_표지(과제명)-2026년.pptx")
DECK = HERE.parent / "중간발표" / "도로랜드-중간발표.pptx"
OUT = HERE / "도로-IC-PBL M유형_중간보고서_데베이야-2026년.pptx"

# 양식 레이아웃 이름 (slideLayoutN 순서가 아니라 이름으로 찾는다)
L_BODY = "1. 제목 및 내용 (기본)"
L_DIVIDER = "2. 중간 삽입 제목"
L_END = "4. 최종 페이지"

# 색: 표지의 남색 하나 + 전구를 뜻하는 호박색 하나
NAVY = RGBColor(0x25, 0x40, 0x61)
INK = RGBColor(0x1A, 0x1A, 0x1A)
MUTED = RGBColor(0x55, 0x5E, 0x6B)
TINT = RGBColor(0xEE, 0xF1, 0xF6)      # 남색을 아주 옅게
NAVY_SOFT = RGBColor(0xC9, 0xD3, 0xE1)  # 남색 바탕 위 보조 글자
AMBER = RGBColor(0xD9, 0x95, 0x0B)      # 전구 (선·테두리에만)
AMBER_BG = RGBColor(0xFF, 0xF3, 0xD6)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

CONTENT_X = 0.6
CONTENT_W = 12.13


# ---------------------------------------------------------------- 도우미
def _strip_style(shape):
    """python-pptx 기본 도형 스타일(테마 그림자·흰 글자)을 떼어 낸다."""
    st = shape._element.find(qn("p:style"))
    if st is not None:
        shape._element.remove(st)


def _run(p, text, size, color=INK, bold=False):
    r = p.add_run()
    r.text = text
    f = r.font
    f.size = Pt(size)
    f.bold = bold
    f.color.rgb = color
    rPr = r._r.get_or_add_rPr()
    rPr.set("lang", "ko-KR")
    rPr.set("altLang", "en-US")
    return r


def _bullet(p, color=NAVY, indent=0.22):
    pPr = p._p.get_or_add_pPr()
    pPr.set("marL", str(int(Inches(indent))))
    pPr.set("indent", str(-int(Inches(indent))))
    buClr = etree.SubElement(pPr, qn("a:buClr"))
    etree.SubElement(buClr, qn("a:srgbClr")).set("val", str(color))
    etree.SubElement(pPr, qn("a:buFont")).set("typeface", "Arial")
    etree.SubElement(pPr, qn("a:buChar")).set("char", "•")


def fill_tf(tf, paras, size=16, color=INK, bold=False, align=PP_ALIGN.LEFT,
            anchor=MSO_ANCHOR.TOP, margin=(0, 0, 0, 0), wrap=True, spacing=1.15):
    """paras: 문자열, 또는 dict(text|runs, size, color, bold, bullet, after, align)."""
    tf.word_wrap = wrap
    tf.auto_size = None
    tf.vertical_anchor = anchor
    tf.margin_left, tf.margin_top, tf.margin_right, tf.margin_bottom = (Inches(m) for m in margin)
    first = True
    for para in paras:
        if isinstance(para, str):
            para = {"text": para}
        p = tf.paragraphs[0] if first else tf.add_paragraph()
        first = False
        p.alignment = para.get("align", align)
        p._p.get_or_add_pPr().set("latinLnBrk", "0")
        p.line_spacing = para.get("spacing", spacing)
        p.space_after = Pt(para.get("after", 0))
        if para.get("before"):
            p.space_before = Pt(para["before"])
        if para.get("bullet"):
            _bullet(p)
        runs = para.get("runs") or [(para["text"], {})]
        for text, opts in runs:
            _run(p, text,
                 opts.get("size", para.get("size", size)),
                 opts.get("color", para.get("color", color)),
                 opts.get("bold", para.get("bold", bold)))
    return tf


def text(slide, x, y, w, h, paras, name, **kw):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tb.name = name
    fill_tf(tb.text_frame, paras, **kw)
    return tb


def box(slide, x, y, w, h, name, fill=TINT, line=None, line_w=1.0, paras=None,
        shape=MSO_SHAPE.RECTANGLE, dash=None, **kw):
    sp = slide.shapes.add_shape(shape, Inches(x), Inches(y), Inches(w), Inches(h))
    _strip_style(sp)
    sp.name = name
    if fill is None:
        sp.fill.background()
    else:
        sp.fill.solid()
        sp.fill.fore_color.rgb = fill
    if line is None:
        sp.line.fill.background()
    else:
        sp.line.color.rgb = line
        sp.line.width = Pt(line_w)
        if dash is not None:
            sp.line.dash_style = dash
    kw.setdefault("margin", (0.2, 0.12, 0.2, 0.12))
    fill_tf(sp.text_frame, paras or [""], **kw)
    return sp


def arrow(slide, x1, y1, x2, y2, name, color=NAVY, width=2.0, both=False, head=True):
    c = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x1), Inches(y1),
                                   Inches(x2), Inches(y2))
    _strip_style(c)
    c.name = name
    c.line.color.rgb = color
    c.line.width = Pt(width)
    ln = c.line._get_or_add_ln()
    if both:
        etree.SubElement(ln, qn("a:headEnd")).attrib.update({"type": "triangle", "w": "med", "len": "med"})
    if head:
        etree.SubElement(ln, qn("a:tailEnd")).attrib.update({"type": "triangle", "w": "med", "len": "med"})
    return c


def picture(slide, png_bytes, x, y, w, name, alt):
    pic = slide.shapes.add_picture(io.BytesIO(png_bytes), Inches(x), Inches(y), width=Inches(w))
    pic.name = name
    pic._element.nvPicPr.cNvPr.set("descr", alt)
    pic.line.color.rgb = RGBColor(0xD0, 0xD5, 0xDD)
    pic.line.width = Pt(0.75)
    return pic


def notes(slide, body):
    slide.notes_slide.notes_text_frame.text = body


def layout(prs, name):
    for lay in prs.slide_layouts:
        if lay.name == name:
            return lay
    raise SystemExit(f"양식에 '{name}' 레이아웃이 없습니다")


def new_slide(prs, layout_name, title, keep_body=False):
    s = prs.slides.add_slide(layout(prs, layout_name))
    for ph in list(s.placeholders):
        t = ph.placeholder_format.type
        if ph.placeholder_format.idx == 0:
            ph.text_frame.text = title  # 레이아웃 서식(굵기·색·크기)을 그대로 받는다
        elif not keep_body:
            ph._element.getparent().remove(ph._element)
    return s


def crop(deck_zip, member, box_px, max_w=2400):
    """중간발표 그림(3840x2160)에서 본문만 잘라 PNG 바이트로."""
    im = Image.open(io.BytesIO(deck_zip.read(member))).convert("RGB").crop(box_px)
    if im.width > max_w:
        im = im.resize((max_w, round(im.height * max_w / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return buf.getvalue(), im.width / im.height


# ---------------------------------------------------------------- 슬라이드
def s_toc(prs):
    s = new_slide(prs, L_BODY, "목차")
    rows = [
        ("1", "과제 개요", "과제 배경과 목표, 해결 방안: 모여봐요 도로랜드, 수업과 연결"),
        ("2", "중간 수행 내용", "구현한 것, 시스템 구조, DB 설계, 검증 결과, 안전·과몰입·운영 설계"),
        ("3", "기대 효과와 향후 계획", "기대 효과와 측정 지표, 향후 계획"),
    ]
    for i, (n, head, sub) in enumerate(rows):
        y = 1.65 + i * 1.6
        box(s, 1.0, y, 0.8, 0.8, f"목차 번호 {n}", fill=NAVY, shape=MSO_SHAPE.OVAL,
            paras=[{"text": n, "size": 24, "bold": True, "color": WHITE, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0, 0, 0, 0))
        text(s, 2.15, y - 0.05, 10.0, 0.5, [{"text": head, "size": 24, "bold": True, "color": NAVY}],
             f"목차 {n} 제목")
        text(s, 2.15, y + 0.5, 10.0, 0.4, [{"text": sub, "size": 16, "color": MUTED}], f"목차 {n} 내용")
    notes(s, "보고서는 과제 개요, 중간까지 수행한 내용, 기대 효과와 향후 계획의 세 부분으로 되어 있습니다.")


def s_divider(prs, title, note):
    s = new_slide(prs, L_DIVIDER, title)
    notes(s, note)


def s_background(prs):
    s = new_slide(prs, L_BODY, "과제 배경과 목표")
    text(s, CONTENT_X, 1.3, CONTENT_W, 0.5,
         [{"runs": [("도로 수업은 일주일에 한 번입니다. ", {}),
                    ("나머지 6일은 도로버스에 들어올 이유가 없습니다.", {"bold": True, "color": NAVY})],
           "size": 20}], "배경 문장")
    gap, y = 0.2, 2.1
    sq = (CONTENT_W - 6 * gap) / 7
    for d in range(7):
        x = CONTENT_X + d * (sq + gap)
        if d == 0:
            box(s, x, y, sq, sq, "수업 있는 날", fill=NAVY,
                paras=[{"text": "수업", "size": 20, "bold": True, "color": WHITE, "align": PP_ALIGN.CENTER}],
                anchor=MSO_ANCHOR.MIDDLE, margin=(0, 0, 0, 0))
        else:
            box(s, x, y, sq, sq, f"수업 없는 날 {d}", fill=TINT, line=NAVY_SOFT, line_w=1.0)
    text(s, CONTENT_X, y + sq + 0.12, sq, 0.4, [{"text": "수업 1일", "size": 15, "color": MUTED}], "수업 1일 설명")
    text(s, CONTENT_X + sq + gap, y + sq + 0.12, 6 * sq + 5 * gap, 0.4,
         [{"text": "들어올 이유가 없는 6일", "size": 15, "color": MUTED}], "6일 설명")
    box(s, CONTENT_X, 4.75, CONTENT_W, 1.75, "목표", fill=NAVY,
        paras=[{"text": "목표", "size": 15, "color": NAVY_SOFT, "after": 4},
               {"text": "수업 없는 날에도 아이가 스스로 들어오게", "size": 28, "bold": True, "color": WHITE, "after": 6},
               {"text": "일주일에 한 번 배운 걸 나머지 날에도 직접 다시 써 보게 하는 것, "
                        "과제명의 '자발적 재접속 및 체류 증대'입니다.", "size": 15, "color": WHITE}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.4, 0.15, 0.4, 0.15))
    notes(s, "도로 수업은 일주일에 한 번이라, 나머지 6일 동안은 도로버스에 들어올 이유가 없습니다. "
             "그래서 목표를 '수업 없는 날에도 아이가 스스로 들어오게'로 잡았고, 이것이 과제명의 자발적 재접속과 체류입니다.")


def s_solution(prs, idea_png, idea_ratio):
    s = new_slide(prs, L_BODY, "해결 방안: 모여봐요 도로랜드")
    text(s, CONTENT_X, 1.25, CONTENT_W, 1.0,
         [{"runs": [("도로버스 안의 놀이공원입니다. ", {"bold": True, "color": NAVY}),
                    ("놀이기구가 고장 나 있고, 아이는 수업에서 배운 걸로 혼자서 또는 친구와 함께 고칩니다. "
                     "고친 곳마다 불이 켜지고, 고칠수록 놀이공원이 점점 화려하고 예뻐집니다.", {})],
           "size": 18, "spacing": 1.25}], "해결 방안 설명")
    w = 10.4
    h = w / idea_ratio
    picture(s, idea_png, (13.333 - w) / 2, 2.45, w, "아이디어 그림",
            "고장 난 놀이기구, 배운 걸로 직접 수리, 화려해지는 놀이공원의 세 단계 그림")
    text(s, (13.333 - w) / 2, 2.45 + h + 0.08, w, 0.3,
         [{"text": "그림: 중간발표 자료 3장", "size": 10, "color": MUTED, "align": PP_ALIGN.RIGHT}], "그림 출처")
    notes(s, "도로버스 안에 놀이공원 도로랜드를 만들었습니다. 고장 난 놀이기구를 아이가 수업에서 배운 걸로 혼자 또는 친구와 고치고, "
             "고친 곳마다 불이 켜져 놀이공원이 점점 화려해집니다.")


def s_class_link(prs):
    s = new_slide(prs, L_BODY, "수업과 연결: 배운 센서로 놀이기구를 고친다")
    text(s, CONTENT_X, 1.3, CONTENT_W, 0.5,
         [{"text": "고장은 수업에서 배운 내용으로 만들었습니다.", "size": 18}], "연결 설명")
    rows = [("레벨 1", "초음파 센서", "하모니아 피아노", False),
            ("레벨 3", "빛 센서", "관람차 조명", True),
            ("레벨 5", "적외선 센서", "롤러코스터 신호등", False)]
    for i, (lv, sensor, ride, demo) in enumerate(rows):
        y = 2.1 + i * 1.4
        box(s, CONTENT_X, y, 4.2, 1.1, f"{lv} 수업", fill=NAVY,
            paras=[{"text": f"{lv} 수업", "size": 14, "color": NAVY_SOFT},
                   {"text": sensor, "size": 22, "bold": True, "color": WHITE}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
        arrow(s, 4.95, y + 0.55, 6.05, y + 0.55, f"{lv} 화살표")
        paras = [{"text": "고칠 곳", "size": 14, "color": MUTED},
                 {"text": ride, "size": 22, "bold": True, "color": NAVY}]
        box(s, 6.2, y, 6.53, 1.1, f"{ride}", fill=AMBER_BG if demo else TINT,
            line=AMBER if demo else None, line_w=2.0, paras=paras,
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
        if demo:
            text(s, 10.2, y + 0.33, 2.3, 0.45,
                 [{"text": "중간발표 시연", "size": 14, "bold": True, "color": NAVY, "align": PP_ALIGN.RIGHT}],
                 "시연 표시", anchor=MSO_ANCHOR.MIDDLE)
    text(s, CONTENT_X, 6.3, CONTENT_W, 0.4,
         [{"text": "중간발표에서는 관람차 조명 고장을 친구와 함께 고치는 과정을 직접 시연했습니다.",
           "size": 14, "color": MUTED}], "시연 설명")
    notes(s, "레벨 1에서 초음파 센서를 배우면 하모니아 피아노를, 레벨 3에서 빛 센서를 배우면 관람차 조명을, "
             "레벨 5에서 적외선 센서를 배우면 롤러코스터 신호등을 고칩니다.")


def s_built(prs):
    s = new_slide(prs, L_BODY, "중간까지 구현한 것")
    cols = [
        ("들어오기", [
            "브라우저에서 링크로 바로 여는 3D 놀이공원(Babylon.js), 설치 없음",
            "도로버스 첫 화면의 '오늘의 고장' 카드 → 마이룸의 포털로 입장",
            "지도(M), 소식 전광판, 채팅",
        ]),
        ("함께 고치기", [
            "한 아이는 코딩 손(비교 칩, 기준값), 다른 아이는 전선 손(부품, 배선)",
            "정해진 빠른 말로 대화: “긴 다리가 +야. 뒤집어 줘”",
            "'가상 시험' 판정: 문제 있는 곳에서 멈춰 위치를 알려 줌, 벌점 없음",
            "혼자 풀 수 있는 연습 고장",
        ]),
        ("불 켜기", [
            "성공하면 두 화면에서 동시에 놀이기구 전구가 켜짐",
        ]),
    ]
    w, gap, y, h = 3.83, 0.32, 1.35, 5.3
    for i, (head, items) in enumerate(cols):
        x = CONTENT_X + i * (w + gap)
        paras = [{"runs": [(f"{i + 1}  ", {"color": MUTED}), (head, {})],
                  "size": 20, "bold": True, "color": NAVY, "after": 10}]
        paras += [{"text": t, "size": 16, "bullet": True, "after": 8} for t in items]
        box(s, x, y, w, h, f"구현 {head}", fill=TINT, paras=paras, margin=(0.25, 0.25, 0.3, 0.2))
    # 불 켜기 칸의 숫자
    x3 = CONTENT_X + 2 * (w + gap)
    box(s, x3 + 0.25, y + h - 1.85, w - 0.5, 1.6, "관람차 전구 수", fill=AMBER_BG, line=AMBER, line_w=1.5,
        paras=[{"text": "관람차 전구", "size": 15, "color": MUTED, "after": 2},
               {"text": "87 → 88개", "size": 36, "bold": True, "color": NAVY}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0.1, 0.2, 0.1))
    notes(s, "아이는 도로버스 첫 화면의 '오늘의 고장' 카드와 마이룸 포털로 설치 없이 3D 도로랜드에 들어옵니다. "
             "두 아이가 코딩 손과 전선 손을 나눠 맡아 고치고, 가상 시험이 문제 있는 곳을 알려 주며, "
             "성공하면 두 화면에서 동시에 전구가 켜집니다.")


def s_architecture(prs):
    s = new_slide(prs, L_BODY, "시스템 구조")
    y, h = 1.75, 2.0
    xs = [CONTENT_X, 4.95, 9.3]
    w = 3.43
    box(s, xs[0], y, w, h, "브라우저", fill=WHITE, line=NAVY, line_w=1.5,
        paras=[{"text": "브라우저", "size": 22, "bold": True, "color": NAVY, "after": 6},
               {"text": "Babylon.js 3D 화면", "size": 16}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
    box(s, xs[1], y, w, h, "서버", fill=NAVY,
        paras=[{"text": "서버", "size": 22, "bold": True, "color": WHITE, "after": 6},
               {"text": "Node.js, Express, Socket.IO", "size": 16, "color": WHITE, "after": 4},
               {"text": "회사와 같은 스택", "size": 14, "color": NAVY_SOFT}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
    box(s, xs[2], y, w, h, "DB", fill=WHITE, line=NAVY, line_w=1.5,
        paras=[{"text": "DB", "size": 22, "bold": True, "color": NAVY, "after": 6},
               {"text": "PostgreSQL", "size": 16}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
    arrow(s, xs[0] + w + 0.12, y + h / 2, xs[1] - 0.12, y + h / 2, "브라우저-서버", both=True)
    arrow(s, xs[1] + w + 0.12, y + h / 2, xs[2] - 0.12, y + h / 2, "서버-DB", both=True)
    # 공용 판정 모듈
    my = 4.6
    box(s, xs[0], my, xs[1] + w - xs[0], 1.55, "공용 판정 모듈", fill=AMBER_BG, line=AMBER, line_w=1.5,
        paras=[{"text": "판정 코드는 하나의 공용 모듈", "size": 20, "bold": True, "color": NAVY, "after": 6},
               {"text": "화면과 서버가 같은 코드로 판정하므로 결과가 어긋나지 않습니다.", "size": 16}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.3, 0.1))
    for name, cx in (("화면 판정 연결", xs[0] + w / 2), ("서버 판정 연결", xs[1] + w / 2)):
        arrow(s, cx, y + h, cx, my, name, color=AMBER, width=2.0, head=False)
    box(s, xs[2], my, w, 1.55, "DB 개발 환경", fill=TINT,
        paras=[{"text": "개발 중에는 PGlite", "size": 16, "bold": True, "color": NAVY, "after": 4},
               {"text": "PostgreSQL을 그대로 실행", "size": 14, "after": 2},
               {"text": "회사 DB 주소를 넣으면", "size": 14, "after": 2},
               {"text": "실제 PostgreSQL에 연결", "size": 14}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0.1, 0.4, 0.1))
    arrow(s, xs[2] + w / 2, y + h, xs[2] + w / 2, my, "DB 개발 환경 연결", color=NAVY_SOFT, width=1.5, head=False)
    notes(s, "브라우저의 Babylon.js 화면, 회사와 같은 Node.js·Express·Socket.IO 서버, PostgreSQL DB로 이루어져 있습니다. "
             "판정 코드는 화면과 서버가 함께 쓰는 공용 모듈이라 두 쪽의 결과가 어긋나지 않습니다.")


def s_db_overview(prs, db_png, db_ratio):
    s = new_slide(prs, L_BODY, "DB 설계: 표 25개, 가운데는 고치기 한 번의 흐름")
    text(s, CONTENT_X, 1.3, 1.5, 0.5, [{"text": "핵심 흐름", "size": 16, "bold": True, "color": NAVY}],
         "핵심 흐름 이름", anchor=MSO_ANCHOR.MIDDLE)
    steps = ["아이", "고치기", "시험", "성공 기록", "전구"]
    x, pw, ag = 2.1, 1.55, 0.4
    for i, st in enumerate(steps):
        box(s, x, 1.3, pw, 0.5, f"흐름 {st}", fill=AMBER_BG, line=AMBER, line_w=1.25,
            paras=[{"text": st, "size": 15, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.05, 0, 0.05, 0))
        if i < len(steps) - 1:
            arrow(s, x + pw + 0.06, 1.55, x + pw + ag - 0.06, 1.55, f"흐름 화살표 {i + 1}", width=1.5)
        x += pw + ag
    h = 4.05
    w = h * db_ratio
    px = (13.333 - w) / 2
    picture(s, db_png, px, 2.05, w, "DB 전체 구조 그림",
            "표 25개의 DB 전체 구조. 노란 칸이 아이, 고치기, 시험, 성공 기록, 전구로 이어지는 핵심 흐름")
    text(s, px, 2.05 + h + 0.08, w, 0.55,
         [{"text": "노란 칸이 핵심 흐름입니다. 그 둘레에 커리큘럼(레벨, 개념), 섬(장소, 놀이기구, 시즌), "
                   "고장 틀, 포인트 장부가 붙어 있습니다.", "size": 12, "color": MUTED},
          {"text": "그림: 중간발표 자료 부록 7", "size": 10, "color": MUTED, "align": PP_ALIGN.RIGHT}],
         "DB 그림 설명")
    notes(s, "표는 모두 25개입니다. 가운데 노란 길이 고치기 한 번의 흐름으로, 아이가 고치기를 하고 시험을 거쳐 성공 기록이 남으면 "
             "그 기록 하나가 전구 하나가 됩니다. 둘레에 커리큘럼, 섬, 고장 틀, 포인트 장부가 붙어 있습니다.")


def s_db_decisions(prs):
    s = new_slide(prs, L_BODY, "DB 설계에서 내린 세 가지 결정")
    cards = [
        ("고치기와 자리를 나눴다",
         ["아이와 고치기는 다대다 관계입니다.",
          "'자리' 표로 풀어서, 혼자 고치기와 짝 고치기를 같은 방식으로 저장합니다."],
         "아이 ─ 자리 ─ 고치기"),
        ("같은 사실은 한 번만 저장 (정규화)",
         ["개념 모음과 포인트 잔액은 기록에서 계산하는 뷰입니다.",
          "포인트는 더하기만 하는 장부입니다."],
         "+30, −50 → 잔액은 계산"),
        ("전구 하나는 성공 기록 하나",
         ["전구의 기본키는 (줄, 자리 번호)입니다.",
          "성공 기록 하나에 전구는 최대 하나입니다 (UNIQUE)."],
         "14쌍 동시 → 중복 전구 0개"),
    ]
    w, gap, y, h = 3.83, 0.32, 1.35, 5.3
    for i, (head, body, key) in enumerate(cards):
        x = CONTENT_X + i * (w + gap)
        paras = [{"text": str(i + 1), "size": 32, "bold": True, "color": NAVY, "after": 2},
                 {"text": head, "size": 19, "bold": True, "color": NAVY, "after": 10}]
        paras += [{"text": t, "size": 16, "bullet": True, "after": 8} for t in body]
        box(s, x, y, w, h, f"결정 {i + 1}", fill=TINT, paras=paras, margin=(0.25, 0.2, 0.3, 0.2))
        box(s, x + 0.25, y + h - 1.15, w - 0.5, 0.85, f"결정 {i + 1} 요약", fill=WHITE, line=NAVY_SOFT,
            paras=[{"text": key, "size": 16, "bold": True, "color": NAVY}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.2, 0.05, 0.1, 0.05))
    notes(s, "첫째, 아이와 고치기의 다대다 관계를 자리 표로 풀어 혼자든 짝이든 같은 방식으로 저장합니다. "
             "둘째, 개념 모음과 포인트 잔액은 기록에서 계산하는 뷰로 두어 같은 사실을 두 번 저장하지 않습니다. "
             "셋째, 성공 기록 하나에 전구는 최대 하나라서 14쌍이 동시에 고쳐도 중복 전구가 생기지 않았습니다.")


def s_verification(prs):
    s = new_slide(prs, L_BODY, "검증 결과")
    text(s, CONTENT_X, 1.3, CONTENT_W, 0.5,
         [{"text": "중간 단계에서 서버, DB, AI 고장 만들기를 숫자로 확인했습니다.", "size": 18}], "검증 설명")
    tiles = [("0.05초", "30명이 동시에 해도 전구가 켜지기까지 걸린 시간"),
             ("27개", "서버 자동 테스트 모두 통과"),
             ("0개", "14쌍이 동시에 고쳤을 때 생긴 중복 전구"),
             ("83%", "AI 고장 초안 후보 1,558개 중 자동 검사를 통과한 비율")]
    gap = 0.3
    w = (CONTENT_W - 3 * gap) / 4
    for i, (num, label) in enumerate(tiles):
        x = CONTENT_X + i * (w + gap)
        box(s, x, 2.2, w, 3.3, f"검증 {num}", fill=TINT)
        text(s, x + 0.25, 2.5, w - 0.5, 1.0, [{"text": num, "size": 48, "bold": True, "color": NAVY}],
             f"검증 숫자 {num}", wrap=False)
        text(s, x + 0.25, 3.75, w - 0.5, 1.7, [{"text": label, "size": 16, "spacing": 1.25}], f"검증 설명 {num}")
    notes(s, "30명이 동시에 해도 전구는 0.05초 안에 켜졌고, 서버 자동 테스트 27개를 모두 통과했습니다. "
             "14쌍이 동시에 고쳐도 중복 전구는 0개였고, AI 고장 초안 후보 1,558개 중 83%가 자동 검사를 통과했습니다.")


def s_safety(prs):
    s = new_slide(prs, L_BODY, "안전·과몰입·운영 설계")
    rows = [
        ("안전", ["처음 만난 친구와는 음성 채팅 없이, 정해진 말로만 이야기합니다.",
                 "전화번호, 링크, 욕설은 서버가 자동으로 가리고, 신고 버튼이 있습니다."]),
        ("과몰입 방지", ["보상은 하루 3번까지만 주고, 뽑기와 연속 출석 보상은 넣지 않았습니다.",
                       "30분이 지나면 쉬자는 안내가 뜹니다."]),
    ]
    lw, rx = 2.55, 3.45
    y, h, gap = 1.35, 1.55, 0.25
    for i, (head, items) in enumerate(rows):
        yy = y + i * (h + gap)
        box(s, CONTENT_X, yy, lw, h, f"{head} 이름", fill=TINT,
            paras=[{"text": head, "size": 20, "bold": True, "color": NAVY}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
        text(s, rx, yy, CONTENT_X + CONTENT_W - rx, h,
             [{"text": t, "size": 16, "bullet": True, "after": 8} for t in items],
             f"{head} 내용", anchor=MSO_ANCHOR.MIDDLE)
    yy = y + 2 * (h + gap)
    h3 = 6.75 - yy
    box(s, CONTENT_X, yy, lw, h3, "운영 이름", fill=TINT,
        paras=[{"text": "운영", "size": 20, "bold": True, "color": NAVY},
               {"text": "새 고장 올리기", "size": 14, "color": MUTED}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.2, 0.1))
    steps = ["AI 초안", "자동 검사", "운영자 확인", "다음 날 섬에 게시"]
    sw, ag = 1.9, 0.45
    sx = rx
    for i, st in enumerate(steps):
        last = i == len(steps) - 1
        box(s, sx, yy + 0.2, sw + (0.35 if last else 0), 0.75, f"운영 단계 {i + 1}",
            fill=AMBER_BG if last else WHITE, line=AMBER if last else NAVY, line_w=1.25,
            paras=[{"text": st, "size": 15, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.05, 0, 0.05, 0))
        if not last:
            arrow(s, sx + sw + 0.07, yy + 0.575, sx + sw + ag - 0.07, yy + 0.575, f"운영 화살표 {i + 1}", width=1.5)
        sx += sw + ag
    text(s, rx, yy + 1.15, CONTENT_X + CONTENT_W - rx, 0.4,
         [{"text": "선생님은 따로 할 일이 없습니다.", "size": 16}], "운영 설명")
    notes(s, "처음 만난 친구와는 정해진 말로만 이야기하고, 전화번호·링크·욕설은 서버가 가리며 신고 버튼이 있습니다. "
             "보상은 하루 3번까지, 30분이 지나면 쉬자는 안내가 뜹니다. 새 고장은 AI 초안, 자동 검사, 운영자 확인을 거쳐 다음 날 섬에 올라갑니다.")


def s_effects(prs):
    s = new_slide(prs, L_BODY, "기대 효과와 측정 지표")
    text(s, CONTENT_X, 1.3, 7.3, 0.45, [{"text": "기대 효과", "size": 20, "bold": True, "color": NAVY}], "기대 효과 이름")
    effects = [("수업 없는 날에도 접속", "매일 새 고장이 생겨 들어올 이유가 생깁니다."),
               ("복습", "배운 내용을 다시 써 보며 익힙니다."),
               ("성취감", "고칠수록 놀이공원이 밝아지고 예뻐집니다."),
               ("회사 쪽 효과", "AI가 고장을 만들어 선생님 손이 가지 않습니다.")]
    tw, th, g = 3.6, 1.95, 0.25
    for i, (head, body) in enumerate(effects):
        x = CONTENT_X + (i % 2) * (tw + g)
        y = 1.95 + (i // 2) * (th + g)
        box(s, x, y, tw, th, f"효과 {head}", fill=TINT,
            paras=[{"text": head, "size": 19, "bold": True, "color": NAVY, "after": 8},
                   {"text": body, "size": 16, "spacing": 1.25}],
            margin=(0.25, 0.25, 0.3, 0.2))
    rx = CONTENT_X + 2 * tw + g + 0.55
    rw = CONTENT_X + CONTENT_W - rx
    text(s, rx, 1.3, rw, 0.45, [{"text": "측정 지표", "size": 20, "bold": True, "color": NAVY}], "측정 지표 이름")
    box(s, rx, 1.95, rw, 2 * th + g, "측정 지표", fill=WHITE, line=NAVY, line_w=1.25,
        paras=[{"text": t, "size": 18, "bullet": True, "after": 16} for t in
               ["수업 없는 날 접속", "끝까지 성공한 비율", "짝 찾기", "머무는 시간"]]
              + [{"text": "목표 숫자는 예상치이며, 운영을 시작하면 서버 기록으로 확인합니다.",
                  "size": 14, "color": MUTED, "before": 14, "spacing": 1.25}],
        margin=(0.3, 0.3, 0.4, 0.2))
    notes(s, "매일 새 고장이 생기니 수업 없는 날에도 들어오고, 배운 걸 다시 써 보며 복습이 되고, 고칠수록 밝아지는 놀이공원이 성취감을 줍니다. "
             "효과는 수업 없는 날 접속, 끝까지 성공한 비율, 짝 찾기, 머무는 시간으로 재며, 목표 숫자는 운영하면서 서버 기록으로 확인합니다.")


def s_plan(prs):
    s = new_slide(prs, L_BODY, "향후 계획")
    w, gap = 5.9, 0.33
    xs = [CONTENT_X, CONTENT_X + w + gap]
    y, h = 1.35, 5.35
    for x, head in zip(xs, ["수업 내용과 연결한 고장 늘리기", "도로랜드 맵 넓히기"]):
        box(s, x, y, w, h, head, fill=TINT)
        text(s, x + 0.3, y + 0.25, w - 0.6, 0.5, [{"text": head, "size": 22, "bold": True, "color": NAVY}],
             f"{head} 제목")
    # 왼쪽: 고장 만드는 흐름
    x = xs[0] + 0.3
    text(s, x, y + 0.85, w - 0.6, 0.45, [{"text": "레벨마다 배운 내용으로 새 고장을 정합니다.", "size": 16}], "고장 늘리기 설명")
    steps = ["레벨별 새 고장 정하기", "AI가 초안 만들기", "자동 검사로 거르기", "도로랜드에 올리기"]
    sy, sh, sg = y + 1.5, 0.5, 0.25
    for i, st in enumerate(steps):
        box(s, x, sy, 3.6, sh, f"고장 늘리기 단계 {i + 1}", fill=WHITE, line=NAVY, line_w=1.25,
            paras=[{"text": st, "size": 15, "bold": True, "color": NAVY}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.2, 0, 0.1, 0))
        if i < len(steps) - 1:
            arrow(s, x + 1.8, sy + sh + 0.04, x + 1.8, sy + sh + sg - 0.04, f"고장 늘리기 화살표 {i + 1}", width=1.5)
        sy += sh + sg
    text(s, x, y + h - 0.7, w - 0.6, 0.45, [{"text": "배운 만큼 고칠 고장이 늘어납니다.", "size": 16, "bold": True}],
         "고장 늘리기 결과")
    # 오른쪽: 맵 넓히기
    x = xs[1] + 0.3
    text(s, x, y + 0.85, w - 0.6, 0.45, [{"text": "지금 고칠 수 있는 곳", "size": 16}], "지금 고칠 곳 이름")
    for i, ride in enumerate(["관람차", "롤러코스터", "하모니아"]):
        box(s, x + i * 1.75, y + 1.4, 1.6, 0.6, f"지금 {ride}", fill=AMBER_BG, line=AMBER, line_w=1.25,
            paras=[{"text": ride, "size": 15, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.05, 0, 0.05, 0))
    arrow(s, x + 2.55, y + 2.1, x + 2.55, y + 2.6, "맵 넓히기 화살표", width=1.5)
    box(s, x, y + 2.7, w - 0.6, 1.0, "다음에 열 곳", fill=WHITE, line=NAVY, line_w=1.25,
        dash=MSO_LINE_DASH_STYLE.DASH,
        paras=[{"text": "회사 도로랜드 지도의 장소와 놀이기구를", "size": 16, "color": NAVY, "spacing": 1.2},
               {"text": "하나씩 고칠 곳으로 엽니다.", "size": 16, "color": NAVY, "spacing": 1.2}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0.05, 0.4, 0.05))
    text(s, x, y + h - 0.7, w - 0.6, 0.45, [{"text": "맵이 넓어질수록 고칠 곳도 늘어납니다.", "size": 16, "bold": True}],
         "맵 넓히기 결과")
    notes(s, "앞으로 두 가지를 넓힙니다. 레벨마다 배운 내용으로 새 고장을 정해 AI 초안과 자동 검사를 거쳐 올리고, "
             "지금의 관람차·롤러코스터·하모니아에 더해 회사 도로랜드 지도의 장소와 놀이기구를 하나씩 고칠 곳으로 엽니다.")


def s_end(prs):
    s = prs.slides.add_slide(layout(prs, L_END))
    for ph in s.placeholders:
        if ph.placeholder_format.idx == 10:
            ph.text_frame.text = "데베이야, IC-PBL M유형 중간보고서"
    text(s, 3.67, 5.27, 6.0, 0.6,
         [{"text": "감사합니다", "size": 26, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
         "감사합니다", anchor=MSO_ANCHOR.MIDDLE)
    notes(s, "들어 주셔서 감사합니다. 질문 받겠습니다.")


# ---------------------------------------------------------------- 저장
def save_deterministic(prs, out):
    buf = io.BytesIO()
    prs.save(buf)
    buf.seek(0)
    with zipfile.ZipFile(buf) as zin, zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zout:
        for info in zin.infolist():
            zi = zipfile.ZipInfo(info.filename, date_time=(1980, 1, 1, 0, 0, 0))
            zi.compress_type = zipfile.ZIP_DEFLATED
            zi.external_attr = 0o644 << 16
            zout.writestr(zi, zin.read(info.filename))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("form", nargs="?", default=str(FORM), help="학교 양식 pptx (읽기만 한다)")
    ap.add_argument("-o", "--out", default=str(OUT))
    ap.add_argument("--deck", default=str(DECK), help="그림을 가져올 중간발표 pptx")
    a = ap.parse_args()

    with zipfile.ZipFile(a.deck) as dz:
        # 3840x2160 원본에서 발표용 꼬리표·제목·쪽 표시를 빼고 본문만 자른다
        idea_png, idea_ratio = crop(dz, "ppt/media/image3.png", (200, 540, 3640, 1690))
        db_png, db_ratio = crop(dz, "ppt/media/image17.png", (250, 470, 3600, 1910))

    prs = Presentation(a.form)
    assert len(prs.slides) == 1, "양식에는 표지 한 장만 있어야 합니다"

    s_toc(prs)
    s_divider(prs, "1. 과제 개요", "먼저 과제의 배경과 목표, 해결 방안, 수업과의 연결을 말씀드립니다.")
    s_background(prs)
    s_solution(prs, idea_png, idea_ratio)
    s_class_link(prs)
    s_divider(prs, "2. 중간 수행 내용", "다음은 중간까지 구현한 기능과 시스템 구조, DB 설계, 검증 결과입니다.")
    s_built(prs)
    s_architecture(prs)
    s_db_overview(prs, db_png, db_ratio)
    s_db_decisions(prs)
    s_verification(prs)
    s_safety(prs)
    s_divider(prs, "3. 기대 효과와 향후 계획", "마지막으로 기대 효과와 측정 지표, 향후 계획입니다.")
    s_effects(prs)
    s_plan(prs)
    s_end(prs)

    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    save_deterministic(prs, a.out)
    print(f"{a.out}  ({len(prs.slides)}장)")


if __name__ == "__main__":
    main()
