# 최종 발표 20장을 중간발표 결(이름표 · 크림 카드 · 아이콘 · 쪽 점)로 다시 짠다. 발표자 메모(aside)는 지금 파일에서 그대로 가져온다.
import json, re, sys, os
P = sys.argv[1]  # .../deck/project
order = json.load(open(f'{P}/deck.json'))['order']
N = len(order)

ICONS = {  # 발표/중간발표/src/7-build.js 의 ICONS
  'wrench': '<path d="M31 7a10 10 0 0 0-10 13L8 33a4.2 4.2 0 0 0 6 6l13-13a10 10 0 0 0 13-10l-6 6-6-1-1-6z"/>',
  'cell': '<path d="M24 5l16 9v20l-16 9-16-9V14z"/><path d="M26 14l-7 11h7l-3 9 8-12h-7z" fill="currentColor" stroke="none"/>',
  'users': '<circle cx="17" cy="17" r="7"/><circle cx="33" cy="19" r="6"/><path d="M5 40c1-8 6-12 12-12s11 4 12 12M28 40c1-6 4-9 8-9s7 3 8 9"/>',
  'chat': '<path d="M8 10h32v22H22l-9 7v-7H8z"/>',
  'shield': '<path d="M24 5l15 6v11c0 10-7 17-15 21-8-4-15-11-15-21V11z"/><path d="M17 24l5 5 9-10"/>',
  'star': '<path d="M24 6l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z"/>',
  'sprout': '<path d="M24 42V22"/><path d="M24 24c0-9-7-14-15-14 0 9 6 14 15 14zM24 20c0-7 6-11 13-11 0 7-5 11-13 11z"/>',
  'book': '<path d="M8 9h13c2 0 3 1 3 3v29c0-2-1-3-3-3H8zM40 9H27c-2 0-3 1-3 3v29c0-2 1-3 3-3h13z"/>',
  'portal': '<ellipse cx="24" cy="25" rx="12" ry="17"/><ellipse cx="24" cy="25" rx="6" ry="10"/>',
  'map': '<path d="M6 12l12-5 12 5 12-5v29l-12 5-12-5-12 5z"/><path d="M18 7v29M30 12v29"/>',
  'clock': '<circle cx="24" cy="24" r="17"/><path d="M24 14v11l7 5"/>',
}
def ic(name, cls=''):
  return f'<span class="ic {cls}"><svg viewBox="0 0 48 48" aria-hidden="true">{ICONS[name]}</svg></span>'

def aside(sid):
  m = re.search(r'<aside>.*?</aside>', open(f'{P}/slides/{sid}.html').read(), re.S)
  return m.group(0) if m else ''

def pager(sid):
  i = order.index(sid)
  dots = ''.join('<i class="on"></i>' if j == i else '<i></i>' for j in range(N))
  return f'<div class="pager">{dots}<span>{i + 1} / {N}</span></div>'

def page(sid, tone, pill, title, body, sub='', pillcls=''):
  s = f'<p class="h-sub">{sub}</p>' if sub else ''
  return (f'<section id="{sid}" class="t-{tone}">\n<div class="pg">\n<div class="head"><p class="pill {pillcls}">{pill}</p><h2 class="h-title">{title}</h2>{s}</div>\n'
          f'<div class="bd">\n{body}\n</div>\n</div>\n{pager(sid)}\n{aside(sid)}\n</section>\n')

B = {
 'ring': '/_blob/ea6ab113e60e4fd0f02798262749a0d9', 'acid': '/_blob/033773315ef2dbfb415dd14249930158',
 'skillbook_qwer': '/_blob/26815a60b06547f7a9c5d4991228d21f', 'raid': '/_blob/0194d96098a97125acf7e5f8a3b4ccc5',
 'helmet': '/_blob/95a013c4747c122deb787c060aa7f301', 'dash': '/_blob/0010ec0921e908d684d58536c33c8865',
 'myroom': '/_blob/e339d80efc81b3b85c256d4f824e5a3b', 'plaza': '/_blob/7a4c7e110a5d40c7f89d62f5c866d78d',
 'tab': '/_blob/646d90d1cc0e6b99fe68b0d26e7e1917', 'minigames': '/_blob/7ad9e865dd6420d75ab2827615210696',
 'skillbook': '/_blob/3ab52e0e0cb1d6ef01dba11fa7a8aeea', 'ops': '/_blob/96cdeb0713e49dbb968f13f65b0c5c19',
 'boss': '/_blob/ecb15f60a5d43733579201a547237c24', 'logo': '/_blob/6424d7a0c7480e8fc8aff273b8a63994',
 'island': '/_blob/c1b34dba21c1c5e13a7a93f93e0ed994', 'boss2': '/_blob/a0b71140a8ad04eb712925206bca22ea',
}
GAME = '<a href="https://claude.ai/artifact/H4wJsRijF6eJfmiWzCVsxb" style="color:inherit">claude.ai/artifact/H4wJsRijF6eJfmiWzCVsxb</a>'
out = {}

out['cover'] = f'''<section id="cover" class="t-butter" data-transition="fade">
<div style="position:absolute; left:1020px; top:110px; width:860px; height:860px; border-radius:50%; background:#fbe581"></div>
<img src="{B['boss']}" alt="월드 보스 롤롤이" style="position:absolute; left:960px; top:200px; width:900px; height:720px; object-fit:contain">
<img src="{B['helmet']}" alt="롤롤이 헬멧을 쓴 아이 캐릭터" style="position:absolute; left:1480px; top:560px; width:340px; height:425px; object-fit:contain">
<div class="coverwrap">
<p class="pill mint">(주)도로 IC-PBL 최종 발표</p>
<img src="{B['logo']}" alt="도로랜드 섬 월드 보스 토벌" style="width:900px; height:360px; object-fit:contain; margin-left:-32px">
<p class="sub">수업이 끝난 뒤에도 불이 꺼지지 않는 도로버스</p>
<p class="team">팀 데베이야 · 김윤호 · 임준우 · 최연우 · 김민규 · 정영균 · 백경운<br>인공지능학과 · 2026. 12.<br>게임 · {GAME}</p>
</div>
{aside('cover')}
</section>
'''

out['problem'] = page('problem', 'sky', '문제', '수업 없는 날, 도로버스에 올 이유가 없다', f'''<div class="card mint" style="flex-direction:row; align-items:center; justify-content:flex-start; gap:48px; padding:40px 64px">{ic('book', 'on-mint')}<div style="display:flex; flex-direction:column; gap:10px"><p class="tg">회사 과제</p><p class="big" style="font-size:64px">"수업이 끝난 뒤에도 불이 꺼지지 않는 도로버스"</p></div></div>
<div class="row">
<div class="card" style="justify-content:flex-start"><p class="tg">문제 1</p><p class="big">한 번 하고 끝,<br>쌓이는 성장이 없다</p><p class="sub">수업 밖 놀이는 그때뿐이라 내일 다시 할 까닭이 없다</p></div>
<div class="card" style="justify-content:flex-start"><p class="tg">문제 2</p><p class="big">다시 올 동기가 약하다</p><p class="sub">셀은 수업에서만 받는다. 얻는 곳도 쓰는 곳도 하나뿐이다</p></div>
</div>''')

out['solution'] = f'''<section id="solution" class="hero" data-transition="fade">
<img class="hero-img" src="{B['island']}" alt="도로랜드 섬 전체 모습, 가운데 보스 구역 위 보라색 소용돌이">
<div class="hero-shade"></div>
<img class="hero-logo" src="{B['logo']}" alt="도로랜드 섬 월드 보스 토벌">
<div class="hero-text">
<p class="pill">그래서 우리가 만든 것</p>
<h2 class="h-title">섬에서 스킬을 키워,<br>매달 월드 보스를 같이 잡는다</h2>
<div class="card">{ic('map')}<p><b>도로랜드 섬</b>마이룸 포털로 들어가는 모두의 섬. 놀이기구 미니게임을 깨면 내 스킬이 생기고 세진다</p></div>
<div class="card hot">{ic('star', 'sun')}<p><b>월드 보스 토벌</b>매달 새 보스가 섬에 나타나고, 섬 전체가 HP 하나를 같이 깎는다</p></div>
</div>
{pager('solution')}
{aside('solution')}
</section>
'''

out['loop'] = page('loop', 'butter', '게임은 이렇게 돈다', '매일 스킬을 키우고, 매달 보스를 잡는다', f'''<div class="ring">
<img class="bg" src="{B['ring']}" alt="">
<div class="card st" style="left:560px; top:20px"><span class="nt">1</span><img src="{B['acid']}" alt="산성비 미니게임 판"><div class="tx"><p class="h">미니게임을 한다</p><p class="d">섬의 놀이기구 6곳<br>한 판 30초~1분</p></div></div>
<div class="card st v hot" style="left:1060px; top:250px; width:300px"><span class="nt">2</span><img src="{B['skillbook_qwer']}" alt="스킬 도감과 QWER 칸" style="width:272px; height:120px; object-fit:contain; background:#fffaee"><div class="tx"><p class="h">스킬이 열리고 세진다</p><p class="d">도감에서 골라 Q W E R 칸에</p></div></div>
<div class="card st" style="left:540px; top:560px"><span class="nt">3</span><img src="{B['raid']}" alt="파티 넷이 롤롤이와 싸우는 토벌"><div class="tx"><p class="h">파티로 월드 보스를 친다</p><p class="d">빈자리는 봇, 섬 전체가<br>HP 하나를 같이 깎는다</p></div></div>
<div class="card st v" style="left:30px; top:250px; width:300px"><span class="nt">4</span><img src="{B['helmet']}" alt="롤롤이 헬멧을 쓴 아이" style="width:272px; height:120px; object-fit:contain; background:#fff2b3"><div class="tx"><p class="h">보상을 받는다</p><p class="d">셀 · 롤롤이 헬멧 · 이달 순위</p></div></div>
<p class="lb day" style="left:1090px; top:150px">매일 10~15분</p>
<p class="lb month" style="left:90px; top:150px">매달 1일 새 보스</p>
<div class="mid"><p class="big">새 보스는 더 세다</p><p class="sub">그래서 다시 미니게임으로 스킬을 키운다<br>= 수업 없는 날에도 들어올 이유</p></div>
</div>''')

def node(img, name, sub, hot=False, h=150, fit='cover'):
  return (f'<div class="card shot{" hot" if hot else ""}" style="flex:1; padding:16px 16px 22px"><img src="{img}" alt="{name}" style="height:{h}px; object-fit:{fit}">'
          f'<p class="mid" style="font-size:32px; padding:0 8px">{name}</p><p class="sub" style="font-size:22px; line-height:1.4; padding:0 8px">{sub}</p></div>')
out['where'] = page('where', 'butter', '도로버스에 붙인 자리', '도로버스 원래 화면에 이어 붙였다', f'''<div class="row" style="gap:14px">
{node(B['dash'], '대시보드', '원래 화면 + 토벌 카드', fit='contain')}<i class="ar" style="font-size:36px">▶</i>
{node(B['myroom'], '마이룸', '원래 화면 + 섬 포털')}<i class="ar" style="font-size:36px">▶</i>
{node(B['plaza'], '도로랜드 섬', '미니게임으로 스킬을 얻는 곳', True)}<i class="ar" style="font-size:36px">▶</i>
{node(B['raid'], '보스 토벌', '매달 새 보스를 파티로', True)}<i class="ar" style="font-size:36px">▶</i>
<div class="card" style="flex:1; padding:28px 24px; gap:12px"><p class="mid" style="font-size:32px">상점<br>우편함 · 랭킹</p><p class="sub" style="font-size:22px; line-height:1.4">원래 화면. 받은 셀 · 보상 · 순위가 여기로</p></div>
</div>
<div class="band"><b>미니게임 탭</b><span>원래 있는 산성비 = 섬의 산성비 오락기. 탭에서는 혼자 연습하고 기록만 남고, 섬에서 깨면 비 스킬 4개가 열려 보스에서 쓴다</span></div>
<p class="foot">노란 테두리 = 우리가 새로 만든 것 · 나머지는 도로버스에 원래 있던 화면 · 회사 스택과 같다: Babylon.js · Node · Socket.IO · PostgreSQL</p>''')

out['pivot'] = page('pivot', 'mint', '중간발표 뒤 바꾼 것', '받은 지적을 하나씩 구조로 바꿨다', '<div class="lnks">' + ''.join(
  f'<div class="lnk"><div class="from"><em>받은 지적</em><b>{a}</b></div><i class="ar">▶</i><div class="to"><b>{b}</b></div></div>'
  for a, b in [('수업 내용이 들어가 너무 어렵다', '수업과 떼고, 누구나 하는 미니게임으로'),
               ('학습보다 재미가 먼저다', "재미의 중심을 '내가 세져서 같이 보스를 잡는 것'으로"),
               ('친구가 없으면 못 깬다', '빈자리는 봇, 섬은 모두가 같이 쓴다'),
               ('고쳐도 나한테 남는 게 없다', '미니게임에서 얻은 스킬이 내 것으로 남아 보스에서 쓰인다')]) + '</div>')

def pcol(n, prob, rule, paper, game, hot=False):
  return (f'<div class="card{" hot" if hot else ""}" style="justify-content:flex-start; padding:96px 40px 40px; gap:18px"><span class="nt">{n}</span>'
          f'<p class="tg" style="font-size:26px">{prob}</p><p class="mid">{rule}</p><p class="sub" style="font-size:22px">근거: {paper}</p>'
          f'<div style="margin-top:auto; padding-top:20px; border-top:3px dashed rgba(164,139,67,.3); display:flex; flex-direction:column; gap:6px"><p class="tg" style="font-size:24px; color:var(--khaki)">게임에서</p><p class="sub" style="font-size:28px; color:var(--ink); font-weight:700">{game}</p></div></div>')
out['principles'] = page('principles', 'mint', '설계 원칙', '문제마다 연구를 하나씩 찾아 원칙을 세웠다', f'''<div class="row" style="height:600px">
{pcol(1, '문제 1 · 한 번 하고 끝', '매일 하는 짧은 놀이가<br>한 달 목표로 이어지게', '게임은 되풀이되는 행동의 고리 (Guardiola 2016)', '미니게임에서 키운 스킬로 보스를 잡는다')}
{pcol(2, '문제 2 · 다시 올 동기가 약하다', '실력이 늘고,<br>내가 고르고, 같이 하게', '잘한다 · 내가 고른다 · 함께한다는 느낌 (Ryan 외 2006)', '스킬 레벨 · 스킬 고르기 · 파티')}
{pcol(3, '중간발표 지적 · 친구가 없으면 못 깬다', '혼자 와도 깰 수 있고,<br>혼자라고 느끼지 않게', '혼자 놀아도 남이 보이는 걸 즐긴다 (Ducheneaut 외 2006)', '빈자리는 봇 · 모두의 섬 · HP 하나')}
</div>''')

def paper(sid, n, prob, title, cite, img, cap, found, so, cover=False, so_size=44):
  return page(sid, 'mint', f'설계 원칙 {n} / 3', title, f'''<div class="row" style="gap:40px; align-items:stretch">
<div class="card shot" style="flex:0 0 880px"><img class="{'cover' if cover else ''}" src="{img}" alt="{cap}" style="height:500px"><p class="cap">{cap}</p></div>
<div style="flex:1; display:flex; flex-direction:column; gap:26px; min-width:0">
<div class="card" style="flex:1; gap:12px"><p class="tg" style="color:var(--khaki)">연구가 알아낸 것</p><p class="sub" style="font-size:30px; color:var(--ink)">{found}</p></div>
<div class="card hot" style="flex:1.3; gap:12px"><p class="tg">그래서 우리 게임은</p><p class="mid" style="font-size:{so_size}px">{so}</p></div>
</div>
</div>''', sub=f'풀려는 문제: {prob} · {cite}')
out['paper1'] = paper('paper1', 1, '한 번 하고 끝, 쌓이는 성장이 없다', '매일 하는 짧은 놀이가 한 달 목표로 이어지게',
  'Guardiola, E. (2016). The Gameplay Loop. ACE 학회', B['minigames'], '미니게임 모음: 놀이기구 6곳, 깨면 그 계열 스킬이 열리고 레벨이 오른다',
  '몇 분짜리 작은 고리가 모여, 몇 주짜리 큰 고리를 이룬다', '매일 미니게임 한 판이 스킬을 키우고,<br>그 스킬로 매달 보스를 잡는다', so_size=40)
out['paper2'] = paper('paper2', 2, '다시 올 동기가 약하다', '실력이 늘고, 내가 고르고, 같이 하게',
  'Ryan, Rigby &amp; Przybylski (2006). Motivation and Emotion 30(4)', B['skillbook'], '스킬 도감: 스킬마다 레벨이 오르고, Q W E R 네 칸에 넣을 스킬을 내가 고른다',
  '잘한다 · 내가 고른다 · 함께한다는 느낌이 채워질수록 더 재미있어하고 또 하고 싶어 한다', '잘한다 → 스킬 레벨<br>내가 고른다 → Q W E R<br>함께한다 → 파티', so_size=38)
out['paper3'] = paper('paper3', 3, '친구가 없으면 못 깬다 (중간발표 지적)', '혼자 와도 깰 수 있고, 혼자라고 느끼지 않게',
  'Ducheneaut 외 (2006). "Alone Together?" CHI 학회', B['raid'], '보스 토벌: 파티 넷이 같은 보스를 친다. 빈자리는 봇이 채운다',
  "여럿이 하는 게임에서도 대부분 혼자 놀지만, 남이 보이는 곳에서 노는 것을 즐긴다 ('혼자지만 함께')", '빈자리는 봇이 채워 혼자 와도 깨고, 같은 섬 · 같은 보스 HP라 혼자가 아니다', cover=True, so_size=38)

steps = ['대시보드의 토벌 카드를 눌러 마이룸으로', '마이룸 포털로 도로랜드 섬에 들어간다', '산성비 오락기를 깨고 비 스킬을 얻는다', '스킬 도감(K)에서 Q W E R 칸에 끼운다',
         '나무 터널 포털에서 파티를 짠다 (빈자리는 봇)', '보스 롤롤이와 싸운다 (퀴즈 바닥 · 용암 굴)', '셀 · 보상 편지 · 순위를 받는다', '운영자가 다음 달 보스를 바꾼다']
out['demo'] = page('demo', 'sand', '시연 2분 50초', '미니게임부터 보스 · 보상까지 직접 해 본다', '<div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:24px">' + ''.join(
  f'<div class="card{" hot" if i in (2, 5) else ""}" style="height:250px; justify-content:flex-start; padding:100px 32px 28px"><span class="nt">{i + 1}</span><p class="mid" style="font-size:33px">{t}</p></div>'
  for i, t in enumerate(steps)) + f'''</div>
<p class="foot">조작은 어디서나 같다: 우클릭 이동 · Q W E R 스킬 · 직접 해 보기 {GAME}</p>''')

out['cells'] = page('cells', 'sky', '셀 · 운영', '셀은 토벌에서 얻어 상점에서 쓰고, 보스는 운영자가 매달 바꾼다', f'''<div class="row" style="gap:40px">
<div style="flex:0 0 560px; display:flex; flex-direction:column; gap:20px">
<div class="card" style="flex-direction:row; align-items:center; justify-content:flex-start; gap:26px; padding:24px 34px">{ic('cell')}<div><p class="sub" style="font-size:26px">토벌 한 판</p><p class="big" style="color:var(--mint-shadow)">+60셀</p></div></div>
<div class="card" style="flex-direction:row; align-items:center; justify-content:flex-start; gap:26px; padding:24px 34px">{ic('star')}<div><p class="sub" style="font-size:26px">이달 순위 · 우편함으로</p><p class="big" style="color:var(--mint-shadow)">+200셀</p></div></div>
<i class="ar" style="font-size:44px">▼</i>
<div class="card hot" style="padding:24px 34px; gap:6px"><p class="big">상점에서 쓴다</p><p class="sub" style="font-size:24px">가구 · 스킨. 스킬 · 치장은 셀로 못 산다</p></div>
</div>
<div class="card shot" style="flex:1"><p class="tg" style="padding:6px 10px 0">운영자 화면 · 저장하면 앱에 바로</p><img src="{B['ops']}" alt="운영자 화면: 이번 달 월드 보스 입력 칸과 미리 보기" style="height:470px"><p class="cap">이달 보스 · 보상표 · 스킬 숫자 · 보스 퀴즈를 코드 없이 바꾼다</p></div>
</div>''')

out['safety'] = page('safety', 'sky', '안전 · 품질', '아이에게 안전하고, 실제로 잘 돌아간다', f'''<div class="lst">
<div class="card">{ic('shield')}<div class="tx"><b>채팅은 나쁜 말을 가린 글만 남기고, 신고할 수 있다</b><span>파티 말은 정해진 말만 고른다</span></div></div>
<div class="card">{ic('clock')}<div class="tx"><b>30분 놀면 쉬어 가기 안내</b><span>보호자와 선생님은 놀이 시간 · 토벌 기록을 본다</span></div></div>
</div>
<div class="stats">
<div class="card stat"><p class="v">891개</p><p class="d">자동 검사 모두 통과<br>(화면 · 서버 · 게임 규칙)</p></div>
<div class="card stat hot"><p class="v">18 → 52</p><p class="d">느린 노트북에서 토벌 화면이<br>1초에 그리는 장 수</p></div>
<div class="card stat"><p class="v">38건</p><p class="d">다른 AI의 코드 검토에서<br>나온 문제, 모두 고침</p></div>
</div>''')

# DB 전체 표: 지금 파일의 묶음을 카드로 옮긴다
src = open(f'{P}/slides/db-all.html').read()
cols = src.split('<div class="tc">')[1:]
def grp(m):
  key, gh, body = m
  body = re.sub(r'<p class="t hot">(.*?)</p>', r'<p class="t hot"><span>\1</span></p>', body)
  return f'<div class="card{" key" if key else ""}"><p class="gh">{gh}</p>{body}</div>'
colhtml = []
for c in cols:
  colhtml.append('<div class="tc">' + ''.join(grp(g) for g in re.findall(r'<div class="tg( key)?"><p class="gh">(.*?)</p>(.*?)</div>', c, re.S)) + '</div>')
vrow = re.search(r'<div class="vrow">.*?</div>', src, re.S).group(0)
out['db-all'] = page('db-all', 'paper', 'DB 설계 · 전체 표', "표 25개는 게임 칸대로 나뉘고, 모두 '아이' 표로 모인다", f'''<div class="tall">{''.join(colhtml)}</div>
{vrow}
<p class="foot" style="font-size:20px">밑줄 = 기본 키 · → = 외래 키 · <mark>노랑</mark> = 게임 한 번 돌 때 쓰이는 7개 (다음 장) · 칸까지 다 적은 것은 db/schema.sql · PostgreSQL</p>''')
assert len(colhtml) == 4, len(colhtml)

def dstep(name, ex, tbl, hot=False):
  return f'<div class="card c{" hot" if hot else ""}" style="padding:36px 24px; gap:14px"><p class="mid">{name}</p><p class="sub" style="font-size:24px">{ex}</p><p class="code">{tbl}</p></div>'
out['db-loop'] = page('db-loop', 'paper', 'DB 설계 · 게임 → 표', '아이가 게임을 한 번 돌면 표마다 한 줄씩 쌓인다', f'''<div class="row" style="gap:18px">
{dstep('미니게임', '지안이가 산성비 1,240점', 'minigame_run')}<i class="ar">▶</i>
{dstep('스킬 얻기', '비 스킬 4개가 열림 · Q에 끼움', 'student_skill · loadout', True)}<i class="ar">▶</i>
{dstep('보스 토벌', '4명이 한 판, 지안이 딜 9만', 'raid · raid_member')}<i class="ar">▶</i>
{dstep('보상', '+60셀 · 보상 편지', 'cell_ledger · mailbox')}
</div>
<div class="band hot"><b>다음 달</b><span>이달 보스 표(boss_month)에 한 줄만 더한다. 새 표를 만들지 않는다</span></div>
<p class="foot">표 25개 중 이 흐름에 쓰이는 건 7개 (예시는 가상의 아이 '지안')</p>''')

src = open(f'{P}/slides/db-er.html').read()
er = re.search(r'<div class="er">.*?\n</div>', src, re.S).group(0)
lines = re.findall(r'<x-connector x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"[^>]*></x-connector>', er)
svg = ('<svg class="erl" viewBox="0 0 1364 610" aria-hidden="true"><defs><marker id="erh" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="#84702f"/></marker></defs>'
       + ''.join(f'<line x1="{a}" y1="{b}" x2="{c}" y2="{d}" marker-end="url(#erh)"/>' for a, b, c, d in lines) + '</svg>')
er = re.sub(r'<x-connector[^>]*></x-connector>\n?', '', er).replace('<div class="er">', '<div class="er">' + svg)
assert len(lines) == 8, len(lines)
er = er.replace('class="ebox key"', 'class="card ebox hot"').replace('class="ebox"', 'class="card ebox"')
out['db-er'] = page('db-er', 'paper', 'DB 설계 · 개념 설계 (ER)', "핵심 표 9개는 '아이'로 이어진다", er +
  '\n<p class="foot">화살표는 \'여러 줄 → 한 줄\'(N : 1). 판의 자리(raid_member)가 아이와 판을 잇는 연결 표다 (한 아이 여러 판 · 한 판 네 자리)</p>')

nf = [('1NF', '한 칸에 값 하나', '전: 퀴즈 보기 넷을 배열 한 칸에', '후: <b>quiz_choice</b> 에 보기 한 줄씩 → 답이 \'있는 보기\'만 가리킨다', False),
      ('2NF', '키의 일부에만 기대는 칸이 없다', '전: 아이가 연 스킬(아이, 스킬)에 스킬 이름까지 · skill_id → 이름', '후: 이름은 <b>skill</b> 표에만, 처음부터 나눠 둠', False),
      ('3NF', '키 아닌 칸끼리 기대지 않는다', '전: 신고에 글과 대상 아이를 같이 · 글 → 쓴 아이', '후: <b>report_message</b> · <b>report_student</b> 로 나눔. 쓴 아이는 채팅 표에서', True),
      ('BCNF', '무엇을 정하는 칸은 늘 키다', '전: 접속(아이, 날짜)에 시각도 · 시각 → 날짜인데 시각은 키가 아님', '후: 키 = (아이, 시각). 하루 한 줄은 날짜 인덱스, 날짜는 뷰 <b>visit_day</b>', True)]
out['db-norm'] = page('db-norm', 'paper', 'DB 설계 · 정규화 1NF → BCNF', '같은 사실은 한 곳에만 적는다', '<div class="nf">' + ''.join(
  f'<div class="card{" hot" if h else ""}"><p class="k">{k}</p><p class="r">{r}</p><div class="x"><p class="bef">{a}</p><p class="aft">{b}</p></div></div>' for k, r, a, b, h in nf) +
  '</div>\n<p class="foot">표 25개의 함수 종속을 모두 적어 점검했다 · 노랑 = 점검에서 실제로 나눈 것 · 일부러 어긴 곳은 하나: 섬 전체 HP 칸 (다음 장)</p>')

fx = [('섬 아이들이 동시에 같은 보스를 깎는다', '보스 HP를 칸 하나에 두고, 판이 끝날 때 한 번에 뺀다', '반정규화 + 트랜잭션'),
      ("인터넷이 끊겨 '보상 받기'가 두 번 눌린다", '같은 판 보상은 한 줄만 들어간다', 'UNIQUE'),
      ('셀을 어디서 얻고 어디에 썼는지 모른다', '잔액 대신 +60 · −50 기록을 쌓고, 합계로 잔액을 본다', '장부 + 뷰'),
      ('아직 안 연 스킬을 QWER에 끼우려 한다', "'아이가 연 스킬' 표에 없으면 거절한다", '외래 키'),
      ('이달 순위를 자주, 많이 본다', '이달 판 · 아이별로 바로 찾는 색인을 둔다', '인덱스')]
out['db-design'] = page('db-design', 'paper', 'DB 설계 · 제약 · 트랜잭션', '앱이 실수해도 DB가 막는다', '<div class="lnks" style="gap:16px">' + ''.join(
  f'<div class="lnk paper"><div class="from"><b>{q}</b></div><i class="ar" style="font-size:40px">▶</i><div class="to" style="flex-direction:row; align-items:center; gap:24px"><b style="flex:1; font-size:28px">{a}</b><span class="term">{t}</span></div></div>' for q, a, t in fx) +
  '</div>\n<p class="foot">규칙 36개를 실제 PostgreSQL(PGlite)에 넣어, 잘못된 줄이 막히는지 확인했다</p>')

out['effect'] = page('effect', 'butter', '기대 효과', '기대 효과 셋을 지금 쌓이는 표로 잰다', f'''<div class="row eff">
<div class="card">{ic('sprout')}<p class="mid">성장 경험</p><p class="sub">스킬 레벨이 오르고<br>모양이 바뀐다</p><p class="code">student_skill</p></div>
<div class="card hot">{ic('portal', 'sun')}<p class="mid">수업 밖 체류</p><p class="sub">매달 새 보스,<br>섬에 친구가 있다</p><p class="code">visit · 주 2일 이상</p></div>
<div class="card">{ic('cell')}<p class="mid">셀 순환</p><p class="sub">판마다 셀,<br>상점에서 쓴다</p><p class="code">cell_ledger</p></div>
</div>
<div class="band"><b>확장</b><span>새 놀이기구는 미니게임 한 줄과 스킬 몇 개만 더하면 되고, 다음 달 보스는 보스 표에 한 줄이다. 회사 미니게임도 같은 방식으로 붙는다</span></div>''')

out['end'] = f'''<section id="end" class="dark">
<div style="position:absolute; left:1100px; top:170px; width:760px; height:760px; border-radius:50%; background:#263463"></div>
<img src="{B['boss2']}" alt="2단계로 변신한 롤롤이" style="position:absolute; left:1020px; top:220px; width:860px; height:690px; object-fit:contain">
<div class="coverwrap">
<p class="pill sun">질문 받겠습니다</p>
<h1 class="hello">감사합니다</h1>
<p class="sub">미니게임으로 세지고, 매달 같이 보스를 잡으러<br>수업 없는 날에도 도로버스에 온다</p>
<p class="next">다음 단계: 아이들이 직접 써 보며<br>수업 없는 날에도 오는지 잰다 (잴 표는 준비됐다)</p>
<p class="team">팀 데베이야 · 도로랜드 섬과 월드 보스 토벌<br>직접 해 보기 · {GAME}</p>
</div>
{aside('end')}
</section>
'''

assert set(out) == set(order), set(order) ^ set(out)
for sid, html in out.items():
  open(f'{P}/slides/{sid}.html', 'w').write(html)
print('wrote', len(out))
