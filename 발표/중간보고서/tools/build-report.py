#!/usr/bin/env python3
"""IC-PBL M유형 중간보고서 덱을 학교 양식에서 다시 만든다.

양식(표지 1장이 채워진 학교 pptx)을 열어 표지는 그대로 두고, 양식의 슬라이드 레이아웃으로
본문 슬라이드를 덧붙인다. 그림은 중간발표 덱(도로랜드-중간발표.pptx)의 그림을 잘라 쓴다.

    python tools/build-report.py [양식.pptx] [-o 출력.pptx] [--deck 중간발표.pptx]

같은 입력이면 같은 바이트가 나온다(zip 안 날짜를 1980-01-01로 고정).
"""
import argparse
import io
import math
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
# 양식은 저장소 안에 둔다 — 노트북에서 clone 만 하면 그대로 다시 만들 수 있게
FORM = HERE / "양식" / "[양식]기업명-IC-PBL M유형_중간보고서_표지(과제명)-2026년.pptx"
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

# 멘토 피드백 답이 실린 쪽 (표지 = 1쪽). main() 끝에서 제목으로 맞는지 확인한다.
PAGE = {"수업 분리": 16, "친구 모으기": 17, "협동 판별": 18, "시즌": 19, "튜토리얼": 20}
PAGE_TITLE = {"수업 분리": "콘텐츠를 수업과 분리",
              "친구 모으기": "오픈월드와 친구 모으기",
              "협동 판별": "파티에서 '같이 고쳤는지' 판별",
              "시즌": "시즌 설계: 주기와 고칠 곳",
              "튜토리얼": "막히는 아이와 튜토리얼"}

# 응답 꼬리표: 구현됨 = 남색 채움, 계획 = 남색 테두리
TAG_W, TAG_H = 1.15, 0.3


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


def tag(slide, x, y, kind, name):
    """'구현됨' / '계획' / '계획(제안)' 꼬리표. 모두 같은 폭."""
    done = kind == "구현됨"
    sp = box(slide, x, y, TAG_W, TAG_H, name, fill=NAVY if done else WHITE,
             line=None if done else NAVY, line_w=1.0, shape=MSO_SHAPE.ROUNDED_RECTANGLE,
             paras=[{"text": kind, "size": 11, "bold": True, "color": WHITE if done else NAVY,
                     "align": PP_ALIGN.CENTER}],
             anchor=MSO_ANCHOR.MIDDLE, margin=(0, 0, 0, 0))
    sp.adjustments[0] = 0.5
    return sp


def est_lines(s, size, width):
    """대략 몇 줄로 접힐지 (미리보기 글꼴이 더 넓어 10% 여유)."""
    em = size / 72
    w = 0.0
    for ch in s:
        if "가" <= ch <= "힣" or ch in "·…→─★":
            w += em
        elif ch == " ":
            w += em * 0.3
        else:
            w += em * 0.55
    return max(1, math.ceil(w * 1.1 / width))


def tagged(slide, x, y, w, items, name, size=15, gap=0.2, step=None):
    """[(꼬리표, 글)] 을 위에서부터 쌓고, 끝난 y 를 돌려준다. 꼬리표가 None 이면 글만."""
    tx, tw = x + TAG_W + 0.15, w - TAG_W - 0.15
    for i, (kind, body) in enumerate(items):
        if kind:
            tag(slide, x, y + 0.02, kind, f"{name} 꼬리표 {i + 1}")
        lines = est_lines(body, size, tw)
        h = lines * size * 1.25 / 72 + 0.05
        text(slide, tx, y, tw, h, [{"text": body, "size": size, "spacing": 1.15}], f"{name} {i + 1}")
        y += step if step else max(h, TAG_H + 0.05) + gap
    return y


def mentor_line(slide, body, y=1.22):
    """그 장이 답하는 멘토 의견 한 줄."""
    box(slide, CONTENT_X, y, CONTENT_W, 0.55, "멘토 의견", fill=TINT,
        paras=[{"runs": [("멘토 의견   ", {"bold": True, "color": NAVY}), (body, {"color": INK})], "size": 15}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0.05, 0.25, 0.05))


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
        ("3", "멘토 피드백과 반영 계획", "피드백 요약, 수업과 분리, 친구 모으기, 협동 판별, 시즌 설계, 튜토리얼"),
        ("4", "기대 효과와 향후 계획", "기대 효과와 측정 지표, 향후 계획"),
    ]
    for i, (n, head, sub) in enumerate(rows):
        y = 1.45 + i * 1.3
        box(s, 1.0, y, 0.8, 0.8, f"목차 번호 {n}", fill=NAVY, shape=MSO_SHAPE.OVAL,
            paras=[{"text": n, "size": 24, "bold": True, "color": WHITE, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0, 0, 0, 0))
        text(s, 2.15, y - 0.05, 10.0, 0.5, [{"text": head, "size": 24, "bold": True, "color": NAVY}],
             f"목차 {n} 제목")
        text(s, 2.15, y + 0.5, 10.0, 0.4, [{"text": sub, "size": 16, "color": MUTED}], f"목차 {n} 내용")
    notes(s, "보고서는 과제 개요, 중간까지 수행한 내용, 멘토 피드백과 반영 계획, 기대 효과와 향후 계획의 네 부분으로 되어 있습니다.")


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
        y = 2.0 + i * 1.37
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
    text(s, CONTENT_X, 6.05, CONTENT_W, 0.7,
         [{"text": "중간발표에서는 관람차 조명 고장을 친구와 함께 고치는 과정을 직접 시연했습니다.",
           "size": 14, "color": MUTED, "after": 4},
          {"text": f"→ 멘토 피드백 반영: 개념 단위로 분리 (3. 멘토 피드백과 반영 계획, {PAGE['수업 분리']}쪽)",
           "size": 14, "bold": True, "color": NAVY}], "시연 설명")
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


def s_fb_summary(prs):
    s = new_slide(prs, L_BODY, "중간발표 멘토 피드백")
    # 왼쪽: 좋았던 점 + 꼬리표 읽는 법
    lw = 3.75
    box(s, CONTENT_X, 1.3, lw, 2.6, "좋았던 점", fill=TINT,
        paras=[{"text": "좋았던 점", "size": 20, "bold": True, "color": NAVY, "after": 10},
               {"text": "2인 협동 구조: 회로·코드 분담", "size": 16, "bullet": True, "after": 8},
               {"text": "함께 이루는 공동 목표", "size": 16, "bullet": True}],
        margin=(0.25, 0.25, 0.3, 0.2))
    text(s, CONTENT_X, 4.25, lw, 0.4, [{"text": "다음 장부터 답마다 붙인 꼬리표", "size": 14, "color": MUTED}],
         "꼬리표 설명 제목")
    tag(s, CONTENT_X, 4.75, "구현됨", "범례 구현됨")
    text(s, CONTENT_X + TAG_W + 0.15, 4.72, lw - TAG_W - 0.15, 0.4,
         [{"text": "지금 돌아가는 것", "size": 14}], "범례 구현됨 설명", anchor=MSO_ANCHOR.MIDDLE)
    tag(s, CONTENT_X, 5.25, "계획", "범례 계획")
    text(s, CONTENT_X + TAG_W + 0.15, 5.22, lw - TAG_W - 0.15, 0.4,
         [{"text": "앞으로 만들 것", "size": 14}], "범례 계획 설명", anchor=MSO_ANCHOR.MIDDLE)
    # 오른쪽: 보완할 점 7가지와 답하는 쪽
    rx = CONTENT_X + lw + 0.4
    rw = CONTENT_X + CONTENT_W - rx
    text(s, rx, 1.3, rw - 1.6, 0.45, [{"text": "보완할 점", "size": 20, "bold": True, "color": NAVY}], "보완할 점 제목")
    text(s, rx + rw - 1.6, 1.33, 1.6, 0.4,
         [{"text": "답하는 쪽", "size": 14, "color": MUTED, "align": PP_ALIGN.RIGHT}], "답하는 쪽 제목")
    rows = [("수업과 콘텐츠 분리", "수업 분리"),
            ("오픈월드와 친구 모으기 (파티·서버, 같은 반 초대)", "친구 모으기"),
            ("시즌 초기화 주기의 이유", "시즌"),
            ("시즌마다 고칠 곳", "시즌"),
            ("파티에서 같이 고쳤는지 판별", "협동 판별"),
            ("배선 등 막히는 아이 대책", "튜토리얼"),
            ("튜토리얼", "튜토리얼")]
    rh, rg, y = 0.58, 0.1, 1.9
    for i, (item, key) in enumerate(rows):
        box(s, rx, y, rw, rh, f"보완할 점 {i + 1}", fill=TINT,
            paras=[{"text": item, "size": 16}], anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0, 1.3, 0))
        text(s, rx + rw - 1.25, y, 1.05, rh,
             [{"text": f"{PAGE[key]}쪽", "size": 16, "bold": True, "color": NAVY, "align": PP_ALIGN.RIGHT}],
             f"보완할 점 {i + 1} 쪽", anchor=MSO_ANCHOR.MIDDLE)
        y += rh + rg
    notes(s, "멘토는 두 아이가 회로와 코드를 나눠 맡고 공동 목표를 향하는 협동 구조를 좋게 보았습니다. "
             "보완할 점 일곱 가지는 다음 장부터 하나씩 답하고, 이미 돌아가는 것은 '구현됨', 앞으로 만들 것은 '계획'으로 나눠 표시했습니다.")


def s_fb_class(prs):
    s = new_slide(prs, L_BODY, PAGE_TITLE["수업 분리"])
    mentor_line(s, "수업 내용과 연관지어 구성하면 운영 관점에서 관리하기 어렵다.")
    # 왼쪽: 바꿀 구조 그림 (계획)
    text(s, CONTENT_X, 2.05, 3.0, 0.4, [{"text": "바꿀 구조", "size": 18, "bold": True, "color": NAVY}],
         "바꿀 구조 제목", anchor=MSO_ANCHOR.MIDDLE)
    tag(s, CONTENT_X + 1.55, 2.1, "계획", "바꿀 구조 꼬리표")
    pw, bx, bw = 2.0, 3.3, 2.9
    concepts = ["초음파 센서", "빛 센서", "적외선 센서", "…"]
    py = 2.65
    for i, c in enumerate(concepts):
        box(s, CONTENT_X, py + i * 0.62, pw, 0.48, f"개념 꼬리표 {i + 1}", fill=WHITE, line=NAVY, line_w=1.25,
            shape=MSO_SHAPE.ROUNDED_RECTANGLE,
            paras=[{"text": c, "size": 15, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.05, 0, 0.05, 0))
        arrow(s, CONTENT_X + pw + 0.08, py + i * 0.62 + 0.24, bx - 0.08, py + i * 0.62 + 0.24,
              f"개념 화살표 {i + 1}", width=1.25)
    box(s, bx, py, bw, 3 * 0.62 + 0.48, "공용 고장 모음", fill=NAVY,
        paras=[{"text": "공용 고장 모음", "size": 18, "bold": True, "color": WHITE, "after": 6},
               {"text": "개념 꼬리표만 단다", "size": 14, "color": WHITE, "after": 2},
               {"text": "언제든 열려 있다", "size": 14, "color": WHITE}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0.1, 0.2, 0.1))
    ly = py + 4 * 0.62 + 0.2
    box(s, CONTENT_X, ly, pw, 0.9, "아이 레벨", fill=TINT,
        paras=[{"text": "아이 레벨", "size": 15, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.05, 0, 0.05, 0))
    arrow(s, CONTENT_X + pw + 0.08, ly + 0.45, bx - 0.08, ly + 0.45, "레벨 화살표", width=1.25)
    box(s, bx, ly, bw, 0.9, "레벨 쓰임", fill=TINT,
        paras=[{"text": "'복습'·'미리 보기' 표시", "size": 14, "color": NAVY, "after": 2},
               {"text": "난이도 추천에만", "size": 14, "color": NAVY}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.2, 0.05, 0.2, 0.05))
    # 오른쪽: 답
    rx = 6.75
    tagged(s, rx, 2.1, CONTENT_X + CONTENT_W - rx, [
        ("계획", "고장은 수업 회차가 아니라 '개념'(초음파 센서·빛 센서·적외선…) 꼬리표만 단 공용 고장 모음으로 "
                "운영합니다. 수업 일정과 상관없이 언제든 열려 있습니다."),
        ("계획", "아이의 레벨은 '복습'/'미리 보기' 표시와 난이도 추천에만 씁니다."),
        ("구현됨", "DB에 커리큘럼(레벨·개념) 표와 고장 틀이 따로 있어, 고장은 개념에만 연결하면 됩니다."),
        ("구현됨", "새 고장은 AI 초안 → 자동 검사 → 운영자 확인을 거칩니다. 후보 1,558개 중 83%가 통과했고, "
                  "수업 담당 선생님 손이 가지 않습니다."),
    ], "수업 분리 답")
    notes(s, "고장을 수업 회차에 묶지 않고, 개념 꼬리표만 단 공용 고장 모음으로 운영하겠습니다. "
             "DB에는 이미 커리큘럼 표와 고장 틀이 따로 있어 연결만 바꾸면 되고, 새 고장은 AI 초안과 자동 검사, 운영자 확인을 거쳐 선생님 손이 가지 않습니다.")


def s_fb_world(prs):
    s = new_slide(prs, L_BODY, PAGE_TITLE["친구 모으기"])
    mentor_line(s, "오픈월드로 가져가고, 파티·서버로 함께할 친구를 모을 수 있게. 같은 반 친구는 더 쉽게 초대.")
    lw = 4.9
    text(s, CONTENT_X, 2.05, lw, 0.4, [{"text": "지금 있는 섬", "size": 18, "bold": True, "color": NAVY}],
         "지금 있는 섬 제목", anchor=MSO_ANCHOR.MIDDLE)
    box(s, CONTENT_X, 2.6, lw, 1.45, "장소 카드 수", fill=AMBER_BG, line=AMBER, line_w=1.5,
        paras=[{"text": "40곳", "size": 40, "bold": True, "color": NAVY, "after": 2},
               {"text": "회사 도로랜드 지도 크기의 섬, 장소 카드", "size": 14, "color": MUTED}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.05, 0.2, 0.05))
    tagged(s, CONTENT_X, 4.3, lw, [
        ("구현됨", "회사 도로랜드 지도 크기로 넓힌 섬에 장소 카드 40곳. 어디로든 걸어가고 지도(M)로 이동합니다."),
        ("구현됨", "같은 곳에 있는 친구와 채팅합니다."),
    ], "지금 있는 섬")
    rx = CONTENT_X + lw + 0.45
    rw = CONTENT_X + CONTENT_W - rx
    text(s, rx, 2.05, rw, 0.4, [{"text": "함께할 친구 모으기", "size": 18, "bold": True, "color": NAVY}],
         "친구 모으기 제목", anchor=MSO_ANCHOR.MIDDLE)
    cards = [("파티 맺기", "친구와 묶여 섬을 같이 다니며 아무 고장이나 함께 고칩니다."),
             ("같은 반 친구 초대", "도로버스 반 정보로 같은 반 친구가 목록에 바로 떠서, 한 번에 초대합니다."),
             ("모르는 친구", "지금처럼 짝 찾기로 묶습니다.")]
    cy, ch, cg = 2.6, 1.25, 0.2
    for i, (head, body) in enumerate(cards):
        box(s, rx, cy, rw, ch, f"친구 모으기 {head}", fill=TINT)
        tag(s, rx + 0.25, cy + 0.2, "계획", f"친구 모으기 꼬리표 {i + 1}")
        text(s, rx + 0.25 + TAG_W + 0.2, cy + 0.15, rw - TAG_W - 0.7, 0.4,
             [{"text": head, "size": 18, "bold": True, "color": NAVY}], f"친구 모으기 {head} 제목")
        text(s, rx + 0.25, cy + 0.62, rw - 0.55, 0.55, [{"text": body, "size": 15}], f"친구 모으기 {head} 설명")
        cy += ch + cg
    notes(s, "섬은 이미 회사 도로랜드 지도 크기로 넓혀 장소 카드 40곳을 걸어 다닐 수 있고, 같은 곳의 친구와 채팅합니다. "
             "여기에 파티 맺기와 같은 반 친구 한 번에 초대하기를 더하고, 모르는 친구와는 지금처럼 짝 찾기로 묶겠습니다.")


def s_fb_party(prs):
    s = new_slide(prs, L_BODY, PAGE_TITLE["협동 판별"])
    box(s, CONTENT_X, 1.22, CONTENT_W, 0.55, "문제", fill=TINT,
        paras=[{"runs": [("문제   ", {"bold": True, "color": NAVY}),
                         ("파티를 맺은 상태에서 정말 함께 고쳤는지, 가만히 있어도 고친 것으로 인정되는지", {})],
                "size": 15}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.25, 0.05, 0.25, 0.05))
    lw = 6.2
    tagged(s, CONTENT_X, 2.15, lw, [
        ("구현됨", "연습 고장이 아니면 두 자리가 모두 차야 가상 시험을 할 수 있습니다."),
        ("구현됨", "★2 이상 고장은 한 손만 고쳐서는 풀리지 않게 만들고, 고장마다 자동 검사로 확인합니다."),
        ("계획", "시험 기록에 자리마다 '내가 바꾼 칩·배선'을 남깁니다. 아무것도 바꾸지 않은 자리는 "
                "성공 기록·보상·순위에서 뺍니다."),
    ], "협동 판별 답")
    # 오른쪽: 자리별 인정 그림 (계획)
    rx = CONTENT_X + lw + 0.45
    rw = CONTENT_X + CONTENT_W - rx
    text(s, rx, 2.1, 2.6, 0.4, [{"text": "자리별 인정 (예)", "size": 18, "bold": True, "color": NAVY}],
         "자리별 인정 제목", anchor=MSO_ANCHOR.MIDDLE)
    tag(s, rx + 2.55, 2.15, "계획", "자리별 인정 꼬리표")
    seats = [("코딩 손 자리", "바꾼 칩이 있음", "성공 기록·보상·순위에 인정", True),
             ("전선 손 자리", "바꾼 것이 없음", "성공 기록·보상·순위에서 제외", False)]
    sw, aw = 2.1, 0.45
    for i, (seat, did, result, ok) in enumerate(seats):
        y = 2.7 + i * 1.25
        box(s, rx, y, sw, 1.0, f"자리 {i + 1}", fill=WHITE, line=NAVY, line_w=1.25,
            paras=[{"text": seat, "size": 15, "bold": True, "color": NAVY, "after": 2},
                   {"text": did, "size": 14}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.2, 0.05, 0.1, 0.05))
        arrow(s, rx + sw + 0.07, y + 0.5, rx + sw + aw - 0.07, y + 0.5, f"자리 {i + 1} 화살표", width=1.5)
        box(s, rx + sw + aw, y, rw - sw - aw, 1.0, f"자리 {i + 1} 결과",
            fill=AMBER_BG if ok else TINT, line=AMBER if ok else None, line_w=1.25,
            paras=[{"text": result, "size": 15, "bold": ok, "color": NAVY}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.2, 0.05, 0.2, 0.05))
    box(s, rx, 5.35, rw, 1.3, "파티와 인정", fill=NAVY,
        paras=[{"text": "파티는 '같이 들어가는 사이'일 뿐,", "size": 16, "bold": True, "color": WHITE, "after": 4},
               {"text": "인정은 자리에서 한 행동으로 합니다.", "size": 16, "bold": True, "color": WHITE}],
        anchor=MSO_ANCHOR.MIDDLE, margin=(0.3, 0.1, 0.3, 0.1))
    notes(s, "지금도 연습 고장이 아니면 두 자리가 다 차야 시험할 수 있고, ★2 이상 고장은 한 손만으로는 풀리지 않게 자동 검사로 확인합니다. "
             "여기에 자리마다 바꾼 칩과 배선을 기록해, 아무것도 바꾸지 않은 자리는 성공 기록과 보상, 순위에서 빼겠습니다.")


def s_fb_season(prs):
    s = new_slide(prs, L_BODY, PAGE_TITLE["시즌"])
    mentor_line(s, "시즌 초기화 주기의 이유, 그리고 시즌마다 고칠 곳이 다른지(가을 내내 관람차만인지) 설명이 부족하다.")
    text(s, CONTENT_X, 1.95, CONTENT_W, 0.4,
         [{"runs": [("시즌 하나 = 12주 = 레벨 하나. ", {"bold": True, "color": NAVY}),
                    ("회사 DLS 과정이 레벨마다 12주, 2년에 8레벨이라 2년 = 8시즌입니다.", {})],
           "size": 16}], "시즌 주기 설명")
    g = 0.12
    bw = (CONTENT_W - 7 * g) / 8
    goals = ["관람차", "사파리", "롤러코스터", "…"]
    for i in range(8):
        x = CONTENT_X + i * (bw + g)
        box(s, x, 2.5, bw, 0.8, f"시즌 {i + 1}", fill=TINT,
            paras=[{"text": f"레벨 {i + 1}", "size": 15, "bold": True, "color": NAVY,
                    "align": PP_ALIGN.CENTER, "after": 1},
                   {"text": "12주", "size": 14, "color": MUTED, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0.03, 0, 0.03, 0))
        if i < len(goals):
            box(s, x, 3.42, bw, 0.45, f"공동 목표 {i + 1}", fill=AMBER_BG if goals[i] != "…" else WHITE,
                line=AMBER if goals[i] != "…" else None, line_w=1.25,
                paras=[{"text": goals[i], "size": 14, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
                anchor=MSO_ANCHOR.MIDDLE, margin=(0.03, 0, 0.03, 0))
    gx = CONTENT_X + 4 * (bw + g)
    text(s, gx, 3.42, CONTENT_X + CONTENT_W - gx, 0.45,
         [{"text": "← 시즌마다 한 곳씩 바뀌는 섬 공동 목표 장소 (예)", "size": 14, "color": MUTED}],
         "공동 목표 설명", anchor=MSO_ANCHOR.MIDDLE)
    cw = (CONTENT_W - 0.3) / 2
    cy, chh = 4.15, 2.55
    box(s, CONTENT_X, cy, cw, chh, "시즌마다 고칠 곳", fill=TINT,
        paras=[{"text": "시즌마다 고칠 곳", "size": 18, "bold": True, "color": NAVY, "after": 8},
               {"text": "모든 고장은 언제든 풀 수 있습니다.", "size": 15, "bullet": True, "after": 6},
               {"text": "관람차는 그 시즌의 공동 목표일 뿐입니다. 가을 내내 관람차만 고치는 것이 아니라, "
                        "다른 곳도 계속 고칠 수 있습니다.", "size": 15, "bullet": True}],
        margin=(0.25, 0.2, 0.3, 0.15))
    rx = CONTENT_X + cw + 0.3
    box(s, rx, cy, cw, chh, "시즌이 끝나면", fill=TINT,
        paras=[{"text": "시즌이 끝나면", "size": 18, "bold": True, "color": NAVY, "after": 8},
               {"text": "기여도·순위만 초기화합니다.", "size": 15, "bullet": True, "after": 6},
               {"text": "살린 장소와 켠 전구는 그대로 남습니다.", "size": 15, "bullet": True}],
        margin=(0.25, 0.2, 0.3, 0.15))
    tagged(s, rx + 0.25, cy + 1.55, cw - 0.5, [
        ("계획(제안)", "초기화 이유: 시즌마다 새로 들어오는 1년차도 다음 시즌 순위에 다시 설 수 있게."),
    ], "초기화 이유")
    notes(s, "시즌 하나는 12주, 레벨 하나에 맞췄습니다. 시즌마다 섬의 공동 목표 장소가 바뀌지만 모든 고장은 언제든 풀 수 있고, "
             "시즌이 끝나면 기여도와 순위만 초기화해 새로 들어온 1년차도 다시 순위에 설 수 있게 하자는 것이 저희 제안입니다.")


def s_fb_stuck(prs):
    s = new_slide(prs, L_BODY, PAGE_TITLE["튜토리얼"])
    mentor_line(s, "배선을 못 하는 아이처럼 막히는 부분은 분명히 생긴다. 해소 방법과 튜토리얼이 필요하다.")
    lw = 5.0
    text(s, CONTENT_X, 2.05, lw, 0.4, [{"text": "지금 있는 도움", "size": 18, "bold": True, "color": NAVY}],
         "지금 있는 도움 제목", anchor=MSO_ANCHOR.MIDDLE)
    tagged(s, CONTENT_X, 2.65, lw, [
        ("구현됨", "혼자 연습하는 ★1 고장. 관람차는 코드 칩 하나만 고치면 풀립니다."),
        ("구현됨", "가상 시험이 문제 있는 칸에서 멈춰 위치를 알려 줍니다. 벌점은 없습니다."),
        ("구현됨", "빠른 말로 짝에게 부탁합니다. “긴 다리가 +야. 뒤집어 줘”"),
    ], "지금 있는 도움", step=1.05)
    rx = CONTENT_X + lw + 0.45
    rw = CONTENT_X + CONTENT_W - rx
    text(s, rx, 2.05, rw, 0.4, [{"text": "더할 도움", "size": 18, "bold": True, "color": NAVY}],
         "더할 도움 제목", anchor=MSO_ANCHOR.MIDDLE)

    def flow(y, steps, name, w):
        ag = 0.4
        x = rx
        for i, st in enumerate(steps):
            box(s, x, y, w, 0.62, f"{name} {i + 1}", fill=WHITE, line=NAVY, line_w=1.25,
                paras=[{"text": st, "size": 14, "bold": True, "color": NAVY, "align": PP_ALIGN.CENTER}],
                anchor=MSO_ANCHOR.MIDDLE, margin=(0.05, 0, 0.05, 0))
            if i < len(steps) - 1:
                arrow(s, x + w + 0.06, y + 0.31, x + w + ag - 0.06, y + 0.31, f"{name} 화살표 {i + 1}", width=1.5)
            x += w + ag

    tag(s, rx, 2.67, "계획", "튜토리얼 꼬리표")
    text(s, rx + TAG_W + 0.15, 2.6, rw - TAG_W - 0.15, 0.42,
         [{"text": "튜토리얼: 첫 접속 때", "size": 15, "bold": True}], "튜토리얼 이름", anchor=MSO_ANCHOR.MIDDLE)
    flow(3.15, ["개념 카드 30초", "연습 고장 따라 하기", "첫 짝 고치기"], "튜토리얼 단계", (rw - 0.8) / 3)
    tag(s, rx, 4.12, "계획", "힌트 꼬리표")
    text(s, rx + TAG_W + 0.15, 4.05, rw - TAG_W - 0.15, 0.42,
         [{"text": "힌트 두 단계", "size": 15, "bold": True}], "힌트 이름", anchor=MSO_ANCHOR.MIDDLE)
    flow(4.6, ["어디를 볼까", "무엇을 할까"], "힌트 단계", (rw - 0.4) / 2)
    tagged(s, rx, 5.55, rw, [
        ("계획", "배선이 어려운 아이는 코딩 손부터 시작하고, 배선 손은 먼저 배운 선배(2년차)와 짝지어 줍니다."),
    ], "배선 도움")
    notes(s, "지금도 혼자 연습하는 ★1 고장, 문제 칸에서 멈추는 가상 시험, 짝에게 부탁하는 빠른 말이 있습니다. "
             "여기에 첫 접속 튜토리얼과 두 단계 힌트를 더하고, 배선이 어려운 아이는 코딩 손부터 시작해 2년차 선배와 짝짓겠습니다.")


def s_plan(prs):
    s = new_slide(prs, L_BODY, "향후 계획: 피드백 반영 우선순위")
    rows = [("튜토리얼·힌트",
             "첫 접속 튜토리얼(개념 카드 → 연습 고장 → 첫 짝 고치기)과 두 단계 힌트",
             f"{PAGE['튜토리얼']}쪽"),
            ("파티·같은 반 초대 + 협동 판별",
             "파티 맺기, 같은 반 친구 한 번에 초대, 자리마다 바꾼 칩·배선을 남겨 인정",
             f"{PAGE['친구 모으기']}·{PAGE['협동 판별']}쪽"),
            ("개념 단위 고장 모음",
             "수업 회차가 아니라 개념 꼬리표로 운영하고, 레벨은 표시와 난이도 추천에만",
             f"{PAGE['수업 분리']}쪽"),
            ("섬 넓히기와 시즌 공동 목표",
             "회사 도로랜드 지도의 장소를 하나씩 고칠 곳으로 열고, 시즌마다 공동 목표를 둔다",
             f"{PAGE['시즌']}쪽")]
    y, h, g = 1.3, 1.2, 0.18
    for i, (head, body, ref) in enumerate(rows):
        yy = y + i * (h + g)
        box(s, CONTENT_X, yy, CONTENT_W, h, f"우선순위 {i + 1}", fill=TINT)
        box(s, CONTENT_X + 0.3, yy + (h - 0.7) / 2, 0.7, 0.7, f"우선순위 번호 {i + 1}", fill=NAVY,
            shape=MSO_SHAPE.OVAL,
            paras=[{"text": str(i + 1), "size": 22, "bold": True, "color": WHITE, "align": PP_ALIGN.CENTER}],
            anchor=MSO_ANCHOR.MIDDLE, margin=(0, 0, 0, 0))
        text(s, CONTENT_X + 1.3, yy + 0.16, 8.0, 0.9,
             [{"text": head, "size": 20, "bold": True, "color": NAVY, "after": 4},
              {"text": body, "size": 15}], f"우선순위 {i + 1} 내용")
        tag(s, CONTENT_X + CONTENT_W - 2.55, yy + (h - TAG_H) / 2, "계획", f"우선순위 꼬리표 {i + 1}")
        text(s, CONTENT_X + CONTENT_W - 1.3, yy, 1.05, h,
             [{"text": ref, "size": 15, "bold": True, "color": NAVY, "align": PP_ALIGN.RIGHT}],
             f"우선순위 {i + 1} 쪽", anchor=MSO_ANCHOR.MIDDLE)
    notes(s, "멘토 피드백을 반영해 앞으로 할 일을 우선순위로 정리했습니다. "
             "막히는 아이를 돕는 튜토리얼과 힌트를 먼저 만들고, 파티와 협동 판별, 개념 단위 고장 모음, 섬 넓히기와 시즌 공동 목표 순으로 진행합니다.")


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
    s_divider(prs, "3. 멘토 피드백과 반영 계획",
              "중간발표 뒤 멘토가 준 피드백과, 각 항목에 대한 답을 구현된 것과 계획으로 나눠 말씀드립니다.")
    s_fb_summary(prs)
    s_fb_class(prs)
    s_fb_world(prs)
    s_fb_party(prs)
    s_fb_season(prs)
    s_fb_stuck(prs)
    s_divider(prs, "4. 기대 효과와 향후 계획", "마지막으로 기대 효과와 측정 지표, 피드백을 반영한 향후 계획입니다.")
    s_effects(prs)
    s_plan(prs)
    s_end(prs)

    # 피드백 표·캡션에 적은 쪽 번호가 실제 슬라이드와 맞는지
    for key, page in PAGE.items():
        got = prs.slides[page - 1].shapes.title.text
        assert got == PAGE_TITLE[key], f"{page}쪽 제목이 '{got}' (기대: '{PAGE_TITLE[key]}')"

    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    save_deterministic(prs, a.out)
    print(f"{a.out}  ({len(prs.slides)}장)")


if __name__ == "__main__":
    main()
