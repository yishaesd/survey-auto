// 多平台问卷自动填写 CLI
// 用法：
//   node run.mjs --url "https://www.wjx.cn/vm/xxxx.aspx" --count 20 --interval 30,90 --config config.json
//   node run.mjs --url "..." --dry-run              # 只解析题目、不提交（先确认选择器对得上）
//   node run.mjs --url "..." --port 9223 --personas --count 20 --interval 120,300
import fs from 'node:fs';
import { connect, sleep, rand } from './cdp.mjs';
import { pickAdapter } from './adapters.mjs';
import { makePolicy } from './policy.mjs';
import { personaFor, cfgFor } from './personas.mjs';

const argv = process.argv.slice(2);
const args = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith('--')) {
    const k = a.slice(2);
    const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    args[k] = v;
  }
}

const url = args.url;
if (!url) {
  console.log('缺少 --url。示例：node run.mjs --url "https://www.wjx.cn/vm/abc.aspx" --count 10 --dry-run');
  process.exit(1);
}

const port = Number(args.port || 9222);
const count = Number(args.count || 1);
const dry = !!args['dry-run'];
const [gapMin, gapMax] = String(args.interval || '30,90').split(',').map(Number);
const cfg = args.config && fs.existsSync(args.config) ? JSON.parse(fs.readFileSync(args.config, 'utf8')) : {};
const outCsv = args.out || 'results.csv';
const maxPages = Number(args.pages || 15);

const log = (...a) => console.log(new Date().toLocaleTimeString('zh-CN', { hour12: false }), ...a);

if (!fs.existsSync(outCsv)) fs.writeFileSync(outCsv, 'time,no,adapter,persona,questions,pages,submit,ok\n');

const ad = pickAdapter(url, args.adapter);
log(`平台适配器：${ad.name}`);
const c = await connect(port, args.match || null);
log(`新标签页：${(c.page.url || '').slice(0, 60)}`);

const NEXT_JS = `(() => {
  const b = [...document.querySelectorAll('button,a,div[role=button]')]
    .find((e) => e.offsetParent !== null && /^(下一页|下一步|继续|Next)$/.test((e.innerText || '').trim()));
  if (!b) return 0;
  b.click(); return 1;
})()`;

async function readQuestions() {
  const raw = await c.ev(ad.extractJS);
  try {
    const p = JSON.parse(raw || '[]');
    return Array.isArray(p) ? p : (p.questions || []);
  } catch { return []; }
}

let okCount = 0;
for (let n = 1; n <= count; n++) {
  // 每份换一个人设（--personas），并先清 cookie，装成"新设备"
  const cfgN = args.personas ? cfgFor(personaFor(n - 1)) : cfg;
  const pol = makePolicy(cfgN);
  const who = cfgN.persona || {};
  try { await c.clearState(new URL(url).origin); } catch {}

  await c.goto(url, 2500);
  await sleep(rand(800, 2000));

  if (await c.ev(ad.captchaJS)) {
    log('页面出现验证码/滑块，停止（先人工过掉再跑）');
    break;
  }

  let pageNo = 1, totalQ = 0, sub = 'none', ok = 0;

  while (pageNo <= maxPages) {
    const qs = await readQuestions();
    if (!qs.length) {
      log(pageNo === 1 ? '没解析到题目：选择器不对或页面没加载完，先跑 --dry-run' : `第 ${pageNo} 页没解析到题目，停止`);
      break;
    }
    totalQ += qs.length;

    const answers = {};
    for (const q of qs) {
      const a = pol(q);
      if (a !== '' && a !== null && a !== undefined && !(Array.isArray(a) && a.length === 0)) answers[q.idx] = a;
    }

    if (dry) {
      console.log(JSON.stringify({
        page: pageNo,
        persona: who,
        questions: qs.map((q) => ({ idx: q.idx, type: q.type, title: q.title.slice(0, 40), options: q.options.map((o) => o.text.slice(0, 16)), answer: answers[q.idx] })),
      }, null, 1));
      break;
    }

    await c.ev(ad.applyJS(answers));
    await sleep(rand(1200, 3000));

    const hasNext = await c.ev(NEXT_JS);
    if (hasNext) {
      log(`  第 ${pageNo} 页已填 ${qs.length} 题，下一页`);
      await sleep(rand(1500, 3000));
      pageNo++;
      continue;
    }

    sub = await c.ev(ad.submitJS);
    for (let k = 0; k < 12 && !ok; k++) { await sleep(1500); ok = await c.ev(ad.doneJS); }
    break;
  }

  if (dry) break;

  const tag = `${who.gender || '-'}/${who.consume || '-'}`;
  log(`#${n}/${count} 人设=${tag} 题数=${totalQ} 页数=${pageNo} submit=${sub} ${ok ? '✓ 成功' : '✗ 未确认'}`);
  if (ok) okCount++;
  fs.appendFileSync(outCsv, `${new Date().toISOString()},${n},${ad.name},${tag},${totalQ},${pageNo},${sub},${ok ? 1 : 0}\n`);

  if (n < count) {
    const gap = rand(gapMin, gapMax);
    log(`  等 ${gap}s 再交下一份`);
    await sleep(gap * 1000);
  }
}

log(`结束：成功 ${okCount}/${count}，明细见 ${outCsv}`);
c.close();
