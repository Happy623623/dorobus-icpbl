# 왼쪽 목차를 모든 장에 다시 쓴다 (장 → 칸 · 세부 칸)
import re, sys, os
os.chdir(sys.argv[1])
S = [('1 문제와 우리 답', ['회사 과제와 문제 둘', '그래서 만든 오픈월드와 월드 보스']),
     ('2 우리가 만든 순환 구조', ['순환 전체', '① 미니게임', '② 스킬', '③ 토벌', '④ 보상', '도로버스 어디에 연결했나']),
     ('3 왜 이렇게 만들었나', ['중간발표 지적과 바꾼 것', '문제 · 연구 · 원칙 정리', '원칙 1 매일 놀이 → 한 달 목표', '원칙 2 실력 · 고르기 · 같이', '원칙 3 혼자 와도 깬다']),
     ('4 직접 해 보기', []),
     ('5 DB 설계', ['표 25개 전체', '게임 한 번에 쌓이는 표', '표끼리 관계 (ER)', '정규화 1NF → BCNF', '잘못된 데이터 막기']),
     ('6 기대 효과와 확장', [])]
# 지금 칸의 세부만 펼친다 (다른 칸은 제목만)
at = {'problem': (0,0), 'loop': (1,0), 'step1': (1,1), 'step2': (1,2), 'step3': (1,3), 'step4': (1,4), 'where': (1,5), 'pivot': (2,0), 'principles': (2,1), 'paper1': (2,2), 'paper2': (2,3), 'paper3': (2,4),
      'demo': (3,None), 'db-all': (4,0), 'db-loop': (4,1), 'db-er': (4,2), 'db-norm': (4,3), 'db-design': (4,4), 'effect': (5,None)}
for sid, (si, ci) in at.items():
    rows = []
    for i, (h, subs) in enumerate(S):
        r = '<p class="r%s">%s</p>' % (' on' if i == si else '', h)
        if i == si: r += ''.join('<p class="r2%s">%s</p>' % (' on' if j == ci else '', t) for j, t in enumerate(subs))
        rows.append(r)
    rail = '<div class="rail">\n' + '\n'.join(rows) + '\n</div>'
    p = 'slides/%s.html' % sid
    s = open(p, encoding='utf-8').read()
    s = re.sub(r'<div class="rail">.*?</div>', lambda m: rail, s, count=1, flags=re.S)
    open(p, 'w', encoding='utf-8').write(s)
print('rail ok')
