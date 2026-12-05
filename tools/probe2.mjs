// 探查腾讯问卷的具体 DOM 结构
import { connect, sleep } from '../cdp.mjs';

const url = process.argv[2];
const port = Number(process.argv[3] || 9223);
const c = await connect(port, null);
await c.goto(url, 6000);
await sleep(1500);

const info = await c.ev(`(() => {
  const qs = [...document.querySelectorAll('.question')];
  const out = qs.map((f, i) => {
    const t = f.querySelector('.question-head, .question-cont, [class*=title]');
    const title = ((t && t.innerText) || '').replace(/\\s+/g, ' ').trim().slice(0, 60);
    // 选项节点：找有 input 的最近容器，或者 option 类
    const inputs = [...f.querySelectorAll('input[type=radio], input[type=checkbox]')];
    const optHost = inputs.length
      ? inputs.map((inp) => {
          let p = inp; for (let k = 0; k < 4 && p; k++) p = p.parentElement;
          return { cls: (p && p.className) || '', text: ((p && p.innerText) || '').replace(/\\s+/g, ' ').trim().slice(0, 40) };
        })
      : [];
    // 直接看 label / li 结构
    const labels = [...f.querySelectorAll('label, li')].slice(0, 8).map((e) => ({ cls: e.className, text: (e.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 30) }));
    return { i, cls: f.className, title, nRadio: f.querySelectorAll('input[type=radio]').length, nCheck: f.querySelectorAll('input[type=checkbox]').length, nText: f.querySelectorAll('input[type=text], textarea').length, optHost: optHost.slice(0, 6), labels };
  });
  return JSON.stringify({ count: qs.length, items: out }, null, 1);
})()`);
console.log(info);
c.close();
