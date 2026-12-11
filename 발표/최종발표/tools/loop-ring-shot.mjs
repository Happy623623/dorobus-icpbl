import { launch } from '/Users/dasuks/dev/projects/dorobus-icpbl/프로토타입/tests/e2e/cdp.mjs';
import { writeFileSync } from 'node:fs';
const D = process.argv[2]; const b = await launch({ width: 1390, height: 740 });
await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
await b.goto('file://' + D + '/ring.html'); await b.sleep(500);
const r = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1390, height: 740, scale: 2 } });
writeFileSync(D + '/loop-ring.png', Buffer.from(r.data, 'base64')); await b.close();
