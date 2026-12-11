import { launch } from '/Users/dasuks/dev/projects/dorobus-icpbl/프로토타입/tests/e2e/cdp.mjs';
import { writeFileSync } from 'node:fs';
const D = process.argv[2]; // 이 html 이 있는 폴더. 결과 = logo-jua.png
const b = await launch({ width: 1400, height: 600 });
await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
await b.goto('file://' + D + '/jua.html');
await b.waitFor('document.fonts.status === "loaded" && document.fonts.check("100px Jua")', 20000, 200);
await b.sleep(800);
const r = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1400, height: 560, scale: 2 }, captureBeyondViewport: true });
writeFileSync(D + '/logo-jua.png', Buffer.from(r.data, 'base64'));
await b.close();
