# 무료 3D 모델 출처 (모두 CC0)

토벌(raid.html · demo.html 안 토벌)의 파티 캐릭터 · 경기장 소품. 영균 12/4 "CC0 팩 OK"(시연은 팔지 않음). 롤롤이 · 고장 정령은 우리가 만든 것이라 팩 모델을 쓰지 않는다.
고르고 줄이는 방법 = `../../tools/pack-models.mjs` (받은 팩 → 여기 glb → `cc0-models.js` 묶음). 화면은 `../../js/models.js` 가 읽는다.

| 팩 | 만든 이 | 받은 곳 | 사용 허락 | 받은 날 | 여기 있는 파일 |
|---|---|---|---|---|---|
| KayKit : Adventurers Character Pack 1.0 (75개 동작 포함) | Kay Lousberg (www.kaylousberg.com) | https://kaylousberg.itch.io/kaykit-adventurers · 같은 판 GitHub 원본 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (`addons/kaykit_character_pack_adventures/Characters/gltf/*.glb`) | CC0 1.0 — 팩의 `LICENSE.txt`("License: (Creative Commons Zero, CC0) … free to use in personal, educational and commercial projects"), 사본 `kaykit-adventurers/LICENSE.txt` | 2026-12-04 | `kaykit-adventurers/Knight.glb` · `Mage.glb` · `Rogue.glb`(몸만 · 무기 · 방패 뺌) · `anims.glb`(뼈 + 쓰는 동작 16개) |
| Kenney Coaster Kit 1.0 | Kenney (www.kenney.nl) | https://kenney.nl/assets/coaster-kit (`kenney_coaster-kit.zip` 의 `Models/GLB format`) | CC0 1.0 — 팩 페이지 "CC0 License", 팩의 `License.txt`("License: (Creative Commons Zero, CC0) … personal, educational, and commercial purposes"), 사본 `kenney-coaster/License.txt` | 2026-12-04 | `kenney-coaster/coaster-kit.glb`(18개 모델 + `colormap.png` 를 한 파일로) |

- KayKit Character Animations 팩은 따로 쓰지 않았다: Adventurers 1.0 glb 에 같은 뼈대의 동작 75개가 이미 들어 있다.
- 바꾼 것: 무기 · 방패 메시를 뺌(우리 아이들은 물총), 동작은 16개만 · 세 캐릭터가 같은 뼈대라 동작은 `anims.glb` 한 곳에, 노멀 맵용 TANGENT 를 뺌, Kenney 모델 18개를 한 glb 로 합침.
  화면에서 옷 색을 사람마다 물들이고(KayKit 색띠 칸) Kenney 그림을 파스텔 쪽으로 30% 밝힌다(js/models.js).
- 출처 표기는 두 팩 모두 의무가 아니지만(CC0) 고마움으로 남긴다.

## 소리 · 음악 (모두 CC0, 기획/28 C — `js/sound.js` 가 읽는다)

한 줄에 한 묶음 — 새 묶음은 맨 아래에 한 줄씩 더한다.

- 소리 · assets/cc0/audio/kenney-impact-sounds/ — Kenney "Impact Sounds" 1.0 · CC0 · https://kenney.nl/assets/impact-sounds (묶음 안 License.txt: Creative Commons Zero, CC0)
- 소리 · assets/cc0/audio/kenney-interface-sounds/ — Kenney "Interface Sounds" · CC0 · https://kenney.nl/assets/interface-sounds
- 소리 · assets/cc0/audio/kenney-rpg-audio/ — Kenney "RPG Audio" · CC0 · https://kenney.nl/assets/rpg-audio
- 소리 · assets/cc0/audio/kenney-music-jingles/ — Kenney "Music Jingles" · CC0 · https://kenney.nl/assets/music-jingles
- 소리 · assets/cc0/audio/oga-rubberduck-water/ — rubberduck "40 CC0 water / splash / slime SFX" · CC0 · https://opengameart.org/content/40-cc0-water-splash-slime-sfx
- 음악 · assets/cc0/audio/music/island-happy-vibes.m4a — Ruskerdax "Happy Vibes" · CC0 · https://opengameart.org/content/happy-vibes (mp3 → AAC 128kbps 로 다시 묶음)
- 음악 · assets/cc0/audio/music/coaster-flowerbed-fields.ogg — Zane Little Music "Flowerbed Fields [Loop]" · CC0 · https://opengameart.org/content/flowerbed-fields-loop
- 음악 · assets/cc0/audio/music/raid-junkala-level2.m4a — Juhani Junkala (SubspaceAudio) "5 Chiptunes (Action)" 중 Level 2 · CC0 · https://opengameart.org/content/5-chiptunes-action (wav → AAC 128kbps)
- 음악 · assets/cc0/audio/music/result-party-happy-theme.ogg — gilzoide "Party and Gameover loop" 중 happy theme · CC0 · https://opengameart.org/content/party-and-gameover-loop
- 음악 · assets/cc0/audio/music/lobby-qubodup-menu.ogg — qubodup "Two Simple Game Music Loops" 중 menumusicloop-tiggo · CC0 · https://opengameart.org/content/two-simple-game-music-loops
