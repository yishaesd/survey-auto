// 各平台适配器：抽取题目 / 作答 / 提交 / 判定结果
// 覆盖：问卷星、问卷网、腾讯问卷、金数据、麦客、见数、简道云、飞书问卷、超星/学习通、Google Forms、微软 Forms
// 其余站点走 auto（多套选择器池，自动挑最优的一套）

const J = (o) => JSON.stringify(o);

/* 通用：把"容器+标题+选项+输入框+提交"这套选择器打包成一个适配器 */
function mk(spec) {
  const Q = J(spec.q), T = J(spec.title), O = J(spec.opt), L = J(spec.olabel || null);
  const I = J(spec.input), S = J(spec.submitText);
  return {
    name: spec.name,
    match: spec.match || (() => false),
    extractJS: `(() => {
      const Q = ${Q}, T = ${T}, O = ${O}, L = ${L}, I = ${I};
      const out = [];
      const nodes = [...document.querySelectorAll(Q)];
      nodes.forEach((f, i) => {
        let title = '';
        for (const s of T) { const e = f.querySelector(s); if (e && e.innerText.trim()) { title = e.innerText; break; } }
        title = (title || '').replace(/\\s+/g, ' ').trim();
        if (!title) return;
        let opts = [];
        for (const s of O) {
          const list = [...f.querySelectorAll(s)];
          if (list.length >= 2) {
            opts = list.map((o) => {
              let lab = null;
              if (L) for (const ls of L) { lab = o.querySelector(ls); if (lab) break; }
              return { value: o.getAttribute('data-value') || '', text: ((lab || o).innerText || '').replace(/\\s+/g, ' ').trim() };
            });
            break;
          }
        }
        const inp = f.querySelector(I);
        const nInp = f.querySelectorAll(I).length;
        if (opts.length) out.push({ idx: i, type: new RegExp('多选|checkbox', 'i').test(title + ' ' + f.className) ? 'multi' : 'single', title, options: opts });
        else if (nInp > 1) out.push({ idx: i, type: 'textlist', title, options: [], n: nInp });
        else if (inp) out.push({ idx: i, type: 'text', title, options: [] });
      });
      return JSON.stringify(out);
    })()`,
    applyJS: (answers) => `(() => {
      const A = ${J(answers)};
      const Q = ${Q}, O = ${O}, L = ${L}, I = ${I};
      const nodes = [...document.querySelectorAll(Q)];
      for (const k of Object.keys(A)) {
        const f = nodes[Number(k)]; if (!f) continue;
        const picks = A[k];
        let opts = [];
        for (const s of O) { const list = [...f.querySelectorAll(s)]; if (list.length >= 2) { opts = list; break; } }
        if (opts.length) {
          for (const p of picks) {
            const o = opts[p]; if (!o) continue;
            let target = o;
            if (L) for (const ls of L) { const l = o.querySelector(ls); if (l) { target = l; break; } }
            (o.querySelector('label') || target).click();
          }
        } else {
          const ins = [...f.querySelectorAll(I)];
          if (ins.length > 1 && Array.isArray(picks)) {
            ins.forEach((inp, j) => {
              const v = picks[j];
              if (v === undefined || v === null || v === '') return;
              inp.focus(); inp.value = String(v);
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              inp.dispatchEvent(new Event('change', { bubbles: true }));
              inp.dispatchEvent(new Event('blur', { bubbles: true }));
            });
          } else {
            const inp = ins[0];
            if (inp && picks && picks.length) {
              inp.focus(); inp.value = String(picks);
              inp.dispatchEvent(new Event('input', { bubbles: true }));
              inp.dispatchEvent(new Event('change', { bubbles: true }));
            }
          }
        }
      }
      return 'ok';
    })()`,
    submitJS: `(() => {
      const texts = ${S};
      const b = [...document.querySelectorAll('button,a,input[type=button],div[role=button]')]
        .find((e) => e.offsetParent !== null && texts.some((t) => (e.innerText || e.value || '').trim() === t));
      if (!b) return 'noSubmit';
      b.click(); return 'clicked';
    })()`,
    doneJS: `(() => { const t = document.body.innerText || ''; return /提交成功|提交完成|感谢(您|你)|谢谢(参与|填写)|已完成|答卷已提交|Response submitted|Your response has been recorded/i.test(t) ? 1 : 0; })()`,
    captchaJS: `(() => { const t = document.body.innerText || ''; return /验证码|拖动|滑块|请完成下方验证|captcha|are you human/i.test(t) ? 1 : 0; })()`,
  };
}

/* ---------------- 问卷星 wjx.cn ---------------- */
export const wjx = mk({
  name: '问卷星',
  match: (u) => /wjx\.cn|sojump\.com/.test(u),
  q: '.field',
  title: ['.topichtitle', '.field-label'],
  opt: ['.ui-radio', '.ui-checkbox'],
  olabel: ['.label'],
  input: 'input.inputtext, textarea.inputtextarea, input[type=text], textarea',
  submitText: ['提交', '提 交', '提交问卷'],
});
wjx.submitJS = `(() => {
  const b = document.querySelector('#ctlNext, #SubmitBtn, .submitbtn')
    || [...document.querySelectorAll('a,button,input[type=button]')].find((e) => /^提交/.test((e.innerText || e.value || '').trim()));
  if (!b) return 'noSubmit'; b.click(); return 'clicked';
})()`;

/* ---------------- 问卷网 wenjuan.com ---------------- */
export const wenjuan = mk({
  name: '问卷网',
  match: (u) => /wenjuan\.com|wenjuan\.cn/.test(u),
  q: '.question, .field, .subject',
  title: ['.title', '.subject-title', '.qtitle', 'h3'],
  opt: ['.option', '.ui-radio', '.ui-checkbox', '.choice'],
  olabel: ['.label', 'label', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', '提交问卷', '完成'],
});

/* ---------------- 腾讯问卷 wj.qq.com ---------------- */
export const tencent = mk({
  name: '腾讯问卷',
  match: (u) => /wj\.qq\.com|qq\.com\/s\//.test(u),
  q: '.question, .question-item, .mod-question',
  title: ['.question-head', '.question-title', '.mod-question-title'],
  opt: ['.checkbox-cell', '.option-item', '.mod-option'],
  olabel: null,
  input: 'input[type=text], input[type=number], textarea',
  submitText: ['提交', '提交问卷', '提交答卷'],
});

/* ---------------- 金数据 jinshuju.net ---------------- */
export const jinshuju = mk({
  name: '金数据',
  match: (u) => /jinshuju\.net/.test(u),
  q: '.form-item, .field-group, .jx-form-item',
  title: ['.form-label', '.label', 'label'],
  opt: ['.option', '.radio-item', '.checkbox-item'],
  olabel: ['.option-label', 'label', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', '提交表单'],
});

/* ---------------- 麦客 mikecrm.com ---------------- */
export const mikecrm = mk({
  name: '麦客表单',
  match: (u) => /mikecrm\.com/.test(u),
  q: '.question-item, .field, .form-group',
  title: ['.question-title', '.field-title', 'label'],
  opt: ['.option-item', '.option'],
  olabel: ['label', '.label', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', '提交表单'],
});

/* ---------------- 见数 credamo ---------------- */
export const credamo = mk({
  name: '见数 Credamo',
  match: (u) => /credamo\.com|jianshu\.com\/s/.test(u),
  q: '.question-box, .question, .q-item',
  title: ['.q-title', '.question-title', '.title'],
  opt: ['.option', '.option-item'],
  olabel: ['.label', 'label', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', '下一页', '完成'],
});

/* ---------------- 简道云 ---------------- */
export const jiandaoyun = mk({
  name: '简道云',
  match: (u) => /jiandaoyun\.com/.test(u),
  q: '.form-question, .question-item',
  title: ['.question-title', '.title'],
  opt: ['.option-wrapper', '.option-item'],
  olabel: ['.option-text', 'label', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', '提交表单'],
});

/* ---------------- 飞书问卷 ---------------- */
export const feishu = mk({
  name: '飞书问卷',
  match: (u) => /feishu\.cn|forms\.feishu/.test(u),
  q: '.form-item, .question-block, [class*=question]',
  title: ['.question-title', '.title', '[class*=title]'],
  opt: ['.option-item', '.option', '[class*=option]'],
  olabel: ['label', '.label', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', '提交表单'],
});

/* ---------------- 超星 / 学习通（.TiMu 结构） ---------------- */
export const chaoxing = mk({
  name: '超星/学习通',
  match: (u) => /chaoxing\.com|xuexitong|mooc1/.test(u),
  q: '.TiMu',
  title: ['.Zy_TItle'],
  opt: ['ul.Zy_ulTop li', 'ul.Zy_ulBottom li'],
  olabel: null,
  input: 'textarea, input[type=text]',
  submitText: ['提交', '交卷'],
});
chaoxing.submitJS = `(() => {
  const b = document.querySelector('a.Btn_blue_1, .completeBtn, a.jb_btn')
    || [...document.querySelectorAll('a,button')].find((e) => /^(提交|交卷)$/.test((e.innerText || '').trim()) && e.offsetParent !== null);
  if (!b) return 'noSubmit';
  b.click();
  setTimeout(() => {
    const ok = [...document.querySelectorAll('a,button,span,div')].find((e) => e.offsetParent !== null && /^(确定|确认)$/.test((e.innerText || '').trim()));
    if (ok) ok.click();
  }, 1200);
  return 'clicked';
})()`;

/* ---------------- Google Forms ---------------- */
export const google = mk({
  name: 'Google Forms',
  match: (u) => /docs\.google\.com\/forms|forms\.gle/.test(u),
  q: 'div[role=listitem]',
  title: ['div[role=heading]'],
  opt: ['div[role=radio]', 'div[role=checkbox]'],
  olabel: ['span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', 'Submit', 'Send'],
});

/* ---------------- 微软 Forms ---------------- */
export const msforms = mk({
  name: '微软 Forms',
  match: (u) => /forms\.office\.com|forms\.microsoft/.test(u),
  q: '.question-container, [data-automation-id=questionItem]',
  title: ['.question-title-box', '[data-automation-id=questionTitle]'],
  opt: ['.choice-item', '[data-automation-id=choiceItem]'],
  olabel: ['.choice-label', '.text-content', 'span'],
  input: 'input[type=text], textarea',
  submitText: ['提交', 'Submit'],
});

/* ---------------- 兜底：多套选择器池，自动选命中最多的 ---------------- */
const POOL_TRIGGERS = ['提交', '提 交', 'Submit', '提交问卷', '提交表单', '完成'];
export const auto = {
  name: '通用（自动识别）',
  match: () => true,
  extractJS: `(() => {
    const POOLS = [
      { q: '.field',            title: ['.topichtitle', '.field-label', 'label'] },
      { q: '.question-item',    title: ['.question-title', '.title', 'label'] },
      { q: '.question',         title: ['.title', '.question-title', 'h3', 'label'] },
      { q: '.form-item',        title: ['.form-label', '.label', 'label'] },
      { q: '[class*=question]', title: ['.title', '[class*=title]', 'label'] },
      { q: 'div[role=listitem]', title: ['div[role=heading]', 'span'] },
    ];
    const OPT_SEL = ['.ui-radio', '.ui-checkbox', '.option-item', '.option', '.choice-item', 'div[role=radio]', 'div[role=checkbox]', 'li'];
    const LAB_SEL = ['.label', 'label', '.option-text', '.choice-label', 'span'];
    function scan(pool) {
      const out = [];
      [...document.querySelectorAll(pool.q)].forEach((f, i) => {
        let title = '';
        for (const s of pool.title) { const e = f.querySelector(s); if (e && e.innerText && e.innerText.trim()) { title = e.innerText; break; } }
        title = (title || '').replace(/\\s+/g, ' ').trim();
        if (!title || title.length > 300) return;
        let opts = [];
        for (const s of OPT_SEL) {
          const list = [...f.querySelectorAll(s)];
          if (list.length >= 2 && list.length <= 12) {
            opts = list.map((o) => {
              let lab = null;
              for (const ls of LAB_SEL) { lab = o.querySelector(ls); if (lab && lab.innerText.trim()) break; }
              return { value: '', text: ((lab || o).innerText || '').replace(/\\s+/g, ' ').trim() };
            });
            break;
          }
        }
        const inp = f.querySelector('input[type=text], textarea');
        if (opts.length) out.push({ idx: i, type: /多选|checkbox/i.test(title) ? 'multi' : 'single', title, options: opts });
        else if (inp) out.push({ idx: i, type: 'text', title, options: [] });
      });
      return out;
    }
    let best = null, bestPool = null;
    for (const pool of POOLS) { const r = scan(pool); if (!best || r.length > best.length) { best = r; bestPool = pool; } }
    return JSON.stringify({ pool: bestPool ? bestPool.q : null, questions: best || [] });
  })()`,
  applyJS: (answers) => `(() => {
    const A = ${J(answers)};
    const SEL = ${J(['.ui-radio', '.ui-checkbox', '.option-item', '.option', '.choice-item', 'div[role=radio]', 'div[role=checkbox]', 'li'])};
    const POOLS = ${J(['.field', '.question-item', '.question', '.form-item', '[class*=question]', 'div[role=listitem]'])};
    let nodes = [], optsOf = null;
    for (const q of POOLS) {
      const list = [...document.querySelectorAll(q)];
      if (list.length > nodes.length) { nodes = list; }
    }
    for (const k of Object.keys(A)) {
      const f = nodes[Number(k)]; if (!f) continue;
      let opts = [];
      for (const s of SEL) { const l = [...f.querySelectorAll(s)]; if (l.length >= 2 && l.length <= 12) { opts = l; break; } }
      const picks = A[k];
      if (opts.length) {
        for (const p of picks) { const o = opts[p]; if (!o) continue; (o.querySelector('label') || o).click(); }
      } else {
        const inp = f.querySelector('input[type=text], textarea');
        if (inp && picks && picks.length) {
          inp.focus(); inp.value = String(picks);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
    return 'ok';
  })()`,
  submitJS: `(() => {
    const texts = ${J(POOL_TRIGGERS)};
    const b = [...document.querySelectorAll('button,a,input[type=button],div[role=button]')]
      .find((e) => e.offsetParent !== null && texts.some((t) => (e.innerText || e.value || '').trim() === t));
    if (!b) return 'noSubmit'; b.click(); return 'clicked';
  })()`,
  doneJS: `(() => { const t = document.body.innerText || ''; return /提交成功|提交完成|感谢(您|你)|谢谢(参与|填写)|已完成|答卷已提交|your response has been recorded/i.test(t) ? 1 : 0; })()`,
  captchaJS: `(() => { const t = document.body.innerText || ''; return /验证码|拖动|滑块|请完成下方验证|captcha|are you human/i.test(t) ? 1 : 0; })()`,
};

export const ALL = [wjx, wenjuan, tencent, jinshuju, mikecrm, credamo, jiandaoyun, feishu, chaoxing, google, msforms, auto];
export const BY_NAME = Object.fromEntries(ALL.map((a) => [a.name, a]).concat([['wjx', wjx], ['wenjuan', wenjuan], ['tencent', tencent], ['jinshuju', jinshuju], ['mikecrm', mikecrm], ['credamo', credamo], ['jiandaoyun', jiandaoyun], ['feishu', feishu], ['chaoxing', chaoxing], ['google', google], ['msforms', msforms], ['auto', auto]]));
export function pickAdapter(url, force) {
  if (force && BY_NAME[force]) return BY_NAME[force];
  return ALL.find((a) => a !== auto && a.match(url)) || auto;
}
