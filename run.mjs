// 多平台问卷自动填写 CLI（支持多浏览器实例 / 多出口 IP 自动切换）
// 用法：
//   node run.mjs --url "https://www.wjx.cn/vm/xxxx.aspx" --count 20 --interval 30,90 --config config.json
//   node run.mjs --url "..." --dry-run                      # 只解析题目、不提交（先确认选择器对得上）
//   node run.mjs --url "..." --ports 9223,9224 --ip-limit 5 --stop-after-fail 2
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

const count = Number(args.count || 1);
const dry = !!args['dry-run'];
const [gapMin, gapMax] = String(args.interval || '30,90').split(',').map(Number);
const cfg = args.config && fs.existsSync(args.config) ? JSON.parse(fs.readFileSync(args.config, 'utf8')) : {};
const outCsv = args.out || 'results.csv';
const maxPages = Number(args.pages || 15);
const noIp = !!args['no-ip'];

// 出口池：--ports 9223,9224 每个端口一个浏览器实例（可各自绑不同代理 → 不同出口 IP）
const ports = String(args.ports || args.port || '9222')
  .split(',')
  .map((s) => Number(String(s).trim()))
  .filter((n) => n > 0);
const ipLimit = Number(args['ip-limit'] || 5);          // 同一个出口交满多少份就换
const stopAfterFail = Number(args['stop-after-fail'] || 2); // 连续几份失败就停

const pool = ports.map((p) => ({ port: p, conn: null, ip: '', loc: '', sent: 0, ok: 0, fail: 0 }));
let cur = 0;
let failStreak = 0;

const log = (...a) => console.log(new Date().toLocaleTimeString('zh-CN', { hour12: false }), ...a);

// 页面里查一次出口 IP：按国内可达性排序，逐个试，每个 5 秒超时
const IP_JS = `(async () => {
  const guard = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  try {
    const r = await guard(fetch('https://myip.ipip.net/json').then((x) => x.json()), 5000);
    if (r && r.data && r.data.ip) return { ip: r.data.ip, loc: (r.data.location || []).filter(Boolean).join('') };
  } catch {}
  try {
    const r = await guard(fetch('https://ipinfo.io/json').then((x) => x.json()), 5000);
    if (r && r.ip) return { ip: r.ip, loc: [r.country, r.region, r.city].filter(Boolean).join(' ') };
  } catch {}
  try {
    const r = await guard(fetch('https://api.ipify.org?format=json').then((x) => x.json()), 5000);
    if (r && r.ip) return { ip: r.ip, loc: '' };
  } catch {}
  return { ip: '', loc: '' };
})()`;

async function readIp(c) {
  try {
    const r = await c.ev(IP_JS);
    return r && typeof r === 'object' ? { ip: r.ip || '', loc: r.loc || '' } : { ip: '', loc: '' };
  } catch { return { ip: '', loc: '' }; }
}

async function slotAt(i) {
  const s = pool[i];
  if (!s.conn) {
    s.conn = await connect(s.port, args.match || null);
    const info = noIp ? { ip: '', loc: '' } : await readIp(s.conn);
    s.ip = info.ip;
    s.loc = info.loc;
    log(`出口 ${i + 1}/${pool.length}：端口 ${s.port}${s.ip ? `，出口 IP ${s.ip}${s.loc ? '（' + s.loc + '）' : ''}` : '，出口 IP 未取到'}`);
  }
  return s;
}

async function switchSlot(reason) {
  if (pool.length < 2) return false;
  const from = pool[cur];
  cur = (cur + 1) % pool.length;
  const to = pool[cur];
  log(`↻ 切换出口：${from.port} → ${to.port}（${reason}）`);
  c = await slotAt(cur);
  return true;
}

if (!fs.existsSync(outCsv)) {
  fs.writeFileSync(outCsv, 'time,no,adapter,persona,ip,port,questions,pages,submit,ok\n');
}

const ad = pickAdapter(url, args.adapter);
log(`平台适配器：${ad.name}`);
log(`出口池：${pool.map((p) => p.port).join(', ')}｜单 IP 上限 ${ipLimit} 份｜连续失败 ${stopAfterFail} 份即停`);

let c = await slotAt(cur);
log(`新标签页：${(c.conn.page.url || '').slice(0, 60)}`);

const NEXT_JS = `(() => {
  const b = [...document.querySelectorAll('button,a,div[role=button]')]
    .find((e) => e.offsetParent !== null && /^(下一页|下一步|继续|Next)$/.test((e.innerText || '').trim()));
  if (!b) return 0;
  b.click(); return 1;
})()`;

async function readQuestions() {
  const raw = await c.conn.ev(ad.extractJS);
  try {
    const p = JSON.parse(raw || '[]');
    return Array.isArray(p) ? p : (p.questions || []);
  } catch { return []; }
}

let okCount = 0;
let stopped = '';

for (let n = 1; n <= count; n++) {
  // 每份换一个人设（--personas），并先清 cookie，装成"新设备"
  const cfgN = args.personas ? cfgFor(personaFor(n - 1)) : cfg;
  const pol = makePolicy(cfgN);
  const who = cfgN.persona || {};
  try { await c.conn.clearState(new URL(url).origin); } catch {}

  await c.conn.goto(url, 2500);
  await sleep(rand(800, 2000));

  if (await c.conn.ev(ad.captchaJS)) {
    log('页面出现验证码/滑块，停止（先人工过掉、或者换个出口 IP 再跑）');
    stopped = '验证码';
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
        port: c.port,
        ip: c.ip,
        persona: who,
        questions: qs.map((q) => ({ idx: q.idx, type: q.type, title: q.title.slice(0, 40), options: q.options.map((o) => o.text.slice(0, 16)), answer: answers[q.idx] })),
      }, null, 1));
      break;
    }

    await c.conn.ev(ad.applyJS(answers));
    await sleep(rand(1200, 3000));

    const hasNext = await c.conn.ev(NEXT_JS);
    if (hasNext) {
      log(`  第 ${pageNo} 页已填 ${qs.length} 题，下一页`);
      await sleep(rand(1500, 3000));
      pageNo++;
      continue;
    }

    sub = await c.conn.ev(ad.submitJS);
    for (let k = 0; k < 12 && !ok; k++) { await sleep(1500); ok = await c.conn.ev(ad.doneJS); }
    break;
  }

  if (dry) break;

  c.sent++;
  if (ok) { c.ok++; failStreak = 0; } else { c.fail++; failStreak++; }

  const tag = `${who.gender || '-'}/${who.consume || '-'}`;
  log(`#${n}/${count} 端口=${c.port} IP=${c.ip || '-'} 人设=${tag} 题数=${totalQ} 页数=${pageNo} submit=${sub} ${ok ? '✓ 成功' : '✗ 未确认'}`);
  fs.appendFileSync(outCsv, `${new Date().toISOString()},${n},${ad.name},${tag},${c.ip || ''},${c.port},${totalQ},${pageNo},${sub},${ok ? 1 : 0}\n`);
  if (ok) okCount++;

  // 1) 这一份失败 → 换个出口再试；连错到上限就停
  if (!ok) {
    if (failStreak >= stopAfterFail) {
      const canSwitch = await switchSlot(`连续 ${failStreak} 份没拿到成功页`);
      if (!canSwitch) {
        log(`连续 ${stopAfterFail} 份失败：多半是 IP 被限或问卷已停收，先换 IP / 人工看一页再跑`);
        stopped = '连续失败';
        break;
      }
      continue;
    }
    if (await switchSlot('提交没确认，换出口重试')) continue;
  }

  // 2) 这个出口用够了 → 换下一个
  if (c.sent >= ipLimit && pool.length > 1) {
    if (await switchSlot(`该出口已交 ${c.sent} 份`)) continue;
  }

  if (n < count) {
    const gap = rand(gapMin, gapMax);
    log(`  等 ${gap}s 再交下一份`);
    await sleep(gap * 1000);
  }
}

log(`结束：成功 ${okCount}/${count}${stopped ? `（${stopped} 提前停止）` : ''}，明细见 ${outCsv}`);
if (pool.some((s) => s.sent)) {
  log('出口使用情况：');
  for (const s of pool) {
    if (!s.sent) continue;
    log(`  端口 ${s.port}｜IP ${s.ip || '-'}${s.loc ? '（' + s.loc + '）' : ''}｜交 ${s.sent} 份｜成功 ${s.ok}｜失败 ${s.fail}`);
  }
}
for (const s of pool) { try { s.conn && s.conn.close(); } catch {} }
