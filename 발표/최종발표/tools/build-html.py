# 최종 발표를 아티팩트 없이 여는 HTML 한 장으로 뽑는다 → 발표/최종발표/html/최종발표.html + img/
#   python3 발표/최종발표/tools/build-html.py <그림 폴더(scratchpad: renders · logo · ring 가 있는 곳)>
# 장 원본 = project/slides/*.html (아티팩트에 올리는 것과 같은 파일). /_blob/<id> → img/<이름>, x-connector → SVG 선.
# 열기: 크롬으로 최종발표.html. → ← · Space 넘기기, F 전체 화면, N 발표자 메모, 숫자 + Enter 그 장으로. 글꼴은 구글 폰트(인터넷 필요, 없으면 애플 고딕).
import json, os, re, shutil, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = sys.argv[1]
P, OUT = HERE + '/project', HERE + '/html'
BLOB = {  # 아티팩트에 올린 그림 id → 원본 파일(그림 폴더 기준) · 내보낼 이름
  '6424d7a0c7480e8fc8aff273b8a63994': ('logo/logo-jua.png', 'logo.png'),
  'c1b34dba21c1c5e13a7a93f93e0ed994': ('renders/island-hero.jpg', 'island-hero.jpg'),
  '7a4c7e110a5d40c7f89d62f5c866d78d': ('renders/island-plaza.jpg', 'island-plaza.jpg'),
  'e339d80efc81b3b85c256d4f824e5a3b': ('renders/myroom-portal.jpg', 'myroom-portal.jpg'),
  '0194d96098a97125acf7e5f8a3b4ccc5': ('renders/raid-arena.jpg', 'raid-arena.jpg'),
  '22444e95f1803b1279ccea8b85f784c6': ('renders/lava-cave.jpg', 'lava-cave.jpg'),
  'ecb15f60a5d43733579201a547237c24': ('renders/cut-rollo.png', 'rollo.png'),
  'a0b71140a8ad04eb712925206bca22ea': ('renders/cut-rollo-phase2.png', 'rollo-phase2.png'),
  '95a013c4747c122deb787c060aa7f301': ('renders/cut-kid.png', 'kid-helmet.png'),
  '26815a60b06547f7a9c5d4991228d21f': ('renders/ui-skillbook-crop.png', 'ui-skillbook-crop.png'),
  '0010ec0921e908d684d58536c33c8865': ('renders/ui-dashboard-card.png', 'ui-dashboard-card.png'),
  '646d90d1cc0e6b99fe68b0d26e7e1917': ('renders/ui-minigame-tab.png', 'ui-minigame-tab.png'),
  '033773315ef2dbfb415dd14249930158': ('renders/ui-acid-rain.png', 'ui-acid-rain.png'),
  '96cdeb0713e49dbb968f13f65b0c5c19': ('renders/ui-operator.png', 'ui-operator.png'),
  '7ad9e865dd6420d75ab2827615210696': ('renders/ui-minigames.png', 'ui-minigames.png'),
  '3ab52e0e0cb1d6ef01dba11fa7a8aeea': ('renders/ui-skillbook.png', 'ui-skillbook.png'),
  'f9aa88b846312114b79015353a6d73b1': ('renders/zoom-minigame.jpg', 'zoom-minigame.jpg'),
  'cef07221c2162a15e4219b4bc786cda1': ('renders/zoom-skill-c.jpg', 'zoom-skill.jpg'),
  '764c5776552fcb5bb0771229259d046e': ('renders/zoom-raid.jpg', 'zoom-raid.jpg'),
  '30780552679f4a4d795aa4c5438b609c': ('renders/zoom-reward-c.jpg', 'zoom-reward.jpg'),
  '3259a995130215966b55d934c42ec587': ('renders/zoom-reward-card.jpg', 'zoom-reward-card.jpg'),
  '8d33b4fa8b3baaec70f69e0ff3491982': ('renders/zoom-helmet.jpg', 'zoom-helmet.jpg'),
  'bcf11242f4b53da4596711b07b8bb7a0': ('renders/cover-mid.jpg', 'cover.jpg'),
  '4a7eb80d725b6de2721bbfdb37c79c5b': ('renders/end-mid.jpg', 'end.jpg'),
}
deck = json.load(open(P + '/deck.json', encoding='utf-8'))
os.makedirs(OUT + '/img', exist_ok=True)

def connectors(html):
  # <x-connector x1 y1 x2 y2> 들(같은 부모 안 좌표) → 부모 맨 앞의 SVG 하나
  def fix(m):
    box, inner = m.group(1), m.group(2)
    lines = re.findall(r'<x-connector x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"[^>]*></x-connector>\n?', inner)
    if not lines: return m.group(0)
    inner = re.sub(r'<x-connector[^>]*></x-connector>\n?', '', inner)
    svg = ('<svg class="xc" aria-hidden="true"><defs><marker id="xch" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#a48b43"/></marker></defs>'
           + ''.join(f'<line x1="{a}" y1="{b}" x2="{c}" y2="{d}" marker-end="url(#xch)"/>' for a, b, c, d in lines) + '</svg>')
    return box + svg + inner
  return re.sub(r'(<div class="er">)(.*?)(?=\n</div>)', fix, html, flags=re.S)

used, body = set(), ''
for i, sid in enumerate(deck['order']):
  s = open(f'{P}/slides/{sid}.html', encoding='utf-8').read()
  for bid in re.findall(r'/_blob/([0-9a-f]{32})', s):
    if bid not in BLOB: sys.exit(f'{sid}: 그림 {bid} 의 원본을 BLOB 표에 적어야 함')
    used.add(bid); s = s.replace('/_blob/' + bid, 'img/' + BLOB[bid][1])
  s = connectors(s)
  s = s.replace('<section ', f'<section data-n="{i + 1}" ', 1)
  body += s + '\n'
for bid in used:
  src, name = BLOB[bid]; shutil.copyfile(os.path.join(SRC, src), f'{OUT}/img/{name}')

fonts = ''.join(f'family={f["family"].replace(" ", "+")}' + (':wght@400;700' if f['family'] != 'Jua' else '') + '&' for f in deck['faces'].values())
css = open(P + '/deck.css', encoding='utf-8').read()
page = f'''<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{deck['title']}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{fonts}display=swap">
<style>
html, body {{ margin: 0; height: 100%; background: #1f2a3a; overflow: hidden; }}
#stage {{ position: absolute; left: 50%; top: 50%; width: 1920px; height: 1080px; margin: -540px 0 0 -960px; transform: scale(var(--s, .5)); overflow: hidden; }}
#stage > section {{ position: absolute; inset: 0; width: 1920px; height: 1080px; box-sizing: border-box; overflow: hidden; display: none; isolation: isolate; font-family: 'Noto Sans KR', 'Apple SD Gothic Neo', sans-serif; }}
#stage > section.on {{ display: block; }}
#stage > section > aside {{ display: none; }}
h1, h2, h3, p {{ margin: 0; }} p, li, h1, h2, h3 {{ word-break: keep-all; overflow-wrap: break-word; }}
x-shape {{ display: block; }} x-shape[kind=ellipse] {{ border-radius: 50%; }}
x-shape[kind^=arrow] {{ clip-path: polygon(0 30%,60% 30%,60% 0,100% 50%,60% 100%,60% 70%,0 70%); }} x-shape[kind=arrow-left] {{ transform: scaleX(-1); }}
svg.xc {{ position: absolute; left: 0; top: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }}
svg.xc line {{ stroke: #a48b43; stroke-width: 4; stroke-linecap: round; }}
#notes {{ position: fixed; left: 0; right: 0; bottom: 0; max-height: 34vh; overflow: auto; background: rgba(20,26,40,.94); color: #f3ead6; font: 18px/1.6 'Noto Sans KR', sans-serif; padding: 16px 24px; box-sizing: border-box; display: none; z-index: 10; }}
#notes.show {{ display: block; }}
#num {{ position: fixed; right: 14px; bottom: 10px; font: 14px 'Noto Sans KR', sans-serif; color: rgba(255,255,255,.55); z-index: 11; }}
{css}
</style></head><body>
<div id="stage">
{body}</div>
<div id="notes"></div><div id="num"></div>
<script>
var S = [].slice.call(document.querySelectorAll('#stage > section')), cur = 0, typed = '';
function fit() {{ document.getElementById('stage').style.setProperty('--s', Math.min(innerWidth / 1920, innerHeight / 1080)); }}
function go(i) {{
  cur = Math.max(0, Math.min(S.length - 1, i));
  S.forEach(function (s, k) {{ s.classList.toggle('on', k === cur); }});
  var a = S[cur].querySelector('aside'); document.getElementById('notes').textContent = a ? a.textContent : '';
  document.getElementById('num').textContent = (cur + 1) + ' / ' + S.length;
  history.replaceState(null, '', '#' + (cur + 1));
}}
addEventListener('resize', fit);
addEventListener('keydown', function (e) {{
  if (/^[0-9]$/.test(e.key)) {{ typed += e.key; return; }}
  if (e.key === 'Enter' && typed) {{ go(+typed - 1); typed = ''; return; }}
  typed = '';
  if (['ArrowRight', 'PageDown', ' '].indexOf(e.key) >= 0) go(cur + 1);
  else if (['ArrowLeft', 'PageUp', 'Backspace'].indexOf(e.key) >= 0) go(cur - 1);
  else if (e.key === 'Home') go(0); else if (e.key === 'End') go(S.length - 1);
  else if (e.key === 'n' || e.key === 'N') document.getElementById('notes').classList.toggle('show');
  else if (e.key === 'f' || e.key === 'F') {{ document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }}
  else return;
  e.preventDefault();
}});
document.getElementById('stage').addEventListener('click', function (e) {{ if (!e.target.closest('a')) go(cur + (e.clientX > innerWidth / 2 ? 1 : -1)); }});
fit(); go((+location.hash.slice(1) || 1) - 1);
</script></body></html>
'''
open(OUT + '/최종발표.html', 'w', encoding='utf-8').write(page)
print('html', len(deck['order']), '장 ·', len(used), '그림 →', OUT + '/최종발표.html')
