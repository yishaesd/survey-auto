// 人设轮换：每份问卷换一个"人"，并且内部自洽（学生配低收入、职场配中高收入）
// 用法：import { personaFor, clearStateJS } from './personas.mjs'

const TIERS = ['一线', '新一线', '二线', '三线及以下'];
const BUY = ['买过，且较常购买', '买过，偶尔一两次', '从未购买过'];
const DAY = 86400000;

// i 从 0 开始，按位错开，保证 30 份里画像尽量分散
export function personaFor(i = 0, seed = Date.now()) {
  const r = (n) => Math.abs((i * 2654435761 + seed) % 1000) / 1000 * n; // 稳定伪随机
  const female = i % 2 === 0;
  const student = i % 3 !== 2;              // 2/3 是在校学生
  const ageIdx = student ? (i % 4 === 3 ? 2 : 1) : (2 + (i % 2)); // 18–22 / 23–28 / 29–35
  const income = student ? (i % 2 === 0 ? 1 : 0) : (2 + (i % 2));  // 1010-2000 / ≤1000 / 2001-4000 / 4001-8000
  const tier = TIERS[i % 4];
  const buy = BUY[(i + Math.floor(r(3))) % 3];
  return {
    gender: female ? '女' : '男',
    isStudent: student,
    ageIdx,
    income,
    tier,
    buy,
  };
}

// 把画像翻译成这个腾讯问卷站点的答案映射
export function cfgFor(p) {
  return {
    mode: 'persona',
    persona: {
      gender: p.gender,
      consume: p.income === 0 ? '≤1000' : p.income === 1 ? '1001' : p.income === 2 ? '2001' : '4001',
      city: '',
    },
    multiMax: 2,
    fillRate: 0.9,
    answerMap: {
      '性别': p.gender,
      '年龄': p.ageIdx === 1 ? '18' : p.ageIdx === 2 ? '23' : '29',
      '身份': p.isStudent ? '在校学生' : '职场人士',
      '月可支配收入': p.income === 0 ? '≤1000' : p.income === 1 ? '1001' : p.income === 2 ? '2001' : '4001',
      '所在城市线级': p.tier,
      '过去 12 个月': p.buy,
      '是否购买过 IP': p.buy,
    },
  };
}

export { TIERS, BUY };
