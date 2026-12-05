// 抓当前页面的文字与截图（用于确认提交结果）
import { connect } from '../cdp.mjs';
import fs from 'node:fs';

const port = Number(process.argv[2] || 9223);
const match = process.argv[3] || 'wj.qq.com';
const c = await connect(port, match);
const r = await c.ev(`(() => JSON.stringify({ url: location.href, text: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 300) }))()`);
console.log(r);
const shot = await c.send('Page.captureScreenshot', { format: 'png' });
if (shot && shot.result && shot.result.data) {
  fs.writeFileSync('capture.png', Buffer.from(shot.result.data, 'base64'));
  console.log('-> capture.png');
}
c.close();
