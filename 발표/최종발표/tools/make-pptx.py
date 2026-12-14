# 제출용 PPTX: export.mjs 가 찍은 장 그림(1920×1080)을 한 장에 하나씩 꽉 채우고, 발표 노트를 넣는다.
# 시연 장은 그림을 누르면 유튜브가 열리게 하고, 링크 글씨 자리에도 링크를 건다.
#   <python-pptx 있는 파이썬> 발표/최종발표/tools/make-pptx.py <export 폴더>  → <export>/최종발표.pptx
import json, sys, os, glob
from pptx import Presentation
from pptx.util import Emu, Pt

OUT = sys.argv[1]
YOUTUBE = 'https://youtu.be/QljAHjDE2uk'
notes = {n['id']: n['note'] for n in json.load(open(os.path.join(OUT, 'notes.json'), encoding='utf-8'))}
prs = Presentation()
prs.slide_width, prs.slide_height = Emu(12192000), Emu(6858000)   # 16:9 (13.333 × 7.5 in)
blank = prs.slide_layouts[6]
for img in sorted(glob.glob(os.path.join(OUT, 'slides', '*.jpg'))):
    sid = os.path.basename(img)[3:-4]
    s = prs.slides.add_slide(blank)
    pic = s.shapes.add_picture(img, 0, 0, prs.slide_width, prs.slide_height)
    if sid == 'demo':
        pic.click_action.hyperlink.address = YOUTUBE
        # 링크 글씨(youtu.be/…) 자리 위에 보이지 않는 글상자 — 발표 모드에서 그 글씨를 누르면 유튜브
        px = lambda v: Emu(int(v * 12192000 / 1920))
        tb = s.shapes.add_textbox(px(300), px(450), px(400), px(70))
        r = tb.text_frame.paragraphs[0].add_run(); r.text = ' '; r.hyperlink.address = YOUTUBE; r.font.size = Pt(28)
    s.notes_slide.notes_text_frame.text = notes.get(sid, '')
path = os.path.join(OUT, '최종발표.pptx')
prs.save(path)
print('PPTX', len(prs.slides), '장 →', path)
