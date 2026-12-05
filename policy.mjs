// 答题策略：随机 / 人设（persona）/ 固定映射
// 题型：single(单选) multi(多选) text(填空) matrix(矩阵/量表)

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// persona 形如：{ gender:'女', age:'18-22', city:'长沙', consume:'2000-3000', hobbies:['短视频','运动'] }
export function makePolicy(cfg = {}) {
  const mode = cfg.mode || 'random';          // random | persona
  const persona = cfg.persona || {};
  const answerMap = cfg.answerMap || {};      // { "题目关键词": 选项关键词 } 或 { "1": 2 }
  const multiMax = cfg.multiMax || 2;
  const fillRate = cfg.fillRate ?? 0.9;       // 填空题作答概率

  function byKeyword(title) {
    for (const [k, v] of Object.entries(answerMap)) {
      if (title.includes(k)) return v;
    }
    return null;
  }

  return function answer(q) {
    // 1) 显式映射优先
    const mapped = byKeyword(q.title);
    if (mapped !== null && mapped !== undefined) {
      if (q.type === 'single' || q.type === 'matrix') {
        if (typeof mapped === 'number') return [mapped];
        const i = q.options.findIndex((o) => o.text.includes(String(mapped)));
        return [i >= 0 ? i : 0];
      }
      if (q.type === 'multi') {
        const list = Array.isArray(mapped) ? mapped : [mapped];
        const idx = list.map((m) => (typeof m === 'number' ? m : q.options.findIndex((o) => o.text.includes(String(m))))).filter((i) => i >= 0);
        return idx.length ? idx : [0];
      }
      if (q.type === 'text') return String(mapped);
      if (q.type === 'textlist') return splitHundred(q.n || 3);
    }

    // 矩阵填空：把 100 拆到几行
    if (q.type === 'textlist') {
      const mapped = byKeyword(q.title);
      if (Array.isArray(mapped)) return mapped;
      return splitHundred(q.n || 3);
    }

    // 2) 人设匹配（按题目里的关键词给"合理解"）
    if (mode === 'persona') {
      const t = q.title;
      const opts = q.options.map((o) => o.text);
      const find = (...keys) => opts.findIndex((o) => keys.some((k) => o.includes(k)));
      if (/性别/.test(t)) { const i = find(persona.gender || '女'); if (i >= 0) return [i]; }
      if (/年级/.test(t) && persona.grade) { const i = find(persona.grade); if (i >= 0) return [i]; }
      if (/(城市|地区|所在地)/.test(t) && persona.city) { const i = find(persona.city); if (i >= 0) return [i]; }
      if (/(月|生活)费|消费|收入/.test(t) && persona.consume) { const i = find(persona.consume); if (i >= 0) return [i]; }
      if (/频率|多久|经常/.test(t)) {
        const prefs = persona.freq || ['偶尔', '每周 1-2 次'];
        const i = opts.findIndex((o) => prefs.some((p) => o.includes(p)));
        if (i >= 0) return [i];
      }
      if (q.type === 'text') {
        if (/建议|意见|想法/.test(t)) return pick(['希望越办越好，多听听学生的意见', '挺好的，没什么特别的', '能再加点实际案例就更好了']);
        if (Math.random() > fillRate) return '';
        return pick(['平时会关注', '看情况', '还好', '比较感兴趣']);
      }
    }

    // 3) 兜底随机
    if (q.type === 'single' || q.type === 'matrix') return [Math.floor(Math.random() * Math.max(1, q.options.length))];
    if (q.type === 'multi') {
      const n = Math.min(multiMax, Math.max(1, q.options.length));
      const all = [...Array(q.options.length).keys()].sort(() => Math.random() - 0.5).slice(0, randInt(1, n));
      return all.sort((a, b) => a - b);
    }
    if (q.type === 'text') return Math.random() > fillRate ? '' : pick(['无', '没有', '还可以', '支持']);
    return [];
  };
}

function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }

// 把 100 拆到 n 份（3–4 份非零，其余 0），用于"100 元怎么分配"这类矩阵题
function splitHundred(n) {
  const k = Math.min(n, randInt(2, 4));
  const base = Math.floor(100 / k);
  const vals = [];
  let left = 100;
  for (let i = 0; i < k - 1; i++) { const jitter = randInt(-Math.max(1, Math.floor(base / 3)), Math.max(1, Math.floor(base / 3))); const v = Math.max(5, Math.min(60, base + jitter)); vals.push(v); left -= v; }
  vals.push(left);
  const out = new Array(n).fill(0);
  const slots = [...Array(n).keys()].sort(() => Math.random() - 0.5).slice(0, k);
  slots.forEach((s, i) => { out[s] = Math.max(0, vals[i]); });
  const sum = out.reduce((a, b) => a + b, 0);
  out[out.indexOf(Math.max(...out))] += 100 - sum;
  return out;
}
