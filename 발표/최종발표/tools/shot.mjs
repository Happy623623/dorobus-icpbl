import { launch } from '/Users/dasuks/dev/projects/dorobus-icpbl/프로토타입/tests/e2e/cdp.mjs';
import { writeFileSync } from 'node:fs';
const D = process.argv[2];
const b = await launch({ width: 1400, height: 1120 });
await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
await b.goto('file://' + D + '/logo.html');
await b.waitFor('document.fonts.status === "loaded" && document.fonts.check("100px \\"East Sea Dokdo\\"")', 20000, 200);
await b.sleep(800);
for (const [id, y] of [['a', 0], ['b', 560]]) {
  const r = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y, width: 1400, height: 560, scale: 1 }, captureBeyondViewport: true });
  writeFileSync(D + '/logo-' + id + '.png', Buffer.from(r.data, 'base64'));
}
await b.close();
