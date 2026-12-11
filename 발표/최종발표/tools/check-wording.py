# 덱 화면 글 검사: 반말 서술 끝맺음 · 쓰지 않기로 한 낱말이 남았나 (README '글 쓰는 규칙')
#   python3 발표/최종발표/tools/check-wording.py   → 걸린 줄이 있으면 exit 1
# 발표자 노트(<aside>)는 말할 대본이라 보지 않는다.
import glob, os, re, sys
D = (sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + '/project/slides') + '/'
END = re.compile(r'(푼다|한다|된다|는다|었다|았다|했다|였다|이다|없다|있다|간다|온다|친다|쓴다|든다|운다|진다|른다|린다|낸다|본다|준다)[.!]?$')
WORD = re.compile(r'푼다|붙였다|붙인|이어 붙')
bad = []
for f in sorted(glob.glob(D + '*.html')):
    s = re.sub(r'<aside>.*?</aside>', '', open(f, encoding='utf-8').read(), flags=re.S)
    s = re.sub(r'<br\s*/?>', ' ', s)
    for line in re.sub(r'<[^>]+>', '\n', s).split('\n'):
        t = line.strip()
        if t and (END.search(t) or WORD.search(t)): bad.append(f'{os.path.basename(f)}: {t}')
print('\n'.join(bad) if bad else '화면 글 검사 통과')
sys.exit(1 if bad else 0)
