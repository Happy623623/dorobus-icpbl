# 미리보기 한 장짜리 html 을 slides/ 에서 다시 만든다 (/_blob/<id> → 로컬 그림)
import json, os, sys
S = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = S + '/preview'; D = S + '/deck/project'
R = 'file://' + S + '/renders/'
M = {'6424d7a0c7480e8fc8aff273b8a63994': 'file://' + S + '/logo/logo-jua.png',
     'c1b34dba21c1c5e13a7a93f93e0ed994': R + 'island-hero.jpg', '7a4c7e110a5d40c7f89d62f5c866d78d': R + 'island-plaza.jpg',
     'e339d80efc81b3b85c256d4f824e5a3b': R + 'myroom-portal.jpg', '0194d96098a97125acf7e5f8a3b4ccc5': R + 'raid-arena.jpg',
     '22444e95f1803b1279ccea8b85f784c6': R + 'lava-cave.jpg', 'ecb15f60a5d43733579201a547237c24': R + 'cut-rollo.png',
     'a0b71140a8ad04eb712925206bca22ea': R + 'cut-rollo-phase2.png', '95a013c4747c122deb787c060aa7f301': R + 'cut-kid.png',
     '26815a60b06547f7a9c5d4991228d21f': R + 'ui-skillbook-crop.png', '0010ec0921e908d684d58536c33c8865': R + 'ui-dashboard-card.png',
     '646d90d1cc0e6b99fe68b0d26e7e1917': R + 'ui-minigame-tab.png', '033773315ef2dbfb415dd14249930158': R + 'ui-acid-rain.png',
     '96cdeb0713e49dbb968f13f65b0c5c19': R + 'ui-operator.png', 'ea6ab113e60e4fd0f02798262749a0d9': 'file://' + S + '/ring/loop-ring.png',
     '7ad9e865dd6420d75ab2827615210696': R + 'ui-minigames.png', '3ab52e0e0cb1d6ef01dba11fa7a8aeea': R + 'ui-skillbook.png'}
old = open(P + '/preview.html', encoding='utf-8').read()
head = old[:old.index('<section')]
order = json.load(open(D + '/deck.json'))['order']
body = ''
for sid in order:
    s = open(D + '/slides/' + sid + '.html', encoding='utf-8').read()
    for k, v in M.items(): s = s.replace('/_blob/' + k, v)
    body += s + '\n'
open(P + '/preview.html', 'w', encoding='utf-8').write(head + body)
json.dump(order, open(P + '/order.json', 'w'))
print('preview', len(order), '장')
