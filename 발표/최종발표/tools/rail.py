# 왼쪽 목차를 모든 장에 다시 쓴다 (장 → 칸 · 세부 칸)
import re, sys, os
os.chdir(sys.argv[1])
S = [('1 왜', ['문제', '우리가 만든 것']),
     ('2 전체 구조', ['한 바퀴', '도로버스 연결']),
     ('3 설계 원칙', ['받은 지적', '한눈에 보기', '1 고리', '2 세 가지 느낌', '3 혼자지만 함께']),
     ('4 시연', []),
     ('5 운영 · 안전', ['셀 흐름 · 운영자', '안전 · 품질']),
     ('6 DB 설계', ['전체 표', '고리 = 표', '표의 관계', '정규화', '표가 막는 문제']),
     ('7 앞으로', [])]
at = {'problem': (0,0), 'loop': (1,0), 'where': (1,1), 'pivot': (2,0), 'principles': (2,1), 'paper1': (2,2), 'paper2': (2,3), 'paper3': (2,4),
      'demo': (3,None), 'cells': (4,0), 'safety': (4,1), 'db-all': (5,0), 'db-loop': (5,1), 'db-er': (5,2), 'db-norm': (5,3), 'db-design': (5,4), 'effect': (6,None)}
for sid, (si, ci) in at.items():
    rows = []
    for i, (h, subs) in enumerate(S):
        r = '<p class="r%s">%s</p>' % (' on' if i == si else '', h)
        r += ''.join('<p class="r2%s">%s</p>' % (' on' if (i == si and j == ci) else '', t) for j, t in enumerate(subs))
        rows.append(r)
    rail = '<div class="rail">\n' + '\n'.join(rows) + '\n</div>'
    p = 'slides/%s.html' % sid
    s = open(p, encoding='utf-8').read()
    s = re.sub(r'<div class="rail">.*?</div>', lambda m: rail, s, count=1, flags=re.S)
    open(p, 'w', encoding='utf-8').write(s)
print('rail ok')
