// 探查页面结构：标题、正文、可疑选择器命中数
import { connect, sleep } from '../cdp.mjs';

const url = process.argv[2];
const port = Number(process.argv[3] || 9223);
const c = await connect(port, null);
await c.goto(url, 6000);
await sleep(1500);

const info = await c.ev(`(() => {
  const sels = ['.question-item', '.mod-question', '[class*=question]', '.field', '.form-item',
                '.option-item', '.mod-option', '[class*=option]', 'div[role=listitem]',
                'input[type=radio]', 'input[type=checkbox]', 'button'];
  const hits = {};
  for (const s of sels) hits[s] = document.querySelectorAll(s).length;
  return JSON.stringify({
    url: location.href,
    title: document.title,
    textLen: (document.body.innerText || '').length,
    htmlLen: document.body.innerHTML.length,
    hits,
    text: (document.body.innerText || '').replace(/\\s+/g, ' ').slice(0, 600),
    classes: [...new Set([...document.querySelectorAll('div,section,li')].flatMap((e) => [...e.classList]))].slice(0, 60),
  }, null, 1);
})()`);

console.log(info);
const shot = await c.send('Page.captureScreenshot', { format: 'png' });
if (shot && shot.result && shot.result.data) {
  const fs = await import('node:fs');
  fs.writeFileSync('probe.png', Buffer.from(shot.result.data, 'base64'));
  console.log('screenshot -> probe.png');
}
c.close();
