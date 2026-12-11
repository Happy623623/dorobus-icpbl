import { launch } from '/Users/dasuks/dev/projects/dorobus-icpbl/프로토타입/tests/e2e/cdp.mjs';
import { writeFileSync, readFileSync } from 'node:fs';
const P = process.argv[2]; const order = JSON.parse(readFileSync(P + '/order.json'));
const b = await launch({ width: 1920, height: 1080 });
await b.goto('file://' + P + '/preview.html');
await b.waitFor('document.fonts.status === "loaded"', 20000, 200); await b.sleep(1500);
const over = await b.eval(`JSON.stringify([...document.querySelectorAll('body > section')].map(s => { const r = s.getBoundingClientRect(); const bad = [...s.querySelectorAll('p,li,h1,h2,h3,img,.node,.col,.card,.paper')].filter(e => { const q = e.getBoundingClientRect(); return q.bottom > r.bottom + 1 || q.right > r.right + 1; }).map(e => (e.className || e.tagName) + ':' + (e.textContent || '').slice(0, 20)); return s.id + ' ' + bad.length + ' ' + bad.slice(0, 3).join(' | '); }))`);
console.log(JSON.parse(over).join('\n'));
for (let i = 0; i < order.length; i++) {
  const y = await b.eval(`document.getElementById(${JSON.stringify(order[i])}).getBoundingClientRect().top + window.scrollY`);
  const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality: 70, clip: { x: 0, y, width: 1920, height: 1080, scale: 0.5 }, captureBeyondViewport: true });
  writeFileSync(P + '/out/' + String(i + 1).padStart(2, '0') + '-' + order[i] + '.jpg', Buffer.from(r.data, 'base64'));
}
await b.close();
