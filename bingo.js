const BINGO = {
  maxNum: 25, idleSec: 20, maxPlayers: 30, fillSec: 30, drawMs: 2000, default: "normal",
  levels: { easy: { name: "簡單", lines: 1, smart: 0 }, normal: { name: "普通", lines: 2, smart: 0.4 }, hard: { name: "困難", lines: 3, smart: 0.75 }, hell: { name: "地獄", lines: 5, smart: 1 } },
  // 單人＝和電腦輪流喊號；smart：電腦挑好號的機率
  // coins/exp：[過關或第1名, 其他]
  solo: { easy: { coins: [10, 3], exp: [12, 4] }, normal: { coins: [16, 4], exp: [18, 5] }, hard: { coins: [24, 4], exp: [26, 6] }, hell: { coins: [40, 5], exp: [40, 8] } },
  multi: { easy: { coins: [20, 8], exp: [20, 8] }, normal: { coins: [28, 9], exp: [28, 10] }, hard: { coins: [36, 10], exp: [36, 12] }, hell: { coins: [48, 12], exp: [48, 14] } },
};
const BingoRules = {
  abc: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  lines: (() => { const a = []; for (let i = 0; i < 5; i++) a.push([0,1,2,3,4].map((j) => i * 5 + j), [0,1,2,3,4].map((j) => j * 5 + i)); a.push([0,6,12,18,24], [4,8,12,16,20]); return a; })(),
  shuffle(seed) { let s = seed >>> 0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const a = Array.from({ length: BINGO.maxNum }, (_, i) => i + 1); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
  count(board, set) { return this.lines.filter((l) => l.every((i) => set.has(board[i]))).length; },
  finish(board, order, need) { const s = new Set(); for (let k = 0; k < order.length; k++) { s.add(order[k]); if (this.count(board, s) >= need) return k + 1; } return order.length; },
  encode(b) { return b.map((n) => this.abc[n]).join(""); },
  decode(t) { const b = [...String(t)].map((c) => this.abc.indexOf(c)); return b.length === 25 && new Set(b).size === 25 && b.every((n) => n >= 1 && n <= BINGO.maxNum) ? b : null; },
};
// 電腦挑號：只看自己的盤，優先補快完成的線
BingoRules.pick = function (board, set, smart) {
  const free = board.filter((n) => !set.has(n));
  if (Math.random() >= smart) return free[Math.floor(Math.random() * free.length)];
  const score = (n) => this.lines.filter((l) => l.includes(board.indexOf(n))).reduce((s, l) => s + 4 ** l.filter((i) => set.has(board[i])).length, 0);
  return free.sort((a, b) => score(b) - score(a))[0];
};
// 合併各人寫的喊號紀錄（每筆 2 字：序號、號碼）；同序號以輪到的人優先
BingoRules.merge = function (list) {
  const calls = [];
  for (let seq = 0; seq < BINGO.maxNum; seq++) {
    const found = [];
    list.forEach((p, i) => { for (let j = 0; j + 1 < p.c.length; j += 2) { const n = this.abc.indexOf(p.c[j + 1]); if (this.abc.indexOf(p.c[j]) === seq && n >= 1 && n <= BINGO.maxNum && !calls.includes(n)) found.push({ n, i }); } });
    if (!found.length) break;
    calls.push((found.find((f) => f.i === seq % list.length) || found[0]).n);
  }
  return calls;
};
