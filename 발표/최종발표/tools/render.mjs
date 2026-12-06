// Presentation renders of the 도로랜드 app (no repo files are changed).
// /opt/homebrew/bin/node render.mjs [only-name ...]   — output PNGs next to this script
import { launch } from '/Users/dasuks/dev/projects/dorobus-icpbl/프로토타입/tests/e2e/cdp.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { inflateSync } from 'node:zlib';

const OUT = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL('/Users/dasuks/dev/projects/dorobus-icpbl/프로토타입/index.html').href + '?present=1';
const HELP = readFileSync(join(OUT, 'page-helpers.js'), 'utf8');
const W = 1920, H = 1080;
const want = process.argv.slice(2);
const doIt = (n) => !want.length || want.includes(n);

// tiny PNG reader: size + alpha bounding box (for tight cutouts and the transparency check)
function png(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) { const len = buf.readUInt32BE(p), type = buf.toString('ascii', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; } else if (type === 'IDAT') idat.push(d); p += 12 + len; }
  const bpp = ct === 6 ? 4 : 3, raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) { const a = x >= bpp ? px[y * stride + x - bpp] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= bpp && y ? px[(y - 1) * stride + x - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      px[y * stride + x] = (row[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f]) & 255; } }
  const alpha = (x, y) => (bpp === 4 ? px[(y * w + x) * 4 + 3] : 255);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  if (bpp === 4) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha(x, y) > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { w, h, rgba: bpp === 4, corners: [alpha(0, 0), alpha(w - 1, 0), alpha(0, h - 1), alpha(w - 1, h - 1)], box: { x0, y0, x1, y1 } };
}

const b = await launch({ width: W, height: H });
const sleep = b.sleep;
const E = (fnBody) => b.eval('(function(){ var D = DL.appDebug; ' + fnBody + ' })()');
const shot = async (name, clip, transparent) => {
  await b.send('Emulation.setDefaultBackgroundColorOverride', transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  const r = await b.send('Page.captureScreenshot', Object.assign({ format: 'png', captureBeyondViewport: false }, clip ? { clip } : {}));
  const buf = Buffer.from(r.data, 'base64'); writeFileSync(join(OUT, name), buf);
  const info = png(buf); console.log('  ' + name + '  ' + info.w + 'x' + info.h + (transparent ? '  corners alpha ' + info.corners.join('/') : ''));
  return info;
};
// transparent 3D cutout: full frame → alpha box → recapture that box (+5%) scaled so the long side = 1200
async function cutShot(name) {
  const full = await shot(name, null, true), bx = full.box;
  if (bx.x1 < 0) throw new Error(name + ': nothing drawn');
  const pad = Math.max(bx.x1 - bx.x0, bx.y1 - bx.y0) * 0.05; let x = bx.x0 - pad, y = bx.y0 - pad, w = bx.x1 - bx.x0 + 2 * pad, h = bx.y1 - bx.y0 + 2 * pad;
  if (w < h * 0.8) { x -= (h * 0.8 - w) / 2; w = h * 0.8; } if (h < w * 0.8) { y -= (w * 0.8 - h) / 2; h = w * 0.8; }   // roughly square
  return shot(name, { x, y, width: w, height: h, scale: 1200 / Math.max(w, h) }, true);
}
// DOM panel crop: element rect + 24px. transparent = hide everything else
async function uiShot(name, sel, transparent) {
  await b.eval(transparent ? `__R.only([${JSON.stringify(sel)}], true)` : `__R.css('r-clean', '')`);
  if (!/acid/.test(name)) await b.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur(), true');   // no focus ring on the first button
  await sleep(250);
  const r = await b.eval(`(function(){ var r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
  const s = await shot(name, { x: r.x - 24, y: r.y - 24, width: r.w + 48, height: r.h + 48, scale: 1 }, transparent);
  await b.eval(`__R.css('r-clean', '')`);
  return s;
}
async function load(dsf) {
  await b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: dsf, mobile: false });
  await b.goto(PAGE);
  if (!(await b.waitFor('!!window.DL && !!DL.appDebug && DL.UI && DL.UI.worldReady && DL.Main.worldOK()', 60000, 250))) throw new Error('app did not load');
  await b.eval(HELP); await b.eval('DL.MobaControls.noLock = true');
}
async function island() {
  await E('D.go(2); return 1');
  if (!(await b.waitFor('DL.appDebug.step() === 2 && DL.state.screen === "island" && !document.querySelector(".d-ov.on") && DL.appDebug.hub.ready()', 30000))) throw new Error('no island');
  await sleep(1500);
}
// boss raid: skip intro, pin Rollo at the centre (sliding in so its cars trail behind it), keep everyone alive, fixed camera
const CAMDIR = [-12, -15];
async function raid(cam) {
  await E('D.go(6); return 1');
  await b.waitFor('!!DL.appDebug.raid() && DL.appDebug.raid().inIntro && DL.appDebug.raid().inIntro()', 15000, 50);
  await E(`var G = D.raid(); if (G.inIntro()) G.skipIntro(); var s = G.state(), sc = G.scene(), cam = sc.activeCamera, F = Math.atan2(${CAMDIR}), t0 = performance.now();
    s.quizDone = [true, true]; s.boss.hp = s.boss.hpMax; window.__rv = ${JSON.stringify(cam)};
    sc.onBeforeRenderObservable.add(function () { var k = Math.min(1, (performance.now() - t0) / 1500);
      s.boss.x = 7 * (1 - k); s.boss.z = 8.75 * (1 - k); s.boss.face = F; s.boss.move = null; s.boss.act = { kind: 'hold', until: 1e9 }; s.teles = []; s.queue = [];
      s.boss.hp = Math.max(s.boss.hp, s.boss.hpMax * (s.boss.phase === 2 ? 0.3 : 0.8));
      s.players.forEach(function (p) { p.hp = p.hpMax; p.down = false; });
      var v = window.__rv; cam.fov = v.fov; cam.position.set(v.p[0], v.p[1], v.p[2]); cam.setTarget(new BABYLON.Vector3(v.t[0], v.t[1], v.t[2])); });
    return 1`);
  await sleep(2300);
}
const meAt = (x, z) => E(`var m = D.raid().state().players[0]; m.x = ${x}; m.z = ${z}; m.moveTo = null; m.face = Math.atan2(-m.x, -m.z); Object.keys(m.cds).forEach(function (k) { m.cds[k] = 0; }); return 1`);
const KEY = { KeyQ: 81, KeyW: 87, KeyE: 69, KeyR: 82 };
async function cast(code) {
  const g = await E('return D.raid().ground(0, 0)');
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: code.slice(3).toLowerCase(), windowsVirtualKeyCode: KEY[code] });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: code.slice(3).toLowerCase(), windowsVirtualKeyCode: KEY[code] });
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x: g.x, y: g.y - 30, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
  await sleep(160);
}
// cut Rollo out of the raid scene: party sent away (no hit flashes), camera in front 3/4, eyes open
async function cutRollo(name, dist) {
  await E(`var G = D.raid(), s = G.state(); s.players.forEach(function (p, i) { p.bot = false; p.moveTo = null; p.x = -12 + i; p.z = 12; });
    var F = Math.atan2(${CAMDIR}), a = F + 0.6; window.__rv = { p: [Math.sin(a) * ${dist}, ${dist} * 0.36, Math.cos(a) * ${dist}], t: [0, ${dist} * 0.17, 0], fov: 0.6 };
    __R.only(['.rd-canvas'], true); return __R.cut(G.scene(), ['boss', 'car0', 'car1', 'car2'].map(function (n) { return G.scene().getTransformNodeByName(n); }))`);
  await sleep(1800);
  await b.waitFor('(function(){ var m = DL.appDebug.raid().scene().getMeshByName("pd"); return !m || m.isEnabled(); })()', 6000, 16);
  await cutShot(name);
}

try {
  /* ───────── A. 3D scenes (device scale 1) ───────── */
  await load(1);
  await island();
  await sleep(2500);   // models · helmets · shadows settle
  await E(`var s = DL.World.scene(); __R.only(['#world-canvas']);
    s.transformNodes.filter(function (t) { return /^goal-beacon$|^marker-/.test(t.name); }).forEach(function (t) { t.getChildMeshes().forEach(function (m) { m.isVisible = false; }); });
    s.getMeshByName('boss-glow').visibility = 0.45; return 1`);
  const cine = "DL.World.scene(), DL.World.scene().getCameraByName('cine')";
  if (doIt('island-hero')) { await E(`__R.camOn(${cine}, [92, 88, -138], [-6, 10, 12], 0.62); return 1`); await sleep(2500); await shot('island-hero.png'); }
  if (doIt('island-plaza')) { await E(`DL.World.player.place(1, -17, 2.6); __R.camOn(${cine}, [-17, 17, -57], [6, 3, -6], 0.72); return 1`); await sleep(2000); await shot('island-plaza.png'); }

  if (doIt('myroom-portal')) {
    await E('D.go(1); DL.Main.go("room"); return 1');
    await b.waitFor('DL.World.active() === "room" && !!DL.World.roomPos()', 20000);
    await sleep(1500); await E('DL.World.player.walkTo(-1.9, 2.7); return 1'); await sleep(3000);
    await E(`DL.World.player.face(2.4); var s = DL.World.roomScene(); __R.camOn(s, s.getCameraByName('room-cine'), [4.6, 3.8, -6.6], [-0.2, 1.75, 3.4], 0.6); return 1`);
    await sleep(1800); await shot('myroom-portal.png');
  }
  if (doIt('cut-kid')) {   // the kid wearing the Rollo helmet, cut out of the room (soft light)
    if (!(await b.eval('DL.World.active() === "room"'))) { await E('D.go(1); DL.Main.go("room"); return 1'); await b.waitFor('DL.World.active() === "room" && !!DL.World.roomPos()', 20000); await sleep(1500); }
    await E(`DL.update(function (s) { s.player.inventory = s.player.inventory || []; if (!DL.Cosmetics.owns(s.player, 'rollo-helmet')) s.player.inventory.push({ id: 'rollo-helmet', kind: 'cosmetic' }); DL.Cosmetics.setWear(s.player, 'rollo-helmet'); }); DL.Cosmetics.apply(); DL.World.player.face(2.4); return 1`);
    await sleep(1500);
    await E(`var s = DL.World.roomScene(), r = [s.getTransformNodeByName('av-me')], skip = /^blob$|^f$/; __R.only(['#world-canvas'], true); __R.cut(s, r, skip);
      var c = __R.box(r, skip).c, a = 2.4 - 0.4; __R.camOn(s, s.getCameraByName('room-cine'), [c.x + Math.sin(a) * 5.2, c.y + 1.6, c.z + Math.cos(a) * 5.2], [c.x, c.y, c.z], 0.5); return 1`);
    await sleep(1500); await cutShot('cut-kid.png');
  }

  if (doIt('raid-arena') || doIt('lava-cave')) {
    await raid({ p: [-12, 7.5, -15], t: [0, 1.8, 0], fov: 0.75 });
    await b.eval(`__R.only(['.rd-canvas', '.rd-pop'])`);
    await meAt(-5.4, -2.6);
    await sleep(600);
    await cast('KeyW'); await sleep(650); await shot('raid-arena.png');
    await E(`D.raid().force('transform'); return 1`);
    await b.waitFor('(function(){ var G = DL.appDebug.raid(); return !G.state().trans && G.quizView().cave.on; })()', 15000, 100);
    await E(`window.__rv = { p: [-13, 8.5, -16], t: [0, 1.6, 0], fov: 0.72 }; return 1`);
    await sleep(1500); await meAt(-5.6, -1.6); await sleep(300);
    await cast('KeyW'); await sleep(650); await shot('lava-cave.png');
  }
  if (doIt('cut-rollo')) { await raid({ p: [-12, 7.5, -15], t: [0, 1.8, 0], fov: 0.75 }); await cutRollo('cut-rollo.png', 11); }
  if (doIt('cut-rollo-phase2')) {
    await raid({ p: [-12, 7.5, -15], t: [0, 1.8, 0], fov: 0.75 });
    await E(`D.raid().force('transform'); return 1`);
    await b.waitFor('(function(){ var G = DL.appDebug.raid(); return !G.state().trans && G.quizView().cave.on; })()', 15000, 100);
    await sleep(800); await cutRollo('cut-rollo-phase2.png', 14);
  }

  // island cutouts: the ferris wheel, Harmonia
  if (doIt('cut-wheel') || doIt('cut-harmonia')) {
    await island();
    await E(`__R.only(['#world-canvas'], true); var L = DL.World.scene().getLightByName('hemi'); L.intensity *= 2.2; L.groundColor = BABYLON.Color3.FromHexString('#C9B6A6'); var ip = DL.World.scene().imageProcessingConfiguration; ip.isEnabled = true; ip.exposure = 1.3; return 1`);   // no fog/sky bounce in a cutout: lift the fill light
    await sleep(2500);
    const frame = (node, skip, dir, k, lift) => E(`var s = DL.World.scene(), r = [s.getTransformNodeByName('${node}')]; __R.cut(s, r, ${skip}); var bx = __R.box(r, ${skip}), c = bx.c, d = bx.size * ${k};
      __R.camOn(s, s.getCameraByName('cine'), [c.x + ${dir[0]} * d, c.y + d * ${lift}, c.z + ${dir[1]} * d], [c.x, c.y, c.z], 0.5); return 1`);
    if (doIt('cut-wheel')) { await frame('wheel', 'null', [-0.62, -0.78], 1.25, 0.12); await sleep(1500); await cutShot('cut-wheel.png'); }
    if (doIt('cut-harmonia')) { await frame('harmonia', 'null', [-0.55, -0.83], 1.5, 0.3); await sleep(1500); await cutShot('cut-harmonia.png'); }
  }

  /* ───────── B. UI panels (device scale 2) ───────── */
  if (want.length && !want.some((n) => n.startsWith('ui-'))) throw 'done';
  await load(2);
  // a little progress so the panels look lived-in: water skills grown, acid-rain family open, a mixed QWER loadout
  await E(`var S = D.model().skills, L = { dash: 12, bubble: 9, whirl: 14, tide: 7, 'rain-dash': 3, 'rain-bubble': 5, 'rain-whirl': 2, 'rain-tide': 4 };
    Object.keys(L).forEach(function (id) { S[id].level = L[id]; S[id].xp = 0; }); D.model().loadout = { KeyQ: 'dash', KeyW: 'rain-bubble', KeyE: 'whirl', KeyR: 'rain-tide' }; DL.emit('state', { path: 'player', value: DL.state.player }); return 1`);
  if (doIt('ui-dashboard-card') || doIt('ui-minigame-tab') || doIt('ui-acid-rain')) {
    await E('DL.Main.go("dashboard"); return 1'); await b.waitFor('!!document.querySelector(".raid-card")', 8000); await sleep(1200);
    if (doIt('ui-dashboard-card')) await uiShot('ui-dashboard-card.png', '.raid-card', true);
    await E('document.querySelector("[data-dashtab=games]").click(); return 1'); await b.waitFor('!!document.querySelector(".mg-card")', 4000); await sleep(600);
    if (doIt('ui-minigame-tab')) await uiShot('ui-minigame-tab.png', '.mg-card', true);
    if (doIt('ui-acid-rain')) {
      await E('document.querySelector("[data-mgplay]").click(); return 1');
      await b.waitFor('!!document.querySelector("[data-arinput]") && DL.state && document.activeElement && document.activeElement.hasAttribute("data-arinput")', 8000);
      await sleep(9000);
      for (let i = 0; i < 2; i++) {   // type the lowest word twice so the score is not zero
        const word = await b.eval('(function(){ var w = [].slice.call(document.querySelectorAll("[data-arwords] > *")).map(function (e) { return [e.getBoundingClientRect().top, e.textContent.trim()]; }).sort(function (a, b) { return b[0] - a[0]; })[0]; return w ? w[1] : ""; })()');
        if (word) { await b.send('Input.insertText', { text: word }); await b.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13 }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Enter', key: 'Enter', windowsVirtualKeyCode: 13 }); }
        await sleep(900);
      }
      await uiShot('ui-acid-rain.png', '.mg-modal-box', true);
      await E('document.querySelector("[data-mgclose]").click(); return 1');
    }
  }
  if (doIt('ui-operator')) {
    await E('DL.Main.go("operator", { section: "boss" }); return 1'); await b.waitFor('!!document.querySelector("[data-form=boss]")', 6000); await sleep(800);
    await uiShot('ui-operator.png', '.op-view', true);
    await E('DL.Main.go("dashboard"); return 1'); await sleep(800);
  }
  if (doIt('ui-skillbook') || doIt('ui-minigames') || doIt('ui-party')) {
    await island();
    if (doIt('ui-skillbook')) { await E('DL.SkillBook.open(); return 1'); await sleep(900); await uiShot('ui-skillbook.png', '.sb-card', true); await E('DL.SkillBook.close(); return 1'); }
    if (doIt('ui-minigames')) { await E('DL.MinigamePortal.open(); return 1'); await sleep(900); await uiShot('ui-minigames.png', '.mp-box', true); await E('DL.MinigamePortal.close(); return 1'); }
    if (doIt('ui-party')) { await E('D.go(5); return 1'); await b.waitFor('document.querySelectorAll(".d-party .d-ps").length === 4', 8000); await sleep(900); await uiShot('ui-party.png', '.d-party', true); }
  }
} catch (e) { if (e !== 'done') { console.error('FAILED:', e && e.stack || e); process.exitCode = 1; } }
finally { if (b.errors.length) console.log('page errors:', b.errors.slice(0, 5)); b.close(); }
