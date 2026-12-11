'use strict';
// ── 그림 재료: 배경 · 전구 친구 · 아이콘 · 섬 지도 · 관람차 · ER ──
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const f1 = n => Math.round(n * 10) / 10;
function shuffle(a, r) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function smooth(pts) {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${f1(p1[0] + (p2[0] - p0[0]) / 6)} ${f1(p1[1] + (p2[1] - p0[1]) / 6)} ${f1(p2[0] - (p3[0] - p1[0]) / 6)} ${f1(p2[1] - (p3[1] - p1[1]) / 6)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="gSky" x1="0" y1="0" x2="0" y2="612" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#76c9ee"/><stop offset=".65" stop-color="#bde8f8"/><stop offset="1" stop-color="#e8f9fd"/></linearGradient>
<linearGradient id="gSea" x1="0" y1="610" x2="0" y2="1080" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#9be4ea"/><stop offset=".05" stop-color="#4fc6d4"/><stop offset="1" stop-color="#2ea4bb"/></linearGradient>
<linearGradient id="gSand" x1="0" y1="840" x2="0" y2="1080" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#f8e9bd"/><stop offset="1" stop-color="#eed497"/></linearGradient>
<radialGradient id="gBulb" cx=".45" cy=".38" r=".7"><stop offset="0" stop-color="#fffdf0"/><stop offset=".55" stop-color="#fff0a6"/><stop offset="1" stop-color="#ffd85c"/></radialGradient>
<radialGradient id="gHalo"><stop offset="0" stop-color="#fff3a0" stop-opacity=".9"/><stop offset="1" stop-color="#fff3a0" stop-opacity="0"/></radialGradient>
<linearGradient id="gDusk" x1="0" y1="0" x2="0" y2="660" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4f56a8"/><stop offset=".55" stop-color="#d28aa6"/><stop offset="1" stop-color="#ffc58c"/></linearGradient>
<linearGradient id="gDuskSea" x1="0" y1="660" x2="0" y2="1080" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#6f86b8"/><stop offset="1" stop-color="#2c4a7f"/></linearGradient>
<linearGradient id="gNight" x1="0" y1="0" x2="0" y2="720" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#101a40"/><stop offset=".6" stop-color="#262d6e"/><stop offset="1" stop-color="#47478f"/></linearGradient>
<linearGradient id="gNightSea" x1="0" y1="720" x2="0" y2="1080" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#22417a"/><stop offset="1" stop-color="#0f2246"/></linearGradient>
<radialGradient id="gOcean" cx=".3" cy=".5" r=".85"><stop offset="0" stop-color="#7adbe2"/><stop offset=".6" stop-color="#45bfd0"/><stop offset="1" stop-color="#2a9bb3"/></radialGradient>
<pattern id="pTuft" width="140" height="120" patternUnits="userSpaceOnUse"><path d="M20 44l6-14 4 12 5-10 3 12M88 100l5-12 4 10 5-9 3 11" stroke="#86c35a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="114" cy="30" r="3.5" fill="#bfe394"/><circle cx="54" cy="84" r="2.5" fill="#bfe394"/></pattern>
<pattern id="pHole" width="19" height="19" patternUnits="userSpaceOnUse"><rect x="6" y="6" width="7" height="7" rx="2" fill="#e3d3a7"/></pattern>
</defs></svg>`;

const ICONS = {
  wrench: '<path d="M31 7a10 10 0 0 0-10 13L8 33a4.2 4.2 0 0 0 6 6l13-13a10 10 0 0 0 13-10l-6 6-6-1-1-6z"/>',
  bulb: '<path d="M24 6a12 12 0 0 0-7 22c2 2 3 4 3 6h8c0-2 1-4 3-6a12 12 0 0 0-7-22z"/><path d="M19 40h10M20 35h8"/>',
  cell: '<path d="M24 5l16 9v20l-16 9-16-9V14z"/><path d="M26 14l-7 11h7l-3 9 8-12h-7z" fill="currentColor" stroke="none"/>',
  users: '<circle cx="17" cy="17" r="7"/><circle cx="33" cy="19" r="6"/><path d="M5 40c1-8 6-12 12-12s11 4 12 12M28 40c1-6 4-9 8-9s7 3 8 9"/>',
  chat: '<path d="M8 10h32v22H22l-9 7v-7H8z"/>',
  shield: '<path d="M24 5l15 6v11c0 10-7 17-15 21-8-4-15-11-15-21V11z"/><path d="M17 24l5 5 9-10"/>',
  window: '<rect x="9" y="8" width="30" height="32" rx="3"/><path d="M24 8v32M9 24h30"/>',
  star: '<path d="M24 6l5 11 12 1-9 8 3 12-11-6-11 6 3-12-9-8 12-1z"/>',
  check: '<path d="M10 25l9 9 19-20"/>',
  sprout: '<path d="M24 42V22"/><path d="M24 24c0-9-7-14-15-14 0 9 6 14 15 14zM24 20c0-7 6-11 13-11 0 7-5 11-13 11z"/>',
  db: '<ellipse cx="24" cy="11" rx="15" ry="5"/><path d="M9 11v26c0 3 7 5 15 5s15-2 15-5V11M9 24c0 3 7 5 15 5s15-2 15-5"/>',
  book: '<path d="M8 9h13c2 0 3 1 3 3v29c0-2-1-3-3-3H8zM40 9H27c-2 0-3 1-3 3v29c0-2 1-3 3-3h13z"/>',
  dash: '<rect x="6" y="9" width="36" height="30" rx="4"/><path d="M6 17h36M12 25h10M12 31h16"/>',
  flask: '<path d="M19 6h10M21 6v13L10 38c-1 2 0 4 3 4h22c3 0 4-2 3-4L27 19V6"/><path d="M15 31h18"/>',
  robot: '<rect x="8" y="14" width="32" height="24" rx="6"/><circle cx="18" cy="26" r="3"/><circle cx="30" cy="26" r="3"/><path d="M24 6v8M4 26h4M40 26h4"/>',
  portal: '<ellipse cx="24" cy="25" rx="12" ry="17"/><ellipse cx="24" cy="25" rx="6" ry="10"/>',
  map: '<path d="M6 12l12-5 12 5 12-5v29l-12 5-12-5-12 5z"/><path d="M18 7v29M30 12v29"/>'
};
const icon = name => `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[name] || ''}</svg>`;

// 관람차 88번 전구 — 발표를 안내하는 전구 친구
function mascotSVG() {
  return `<svg viewBox="0 0 200 250" class="bulby" aria-hidden="true">
<circle class="b-halo" cx="100" cy="96" r="98" fill="url(#gHalo)"/>
<g class="b-body">
<path class="b-arm" d="M168 118q20-8 22-30" stroke="#e2b33a" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M32 120q-18 8-16 26" stroke="#e2b33a" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M100 18C52 18 26 54 26 94C26 124 44 142 58 156C66 164 70 172 70 182H130C130 172 134 164 142 156C156 142 174 124 174 94C174 54 148 18 100 18Z" fill="url(#gBulb)" stroke="#e2b33a" stroke-width="5"/>
<ellipse cx="64" cy="70" rx="13" ry="24" fill="#fff" opacity=".85" transform="rotate(24 64 70)"/>
<g class="b-eyes"><ellipse cx="80" cy="106" rx="8" ry="11" fill="#4a3320"/><ellipse cx="120" cy="106" rx="8" ry="11" fill="#4a3320"/><circle cx="83" cy="102" r="3" fill="#fff"/><circle cx="123" cy="102" r="3" fill="#fff"/></g>
<ellipse cx="62" cy="126" rx="13" ry="8" fill="#ff9aa4" opacity=".75"/><ellipse cx="138" cy="126" rx="13" ry="8" fill="#ff9aa4" opacity=".75"/>
<path d="M90 126Q100 138 110 126" stroke="#4a3320" stroke-width="5" fill="none" stroke-linecap="round"/>
<rect x="70" y="182" width="60" height="15" rx="6" fill="#a9cfcf"/><rect x="73" y="197" width="54" height="13" rx="6" fill="#86b8ba"/><rect x="75" y="210" width="50" height="13" rx="6" fill="#a9cfcf"/><path d="M86 223H114L108 238H92Z" fill="#6e9ea1"/>
</g></svg>`;
}

// ── 배경 ──
function cloud(x, y, s, d, op) {
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity="${op || 1}"><g class="cloud" style="animation-delay:-${d}s"><ellipse cx="120" cy="44" rx="128" ry="32" fill="#fff"/><circle cx="58" cy="22" r="42" fill="#fff"/><circle cx="122" cy="0" r="60" fill="#fff"/><circle cx="186" cy="20" r="44" fill="#fff"/><ellipse cx="120" cy="62" rx="110" ry="12" fill="#dff2fa"/></g></g>`;
}
function palm(x, y, s, flip) {
  const leaves = [-165, -128, -92, -56, -22, 12].map((a, i) => `<path d="M0 0C46-52 140-62 214-18C140-36 60-16 0 12Z" transform="rotate(${a})" fill="${i % 2 ? '#33a04e' : '#4cbb5f'}"/>`).join('');
  return `<g transform="translate(${x} ${y}) scale(${flip ? -s : s} ${s})"><g class="sway"><path d="M0 0C14-120 40-230 96-330" stroke="#c99257" stroke-width="34" fill="none" stroke-linecap="round"/><path d="M0 0C14-120 40-230 96-330" stroke="#a9733c" stroke-width="34" fill="none" stroke-dasharray="5 24"/><g transform="translate(96 -330)">${leaves}<circle cx="-8" cy="14" r="13" fill="#7e5a2e"/><circle cx="12" cy="18" r="12" fill="#8f6936"/></g></g></g>`;
}
function glints(seed, n, y0, y1, color) {
  const r = rng(seed); let s = '';
  for (let i = 0; i < n; i++) s += `<rect class="glint" x="${(r() * 1880) | 0}" y="${(y0 + r() * (y1 - y0)) | 0}" width="${(18 + r() * 46) | 0}" height="5" rx="2.5" fill="${color || '#fff'}" style="animation-delay:-${(r() * 4).toFixed(2)}s"/>`;
  return s;
}
function stars(seed, n, y1) {
  const r = rng(seed); let s = '';
  for (let i = 0; i < n; i++) s += `<circle class="twk" cx="${(r() * 1920) | 0}" cy="${(r() * y1) | 0}" r="${(1.2 + r() * 2.4).toFixed(1)}" fill="#fff8d8" style="animation-delay:-${(r() * 3).toFixed(2)}s"/>`;
  return s;
}
const wrap = inner => `<div class="bg"><svg viewBox="0 0 1920 1080" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg></div>`;
const BG = {
  // 무늬 없는 옅은 바탕 + 낮은 언덕 하나 — 글이 주인공인 장
  tint(s) {
    const [bg, hill] = { sky: ['#e6f4fb', '#d2eadf'], butter: ['#fdf5d9', '#f4e6aa'], mint: ['#e2f5ef', '#c8e9db'], sand: ['#fbf2e1', '#efdfba'] }[s.dataset.tone] || ['#e6f4fb', '#d2eadf'];
    return wrap(`<rect width="1920" height="1080" fill="${bg}"/><path d="M0 1000C320 962 640 1012 960 992C1280 972 1600 1002 1920 978V1080H0Z" fill="${hill}"/>`);
  },
  beach(s) {
    const p = s.dataset.palm || '';
    return wrap(`<rect width="1920" height="1080" fill="url(#gSky)"/>${cloud(70, 140, 1.05, 0)}${cloud(600, 80, .75, 5)}${cloud(1160, 160, 1.2, 9)}${cloud(1660, 70, .85, 3)}${cloud(330, 330, .55, 7)}${cloud(1480, 330, .5, 2)}
<path d="M40 612C110 588 230 584 330 612Z" fill="#69b9a0" opacity=".75"/><path d="M1180 612C1240 594 1330 592 1400 612Z" fill="#69b9a0" opacity=".6"/>
<rect y="610" width="1920" height="470" fill="url(#gSea)"/>${glints(11, 34, 630, 830)}
<g class="foamwave"><path d="M0 850C300 806 620 816 900 844C1200 874 1560 906 1920 864V906C1560 946 1200 916 900 886C620 858 300 848 0 892Z" fill="#f1fdff" opacity=".9"/></g>
<path d="M0 874C300 830 620 840 900 868C1200 898 1560 930 1920 888V1080H0Z" fill="url(#gSand)"/>${p.includes('l') ? palm(70, 1000, 1, false) : ''}${p.includes('r') ? palm(1860, 1010, .95, true) : ''}`);
  },
  leaf() {
    const r = rng(5); let sq = '', lv = '';
    for (let i = 0; i < 46; i++) { const x = (40 + r() * 760) | 0, y = (240 + r() * 640) | 0, z = (26 + r() * 30) | 0; sq += `<rect x="${x}" y="${y}" width="${z}" height="${z}" rx="8" fill="#fff3bd" opacity="${(.45 + r() * .4).toFixed(2)}" transform="rotate(${(r() * 60 - 30) | 0} ${x} ${y})"/>`; }
    for (let i = 0; i < 9; i++) lv += `<path d="M0 0C22-34 62-44 92-30C80 2 44 22 0 0Z" transform="translate(${80 + i * 230} ${80 + (i % 2) * 26}) rotate(${-30 + i * 7})" fill="#f2d35a" opacity=".75"/>`;
    return wrap(`<rect width="1920" height="1080" fill="#fbe27a"/><path d="M0 0H1920V176C1700 214 1500 150 1280 182C1000 222 760 150 520 186C320 214 150 172 0 198Z" fill="#fdefac"/>${lv}${sq}<path d="M0 968C260 938 520 998 800 968C1100 936 1400 998 1920 958V1080H0Z" fill="#f5d44c"/>`);
  },
  meadow() {
    const r = rng(21); let pf = '', tr = '';
    for (let i = 0; i < 24; i++) { const x = (r() * 1900) | 0, y = (40 + r() * 600) | 0, s = (.5 + r() * .8).toFixed(2); pf += `<g transform="translate(${x} ${y}) scale(${s})" opacity=".8"><ellipse rx="34" ry="16" fill="#c4dcf8"/><circle cx="-12" cy="-8" r="13" fill="#c4dcf8"/><circle cx="8" cy="-12" r="16" fill="#c4dcf8"/></g>`; }
    [150, 260, 330, 520, 610, 780, 1140, 1260, 1440, 1530, 1700, 1790].forEach(x => { const y = 772 + .00018 * (x - 960) * (x - 960); tr += `<g transform="translate(${x} ${f1(y - 6)})"><rect x="-3" y="-4" width="6" height="16" fill="#7aa88a"/><circle cy="-16" r="15" fill="#8ccaa0"/><circle cx="-9" cy="-7" r="10" fill="#8ccaa0"/><circle cx="9" cy="-7" r="10" fill="#8ccaa0"/></g>`; });
    return wrap(`<rect width="1920" height="1080" fill="#a8caf2"/>${pf}<path d="M-100 1080V940C300 800 700 768 960 768C1260 768 1640 800 2020 930V1080Z" fill="#dbe69d"/><path d="M-100 940C300 800 700 768 960 768C1260 768 1640 800 2020 930" fill="none" stroke="#cddb87" stroke-width="8"/>${tr}`);
  },
  grass() {
    const r = rng(3); let fl = '';
    const spots = [[60, 220], [1860, 200], [40, 640], [1880, 700], [140, 1000], [1780, 1010], [960, 1040], [620, 1050], [1320, 1046]];
    spots.forEach(([x, y]) => { const c = r() < .5 ? '#fff' : '#ffd1dc'; fl += `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map(a => `<circle cx="${f1(10 * Math.cos(a * Math.PI / 180))}" cy="${f1(10 * Math.sin(a * Math.PI / 180))}" r="8" fill="${c}"/>`).join('')}<circle r="6" fill="#ffd94a"/></g>`; });
    return wrap(`<rect width="1920" height="1080" fill="#a3d672"/><rect width="1920" height="1080" fill="url(#pTuft)"/>${fl}`);
  },
  mint() { return '<div class="bg bg-mint"></div>'; },
  paper() { return '<div class="bg bg-paper"></div>'; },
  sea() {
    const r = rng(17); let w = '';
    for (let i = 0; i < 30; i++) { const x = (r() * 1880) | 0, y = (r() * 1040) | 0; w += `<path class="glint" d="M${x} ${y}q14-10 28 0q14 10 28 0" stroke="#e8fbff" stroke-width="5" fill="none" stroke-linecap="round" style="animation-delay:-${(r() * 4).toFixed(2)}s"/>`; }
    return wrap(`<rect width="1920" height="1080" fill="url(#gOcean)"/>${w}`);
  },
  dusk() {
    return wrap(`<rect width="1920" height="1080" fill="url(#gDusk)"/>${stars(8, 40, 260)}${cloud(1120, 150, 1, 4, .35)}${cloud(1540, 300, .7, 8, .3)}
<circle cx="1560" cy="664" r="120" fill="#ffd79a" opacity=".95"/>
<rect y="660" width="1920" height="420" fill="url(#gDuskSea)"/>${glints(13, 26, 680, 1000, '#ffe0ad')}
<path d="M0 1080V930C220 880 560 870 860 920C960 940 1040 990 1120 1080Z" fill="#3b4778"/>`);
  },
  night() {
    const lights = Array.from({ length: 26 }, (_, i) => { const x = 120 + i * 68, y = 880 - 40 * Math.sin(i / 25 * Math.PI) + (i % 2) * 6; return `<circle class="twk" cx="${x}" cy="${f1(y)}" r="5" fill="#ffd94a" style="animation-delay:-${(i * .37 % 2.6).toFixed(2)}s"/>`; }).join('');
    const ring = Array.from({ length: 24 }, (_, i) => { const a = i / 24 * Math.PI * 2; return `<circle class="twk" cx="${f1(1460 + 118 * Math.cos(a))}" cy="${f1(700 + 118 * Math.sin(a))}" r="6" fill="#ffe27a" style="animation-delay:-${(i * .21).toFixed(2)}s"/>`; }).join('');
    return wrap(`<rect width="1920" height="1080" fill="url(#gNight)"/>${stars(4, 110, 640)}
<circle cx="1700" cy="150" r="90" fill="url(#gHalo)" opacity=".7"/><circle cx="1700" cy="150" r="52" fill="#fff4cc"/>
<rect y="720" width="1920" height="360" fill="url(#gNightSea)"/>${glints(23, 22, 740, 860, '#ffe9a8')}
<g stroke="#2f3a74" stroke-width="10" fill="none"><circle cx="1460" cy="700" r="118"/><path d="M1460 700L1400 860M1460 700L1520 860"/></g>${ring}
<path d="M0 1080V900C300 820 700 800 960 830C1300 862 1600 820 1920 880V1080Z" fill="#19234d"/>
<path d="M120 880C500 800 900 820 1300 860" stroke="#2c376b" stroke-width="3" fill="none"/>${lights}`);
  }
};

// ── 표지 로고 · 섬 ── 윗줄 '모여봐요'(초록 탭 넷) · 아랫줄 '도로랜드'(색 블록 넷, 높이를 조금씩 엇갈려 통통 튀게) — 10/20 준우
function logoSVG() {
  const TAB = 'M0 22Q0 0 22 0H96Q118 0 118 22V98Q108 118 98 102Q88 118 78 102Q69 118 59 102Q50 118 40 102Q30 118 20 102Q10 118 0 98Z';
  const tab = (x, ch, d) => `<g transform="translate(${x} 34)"><g class="drop" style="--d:${d}"><path d="${TAB}" fill="#237a33" transform="translate(0 9)"/><path d="${TAB}" fill="#3aa64a"/><ellipse cx="34" cy="20" rx="16" ry="7" fill="#fff" opacity=".28"/><text x="59" y="82" text-anchor="middle" class="lg-t1">${ch}</text></g></g>`;
  const blk = (x, y, w, c, dk, ch, d, cls) => `<g transform="translate(${x} ${y})"><g class="pop" style="--d:${d}"><rect y="14" width="${w}" height="${w}" rx="${w * .18}" fill="${dk}"/><rect width="${w}" height="${w}" rx="${w * .18}" fill="${c}"/><rect x="${w * .1}" y="${w * .08}" width="${w * .36}" height="${w * .08}" rx="${w * .04}" fill="#fff" opacity=".28"/><text x="${w / 2}" y="${w * .76}" text-anchor="middle" class="${cls}" fill="${dk}" opacity=".45" transform="translate(0 6)">${ch}</text><text x="${w / 2}" y="${w * .76}" text-anchor="middle" class="${cls}">${ch}</text></g></g>`;
  return tab(250, '모', .05) + tab(382, '여', .13) + tab(514, '봐', .21) + tab(646, '요', .29)
    + `<g transform="translate(784 8)"><g class="drop" style="--d:.4"><path d="M18 64C20 44 24 30 32 18" stroke="#2f8a43" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M32 18C20 6 6 8 0 14C12 12 22 16 32 18ZM32 18C40 2 56 0 64 6C50 8 40 12 32 18ZM32 18C44 16 56 22 60 32C48 24 40 22 32 18Z" fill="#2f9a4c"/></g></g>`
    + blk(146, 200, 186, '#f0558a', '#c3346a', '도', .5, 'lg-t2') + blk(350, 216, 186, '#2f8ff0', '#1d63c2', '로', .6, 'lg-t2')
    + blk(554, 196, 186, '#f6a524', '#c97b0c', '랜', .7, 'lg-t2') + blk(758, 212, 186, '#38a64b', '#227a33', '드', .82, 'lg-t2');
}
function isleSVG() {
  const GC = ['#f27a89', '#f6a83c', '#7dd6c4', '#3a95ee', '#9b84dc', '#ffd94a', '#f27a89', '#7dd6c4'];
  let w = '<circle r="64" fill="none" stroke="#fff" stroke-width="6"/>';
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = f1(64 * Math.cos(a)), y = f1(64 * Math.sin(a)); w += `<line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#fff" stroke-width="3"/><circle cx="${x}" cy="${y}" r="9" fill="${GC[i]}" stroke="#fff" stroke-width="2"/>`; }
  return `<ellipse cx="280" cy="178" rx="272" ry="36" fill="#f3e2ad"/>
<path d="M30 178C70 100 170 78 280 86C380 80 480 110 530 178Z" fill="#6cc069"/><path d="M120 178C150 140 200 128 260 132C300 134 330 150 350 178Z" fill="#5bb15a"/>
<circle cx="90" cy="150" r="16" fill="#3f9b52"/><circle cx="112" cy="140" r="18" fill="#3f9b52"/><circle cx="470" cy="150" r="16" fill="#3f9b52"/><circle cx="500" cy="160" r="12" fill="#3f9b52"/>
<path d="M310 152C330 92 360 92 380 130C396 160 410 98 440 112C460 122 470 140 480 152" stroke="#f27a89" stroke-width="6" fill="none"/><path d="M345 152V112M405 152V118M455 152V124" stroke="#fff" stroke-width="3"/>
<g transform="translate(200 92)"><path d="M0 0L-34 82M0 0L34 82" stroke="#fff" stroke-width="6"/><g class="mini-wheel">${w}</g><circle r="9" fill="#fff"/></g>`;
}

// ── 길 그림 (걸어온 길 · 한 판 흐름 · 계획) ──
function roadSVG(pts, wide) {
  const d = smooth(pts);
  return `<path d="${d}" stroke="#e2c88f" stroke-width="${wide + 14}" fill="none" stroke-linecap="round"/><path class="drawn" pathLength="1" d="${d}" stroke="#f6e7c1" stroke-width="${wide}" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#d2b47b" stroke-width="5" stroke-dasharray="4 26" fill="none" stroke-linecap="round"/>`;
}
const BUILD = {
  logo: el => { el.innerHTML = logoSVG(); },
  isle: el => { el.innerHTML = isleSVG(); },
  erlite: el => { buildERLite(el); },
  trail: el => {
    const X = [240, 540, 840, 1140, 1440, 1640], Y = [560, 584, 560, 584, 560, 580];
    let s = roadSVG([[40, 566]].concat(X.map((x, i) => [x, Y[i]])).concat([[1890, 560]]), 30);
    X.forEach((x, i) => { const c = i === 5 ? '#2f86e0' : '#c8955a'; s += `<path d="M${x} ${Y[i]}V${i % 2 ? 640 : 470}" stroke="${c}" stroke-width="10" stroke-linecap="round"/><circle cx="${x}" cy="${Y[i]}" r="14" fill="${c}" stroke="#fff8e6" stroke-width="5"/>`; });
    el.innerHTML = s;
  },
  flowpath: el => { el.innerHTML = roadSVG([[300, 400], [700, 400], [1100, 400], [1500, 400], [1700, 560], [1500, 720], [1100, 720], [700, 720]], 28); },
  planpath: el => { el.innerHTML = roadSVG([[250, 381], [534, 691], [818, 381], [1102, 691], [1386, 381], [1670, 691]], 26); },
  looparrows: el => {
    let s = '';
    [-45, 45, 135, 225].forEach(a => { const t = a * Math.PI / 180; s += `<path d="M-15-13L15 0L-15 13Z" fill="#d9a400" transform="translate(${f1(380 + 250 * Math.cos(t))} ${f1(350 + 250 * Math.sin(t))}) rotate(${a + 90})"/>`; });
    el.innerHTML = s;
  },
  fireworks: el => {
    const B = [[330, 190, '#ffd94a', 0], [1580, 330, '#7dd6c4', -1.2], [960, 110, '#f27a89', -2.3], [620, 360, '#fff6d6', -.6], [1300, 170, '#ffd94a', -2.9]];
    el.innerHTML = B.map(([x, y, c, d]) => `<div class="fw" style="left:${x}px;top:${y}px;--c:${c}">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${(i * 360 / 14).toFixed(1)}deg;animation-delay:${d}s"></i>`).join('')}</div>`).join('');
  }
};

// ── 섬 지도 (시안 faults/places.json 좌표 그대로: x 동쪽, z 북쪽) ──
const PLACES = [
  ['ferris-hill', '관람차', 28, 26, 'ride'], ['coaster', '롤러코스터', -27, 22, 'ride'], ['harmonia', '하모니아', 0, 5, 'landmark'], ['carousel', '회전목마', 10, 32, 'ride'],
  ['safari', '사파리', -35, -9, 'nature'], ['fountain', '분수 광장', 0, -10.5, 'landmark'], ['tree', '홀로그램 고목', -10, -17, 'landmark'], ['gate', '도로랜드 정문', 0, -102, 'landmark'],
  ['main-street', '메인 스트리트', 0, -70, 'shop'], ['parade', '도로랜드 퍼레이드', 0, -56, 'show'], ['seasons-garden', '포시즌스 가든', -15, -93, 'nature'], ['kids-lagoon', '키즈 라군', -36, -104, 'ride'],
  ['bumper-arena', '범퍼 아레나', -27, -70, 'ride'], ['viking', '바이킹', 25, -88, 'ride'], ['mystery-maze', '미스터리 메이즈', 42, -108, 'nature'], ['harbor', '항구', -84, -84, 'landmark'],
  ['grand-stage', '그랜드 스테이지', -36, -40, 'show'], ['driving-course', '운전면허 시험장', -76, -32, 'ride'], ['cinema-dome', '4D 시네마 돔', -66, 6, 'show'], ['cloud-tower', '클라우드 타워', -94, 24, 'ride'],
  ['maintenance', '관리동 · 정비동', -52, 38, 'service'], ['churros', '츄러스 하우스', -35, 44, 'shop'], ['canopy', '캐노피 어드벤처', -66, 70, 'ride'], ['phantom-house', '팬텀 하우스', -30, 98, 'ride'],
  ['treehouse', '트리하우스 빌리지', -64, 94, 'nature'], ['harmony-fountain', '하모니 파운틴', 0, 50, 'landmark'], ['auditorium', '대강당', -18, 64, 'landmark'], ['sky-drop', '스카이 드롭', 24, 66, 'ride'],
  ['sweet-scoop', '스위트 스쿱', 36, 88, 'shop'], ['staff-lodge', '직원 숙소', 60, 90, 'service'], ['food-court', '푸드코트', 62, 68, 'shop'], ['light-revolution', '라이트 레볼루션', 46, 6, 'ride'],
  ['galaxy-swing', '갤럭시 스윙', 56, 32, 'ride'], ['magic-teacup', '매직 티컵', 33, -15, 'ride'], ['sky-flyer', '스카이 플라이어', 52, -18, 'ride'], ['sky-cruise', '스카이 크루즈', 22, -30, 'ride'],
  ['lighthouse', '등대', 123, -8, 'landmark'], ['mirror-lake', '미러 레이크', 62, -48, 'nature'], ['splash-river', '스플래시 리버', 94, -36, 'ride'], ['forest-camp', '포레스트 캠프', 64, -86, 'nature']
];
const KC = { ride: '#e0607a', landmark: '#2f86e0', nature: '#2c7a3c', shop: '#f6a83c', show: '#8f78d6', service: '#a48b43' };
// 레벨 자리: [레벨, 이름표 dx, dy, 정렬] (지도 좌표: 위 = 북)
const LVMAP = {
  harmonia: ['L1', 0, -10, 'middle'], 'mystery-maze': ['L2', 9, 3, 'start'], 'ferris-hill': ['L3', 9, 3, 'start'], safari: ['L4', -9, 3, 'end'],
  coaster: ['L5', -9, 3, 'end'], 'driving-course': ['L5', -9, 0, 'end'], gate: ['L6', 0, 15, 'middle'], tree: ['L7', -9, 10, 'end'], 'grand-stage': ['L8', -9, 3, 'end']
};
const MAP_PATHS = [
  [[[0, -44], [0, -70], [0, -97]], 7],
  [[[0, -64], [-10, -65], [-17, -66]], 3.2], [[[0, -90], [-14, -97], [-27, -102]], 3.2], [[[-27, -102], [-46, -98], [-62, -90], [-70, -76]], 3.2],
  [[[0, -84], [10, -87], [16, -88]], 3.2], [[[0, -100], [16, -104], [30, -108]], 3.2],
  [[[6, -44], [24, -46], [44, -48]], 3.4], [[[44, -48], [46, -62], [60, -64], [76, -58], [84, -46]], 3.2], [[[60, -64], [64, -77]], 3],
  [[[20, -4], [30, -4], [44, -6], [60, -8], [80, -8], [104, -8], [118, -8]], 3.6], [[[12, -21], [18, -26]], 3],
  [[[44, -6], [60, 8], [66, 30], [68, 58]], 3.2], [[[68, 58], [66, 80], [56, 84], [42, 86]], 3],
  [[[2, 19], [2, 44]], 3.6], [[[4, 55], [14, 62], [20, 64]], 3], [[[-4, 55], [-10, 59]], 3],
  [[[2, 40], [-14, 42], [-30, 46]], 3.2], [[[-30, 46], [-44, 45], [-46, 44]], 3], [[[-30, 46], [-34, 66], [-31, 88]], 3], [[[-34, 66], [-50, 80], [-57, 87]], 3], [[[-44, 48], [-56, 60], [-61, 65]], 3],
  [[[-14, -14], [-24, -28], [-28, -33]], 3.2], [[[-24, -28], [-44, -26], [-60, -28], [-63, -30]], 3.2],
  [[[-60, -28], [-58, -6], [-60, 0]], 3], [[[-58, -6], [-74, -14], [-90, 0], [-94, 18]], 3],
  [[[0, -44], [0, -10]], 5], [[[8, 10], [20, 20], [28, 26]], 4], [[[-8, 10], [-20, 18], [-27, 22]], 4], [[[-10, 0], [-24, -5], [-35, -9]], 4], [[[4, 16], [10, 32]], 3.4]
];
function distSeg(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
function buildMap(svg) {
  const R = th => 128 + 3.2 * Math.sin(3 * th + .5) + 2.2 * Math.sin(5 * th + 1.3) + 1.3 * Math.sin(7 * th + 2.1);
  const ring = off => { let d = ''; for (let i = 0; i <= 180; i++) { const th = i / 180 * Math.PI * 2, r = R(th) + off; d += (i ? 'L' : 'M') + f1(r * Math.cos(th)) + ' ' + f1(-r * Math.sin(th)); } return d + 'Z'; };
  const pd = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + (-p[1])).join('');
  let s = `<path d="${ring(10)}" fill="#a5ecf0" opacity=".55"/><path d="${ring(2)}" fill="#f4e2ae"/><path d="${ring(-6)}" fill="#a6d873"/><path d="${ring(-34)}" fill="#9bd06a" opacity=".55"/>`;
  s += MAP_PATHS.map(([p, w]) => `<path d="${pd(p)}" stroke="#d8bf86" stroke-width="${w + 1.6}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  s += MAP_PATHS.map(([p, w]) => `<path d="${pd(p)}" stroke="#f6e8c2" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
  s += '<circle cx="0" cy="-5" r="13" fill="#f6e8c2" stroke="#d8bf86" stroke-width="1.2"/>';
  const rnd = rng(9); let n = 0;
  for (let k = 0; k < 1400 && n < 200; k++) {
    const th = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * (R(th) - 12), x = rr * Math.cos(th), z = rr * Math.sin(th);
    if (Math.hypot(x, z) < 18 || PLACES.some(p => Math.hypot(p[2] - x, p[3] - z) < 9)) continue;
    if (MAP_PATHS.some(([p, w]) => p.some((a, i) => i < p.length - 1 && distSeg(x, z, a, p[i + 1]) < w / 2 + 3.5))) continue;
    s += `<circle cx="${f1(x)}" cy="${f1(-z)}" r="${f1(2.2 + rnd() * 1.4)}" fill="${rnd() < .5 ? '#5bb15a' : '#4aa34a'}"/>`; n++;
  }
  PLACES.forEach(([id, name, x, z, kind], i) => { if (!LVMAP[id]) s += `<g class="pin" style="--d:${(i * .012).toFixed(3)}"><circle cx="${x}" cy="${-z}" r="2.8" fill="${KC[kind]}" stroke="#fff" stroke-width=".9"><title>${name}</title></circle></g>`; });
  Object.keys(LVMAP).forEach((id, j) => {
    const [, name, x, z] = PLACES.find(p => p[0] === id), [lv, dx, dy, anc] = LVMAP[id];
    const awake = +lv.slice(1) >= 5, col = awake ? '#2f86e0' : '#f6a83c', tc = awake ? '#fff' : '#5b4328';
    s += `<g class="pin" style="--d:${(.45 + j * .07).toFixed(2)}"><circle class="pring" cx="${x}" cy="${-z}" r="6.5" fill="none" stroke="${col}" stroke-width="1.6"/><circle cx="${x}" cy="${-z}" r="6.5" fill="${col}" stroke="#fff" stroke-width="1.4"/><text class="mlv" x="${x}" y="${f1(-z + 1.9)}" text-anchor="middle" fill="${tc}">${lv}</text><text class="mlabel" x="${x + dx}" y="${-z + dy}" text-anchor="${anc}">${name}</text></g>`;
  });
  s += '<g transform="translate(130 -128)"><circle r="9" fill="#fff8e6" opacity=".92"/><path d="M0-6L3.6 3.5H-3.6Z" fill="#e0607a"/><text class="mcap" y="-12" text-anchor="middle">북</text></g>';
  s += '<g transform="translate(-142 140)"><path d="M0 0H50M0-3V3M50-3V3" stroke="#fff" stroke-width="1.6"/><text class="mcap" x="25" y="-4" text-anchor="middle">50 m</text></g>';
  svg.innerHTML = s;
}

// ── 관람차: 12줄 × 전구 10개 ──
function buildWheel(svg) {
  const cx = 380, cy = 380, R = 322, GC = ['#f27a89', '#f6a83c', '#7dd6c4', '#3a95ee', '#9b84dc', '#ffd94a'];
  let s = `<path d="M${cx} ${cy}L170 792M${cx} ${cy}L590 792" stroke="#f3e9d2" stroke-width="22" stroke-linecap="round"/><path d="M226 650H534" stroke="#f3e9d2" stroke-width="12"/><rect x="110" y="784" width="540" height="26" rx="13" fill="#e9dcc0"/>`;
  s += `<g class="wheel"><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#fff4dc" stroke-width="12"/><circle cx="${cx}" cy="${cy}" r="${R - 26}" fill="none" stroke="#fff4dc" stroke-width="4" opacity=".6"/>`;
  let bulbs = '', gons = '', burst = '';
  for (let L = 0; L < 12; L++) {
    const a = -Math.PI / 2 + L * Math.PI / 6, c = Math.cos(a), si = Math.sin(a);
    s += `<line x1="${cx}" y1="${cy}" x2="${f1(cx + R * c)}" y2="${f1(cy + R * si)}" stroke="#fff4dc" stroke-width="5" opacity=".85"/>`;
    for (let k = 0; k < 10; k++) { const r = 122 + k * 20, x = f1(cx + r * c), y = f1(cy + r * si); bulbs += `<g class="bulb" data-l="${L}" data-k="${k}"><circle class="halo" cx="${x}" cy="${y}" r="13"/><circle class="core" cx="${x}" cy="${y}" r="7.5"/></g>`; }
    const gx = f1(cx + R * c), gy = f1(cy + R * si);
    gons += `<g class="gon" data-l="${L}" style="transform-origin:${gx}px ${gy}px"><path d="M${gx} ${gy}V${f1(gy + 20)}" stroke="#fff4dc" stroke-width="4"/><rect x="${f1(gx - 26)}" y="${f1(gy + 18)}" width="52" height="42" rx="14" fill="${GC[L % 6]}"/><rect class="gw" x="${f1(gx - 17)}" y="${f1(gy + 26)}" width="34" height="16" rx="6"/></g>`;
    if (L === 2) { const tx = f1(cx + 302 * c), ty = f1(cy + 302 * si); burst = `<g class="burst" id="wheelBurst" style="transform-origin:${tx}px ${ty}px">${Array.from({ length: 8 }, (_, i) => { const b = i / 8 * Math.PI * 2; return `<path d="M${f1(tx + 18 * Math.cos(b))} ${f1(ty + 18 * Math.sin(b))}L${f1(tx + 34 * Math.cos(b))} ${f1(ty + 34 * Math.sin(b))}" stroke="#fff3b0" stroke-width="5" stroke-linecap="round"/>`; }).join('')}</g>`; }
  }
  s += bulbs + gons + burst + '</g>';
  s += `<circle cx="${cx}" cy="${cy}" r="100" fill="#fff8e6" stroke="#f0d79a" stroke-width="6"/><text class="hubnum" x="${cx}" y="${cy + 14}" text-anchor="middle" id="wheelCnt">88</text><text class="hubsub" x="${cx}" y="${cy + 54}" text-anchor="middle">/ 120</text>`;
  svg.innerHTML = s;
}

// ── 핵심 ER (db/schema.sql 에서 고른 14표) ──
const ENT = {
  level: [0, 0, '레벨', ['level PK', 'track · project · kit']],
  concept: [1, 0, '수업 개념', ['id PK', 'level FK · name']],
  fault_template: [2, 0, '고장 틀', ['machine FK · star', 'definition jsonb']],
  repair_session: [3, 0, '고치기 한 번', ['template FK · outcome', 'mixed_levels'], 1],
  attempt: [4, 0, '시험 회차', ['session·round PK', 'pass · stop_cell']],
  place: [0, 1, '장소', ['id PK', 'name · area']],
  machine: [1, 1, '기계', ['place FK', 'next_machine FK']],
  repair_record: [3, 1, '성공 기록', ['session FK UNIQUE', 'seconds · attempts'], 1],
  session_seat: [4, 1, '맡은 쪽', ['session·student PK', 'role 회로 | 코드'], 1],
  season: [0, 2, '시즌 12주', ['id PK', 'starts_on · ends_on']],
  stage: [1, 2, '단계', ['machine·season·no PK', 'goal 120']],
  light_point: [2, 2, '전구', ['stage·line·bulb PK', 'record FK UNIQUE'], 1],
  cell_ledger: [3, 2, '포인트 장부', ['student FK', 'delta · reason']],
  student: [4, 2, '아이', ['id PK · dls_level FK', 'class_weekday'], 1]
};
const REL = [['level', 'concept', '1', 'N'], ['concept', 'fault_template', '1', 'N'], ['fault_template', 'repair_session', '1', 'N'], ['repair_session', 'attempt', '1', 'N'],
  ['place', 'machine', '1', 'N'], ['machine', 'fault_template', '1', 'N'], ['machine', 'stage', '1', 'N'], ['season', 'stage', '1', 'N'], ['stage', 'light_point', '1', 'N'],
  ['repair_session', 'repair_record', '1', '0..1'], ['repair_record', 'light_point', '1', '0..1'], ['repair_session', 'session_seat', '1', 'N'], ['student', 'session_seat', '1', 'N'], ['student', 'cell_ledger', '1', 'N']];
const HOT_REL = ['student>session_seat', 'repair_session>session_seat', 'repair_session>repair_record', 'repair_record>light_point'];
function buildER(host) {
  const W = 300, H = 176, X = c => 290 + c * 335, Y = r => 336 + r * 256, C = n => [X(ENT[n][0]), Y(ENT[n][1])];
  const edge = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min((W / 2 + 8) / Math.abs(dx || 1e-9), (H / 2 + 8) / Math.abs(dy || 1e-9)); return [a[0] + dx * t, a[1] + dy * t]; };
  let lines = '', labs = '';
  REL.forEach(([a, b, ea, eb], i) => {
    const p = edge(C(a), C(b)), q = edge(C(b), C(a)), hot = HOT_REL.includes(a + '>' + b);
    lines += `<line class="er-l${hot ? ' hot' : ''}" x1="${f1(p[0])}" y1="${f1(p[1])}" x2="${f1(q[0])}" y2="${f1(q[1])}" pathLength="1" style="--d:${(.2 + i * .05).toFixed(2)}"/>`;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[0] - p[0]) / L, ny = (q[1] - p[1]) / L, px = -ny * 18, py = nx * 18;
    labs += `<text class="er-lab" x="${f1(p[0] + nx * 22 + px)}" y="${f1(p[1] + ny * 22 + py + 7)}" text-anchor="middle">${ea}</text><text class="er-lab" x="${f1(q[0] - nx * 22 + px)}" y="${f1(q[1] - ny * 22 + py + 7)}" text-anchor="middle">${eb}</text>`;
  });
  let cards = '';
  Object.keys(ENT).forEach((n, i) => { const [c, r, ko, f, hot] = ENT[n]; cards += `<div class="ent pop${hot ? ' hot' : ''}" style="--d:${(.1 + i * .04).toFixed(2)};left:${X(c) - W / 2}px;top:${Y(r) - H / 2}px"><span class="ek">${ko}</span><span class="en">${n}</span>${f.map(t => `<span class="fld">${t}</span>`).join('')}</div>`; });
  const note = `<p class="er-note fade" style="--d:1.1;left:${X(2) - 150}px;top:${Y(1) - 62}px;width:300px">고치기 한 번<br>→ 성공 기록 하나<br>→ <mark>전구 하나</mark></p>`;
  const path = ['student', 'session_seat', 'repair_session', 'repair_record', 'light_point'].map((n, i) => (i ? 'L' : 'M') + C(n).join(' ')).join('');
  host.innerHTML = `<svg class="er-lines" viewBox="0 0 1920 1080" aria-hidden="true">${lines}${labs}</svg>${cards}${note}<span class="er-dot" style="offset-path:path('${path}')"></span>`;
}

// ── 6장 DB: 핵심 표 5개 (db/schema.sql 의 실제 표 · 열 이름 그대로, MySQL Workbench 꼴) ──
// 표: [왼쪽, 위, 한국어 이름, 열 [표시, 열, 뜻], 노란 표] · 표시 k = 기본키(열쇠) · f = 외래키(빨간 마름모) · '' = 보통 열
// 아이 ↔ 고치기는 schema 의 연결 표 session_seat 로 이어진 여럿 대 여럿 — 상자 대신 선 이름으로만 적는다
// 표 크기(420 × 256)는 2-slides.css 의 .etb 와 맞춘다 — 선 끝 좌표가 이 크기를 가정한다
const ERL = {
  student: [120, 252, '아이', [['k', 'id', '계정'], ['', 'display_name', '이름'], ['f', 'dls_level', '듣는 레벨'], ['', 'class_weekday', '수업 요일']]],
  repair_session: [750, 252, '고치기', [['k', 'id', '고유 번호'], ['f', 'template_id', '어떤 고장'], ['', 'opened_at', '시작한 때'], ['', 'outcome', '결과']]],
  fault_template: [1380, 252, '고장', [['k', 'id', '고유 번호'], ['f', 'machine_id', '놀이기구'], ['f', 'concept_id', '수업 개념'], ['', 'title', '고장 이름']]],
  repair_record: [750, 612, '고친 기록', [['k', 'id', '고유 번호'], ['f', 'session_id', '어느 고치기'], ['', 'solved_at', '고친 때'], ['', 'attempts', '시험 횟수']]],
  light_point: [1380, 612, '전구', [['k', 'machine_id', '놀이기구'], ['k', 'line', '몇째 줄'], ['k', 'bulb', '몇째 전구'], ['f', 'record_id', '고친 기록']], 1]
};
// 선: [x1, y1, x2, y2, 앞 끝, 뒤 끝] — one 하나(두 줄) · many 여러 개(세 갈래) · zone 없거나 하나(동그라미 + 줄)
const ERL_REL = [[540, 380, 750, 380, 'many', 'many'], [1170, 380, 1380, 380, 'many', 'one'], [960, 508, 960, 612, 'one', 'zone'], [1170, 740, 1380, 740, 'one', 'zone']];
function erlEnd(kind, x, y, ux, uy) {
  const px = -uy, py = ux, at = d => [x - ux * d, y - uy * d];
  const bar = d => { const [cx, cy] = at(d); return `<line class="ln" x1="${f1(cx + px * 15)}" y1="${f1(cy + py * 15)}" x2="${f1(cx - px * 15)}" y2="${f1(cy - py * 15)}"/>`; };
  if (kind === 'one') return bar(12) + bar(22);
  if (kind === 'zone') { const [cx, cy] = at(31); return bar(12) + `<circle class="ln o" cx="${f1(cx)}" cy="${f1(cy)}" r="8.5"/>`; }
  const [ax, ay] = at(30);
  return [-17, 0, 17].map(s => `<line class="ln" x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(x + px * s)}" y2="${f1(y + py * s)}"/>`).join('') + bar(38);
}
function buildERLite(host) {
  const KEY = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle class="pk" cx="7" cy="12" r="4.6"/><path class="pk" d="M11.6 12H21M17.5 12v3.6M20.5 12v2.8"/></svg>';
  const DIA = c => `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="${c}" d="M12 4l7.5 8-7.5 8-7.5-8z"/></svg>`;
  let cards = '';
  Object.keys(ERL).forEach((n, i) => {
    const [x, y, ko, cols, hot] = ERL[n];
    const rows = cols.map(([m, c, t]) => `<li>${m === 'k' ? KEY : DIA(m === 'f' ? 'fk' : 'co')}<code>${c}</code><span>${t}</span></li>`).join('');
    cards += `<div class="etb pop${hot ? ' hot' : ''}" style="--d:${(.15 + i * .1).toFixed(2)};left:${x}px;top:${y}px"><h3><b>${ko}</b><code>${n}</code></h3><ul>${rows}</ul></div>`;
  });
  let s = '';
  ERL_REL.forEach(([x1, y1, x2, y2, a, b], i) => {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, d = (.65 + i * .1).toFixed(2);
    s += `<line class="ln dr" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" pathLength="1" style="--d:${d}"/>`;
    s += `<g class="fade" style="--d:${(+d + .35).toFixed(2)}">${erlEnd(a, x1, y1, -ux, -uy)}${erlEnd(b, x2, y2, ux, uy)}</g>`;
  });
  s += '<g class="fade" style="--d:1"><text class="via-k" x="645" y="364" text-anchor="middle">참여</text><text class="via" x="645" y="410" text-anchor="middle">session_seat</text></g>';
  // 읽는 법 (오른쪽 위): 선 끝 모양 셋
  let lx = 1222; s += '<g class="fade" style="--d:1.2">';
  [['one', '하나', 48], ['many', '여러 개', 86], ['zone', '없거나 하나', 132]].forEach(([k, t, w]) => {
    s += `<line class="ln" x1="${lx}" y1="164" x2="${lx + 66}" y2="164"/>${erlEnd(k, lx + 66, 164, 1, 0)}<text class="lg" x="${lx + 80}" y="173">${t}</text>`;
    lx += 80 + w + 42;
  });
  host.innerHTML = `<svg viewBox="0 0 1920 1080" aria-hidden="true">${s}</g></svg>${cards}`;
}
