// 检查页面按钮/分页/题目总数
import { connect, sleep } from '../cdp.mjs';

const url = process.argv[2];
const port = Number(process.argv[3] || 9223);
const c = await connect(port, null);
await c.goto(url, 6000);
await sleep(2000);

const info = await c.ev(`(() => {
  const btns = [...document.querySelectorAll('button,a,div[role=button]')]
    .filter((e) => e.offsetParent !== null)
    .map((e) => (e.innerText || '').replace(/\\s+/g,' ').trim())
    .filter((t) => t && t.length < 12);
  return JSON.stringify({
    questions: document.querySelectorAll('.question').length,
    buttons: [...new Set(btns)],
    hasNext: /下一页|下一步/.test(document.body.innerText),
    scrollH: document.body.scrollHeight,
    viewH: innerHeight,
  }, null, 1);
})()`);
console.log(info);
c.close();
