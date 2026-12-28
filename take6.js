const TAKE6 = {
  maxPlayers: 10, hand: 10, rows: 4, rowMax: 5, turnSec: 30, offlineSec: 8, rejoinMinShare: 0.5, soloOpp: [1, 3, 5, 9], soloDefault: 3,
  levels: { easy: { name: "簡單" }, normal: { name: "普通" }, hard: { name: "困難" }, hell: { name: "地獄" } }, default: "normal",
  oppBonus: 0.1, maxCoins: 60,
  // coins/exp：[第 1 名, 前半段, 其他]
  solo: { easy: { coins: [14, 8, 4], exp: [18, 10, 5] }, normal: { coins: [20, 10, 5], exp: [26, 13, 6] }, hard: { coins: [28, 14, 7], exp: [34, 17, 8] }, hell: { coins: [36, 18, 9], exp: [44, 22, 10] } },
  multi: { coins: [45, 25, 12], exp: [45, 28, 14] },
};
const Take6Rules = (() => {
  const bulls = (c) => (c === 55 ? 7 : c % 11 === 0 ? 5 : c % 10 === 0 ? 3 : c % 5 === 0 ? 2 : 1); // c 是牌面數字 1～104
  const sum = (row) => row.reduce((n, c) => n + bulls(c), 0);
  const mix = (seed, k) => { let t = (seed + k * 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function create(seed, n) {
    const deck = Array.from({ length: 104 }, (_, i) => i + 1);
    for (let i = 103; i > 0; i--) { const j = Math.floor(mix(seed, i) * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
    const hands = Array.from({ length: n }, () => deck.splice(0, TAKE6.hand).sort((a, b) => a - b));
    return { seed, n, hands, rows: deck.splice(0, TAKE6.rows).sort((a, b) => a - b).map((c) => [c]), score: Array(n).fill(0), turn: 0, queue: [], picked: Array(n).fill(null), last: [], log: [], events: 0, end: false };
  }
  // 要接的列：尾端比這張小、而且最接近；沒有就回傳 -1（得自己挑一列收走）
  const target = (rows, c) => rows.reduce((best, r, i) => { const e = r[r.length - 1]; return e < c && (best < 0 || e > rows[best][rows[best].length - 1]) ? i : best; }, -1);
  const cheapest = (rows) => rows.reduce((b, r, i) => (sum(r) < sum(rows[b]) ? i : b), 0);
  // 放一張牌，回傳收走的鬼頭數
  function place(rows, c, row) {
    let i = target(rows, c);
    const low = i < 0;
    if (low) i = row;
    let got = 0;
    if (low || rows[i].length >= TAKE6.rowMax) { got = sum(rows[i]); rows[i] = [c]; } else rows[i].push(c);
    return got;
  }
  function choose(s, seat, c) { // 所有人都選好後：翻牌、依數字排隊
    s.picked[seat] = c;
    if (s.picked.some((x) => x === null)) return;
    s.queue = s.picked.map((card, p) => ({ p, c: card })).sort((a, b) => a.c - b.c);
    s.last = s.queue.slice();
    s.queue.forEach((x) => s.hands[x.p].splice(s.hands[x.p].indexOf(x.c), 1));
  }
  const needsRow = (s) => s.queue.length > 0 && target(s.rows, s.queue[0].c) < 0;
  function step(s, row) {
    const { p, c } = s.queue.shift(), i = target(s.rows, c) < 0 ? row : target(s.rows, c), got = place(s.rows, c, row);
    s.score[p] += got; s.events++; s.log.push({ p, c, row: i, got });
    if (!s.queue.length) { s.turn++; s.picked = Array(s.n).fill(null); if (s.turn >= TAKE6.hand) s.end = true; }
  }
  // 名次（0 起算，同分同名次）
  const rank = (s, p) => s.score.filter((x) => x < s.score[p]).length;
  // 電腦／代打：只看自己的手牌和桌面，固定算法（同局面同出法）
  const memo = new Map();
  function auto(s, p, level) {
    const hand = s.hands[p], key = [s.seed, p, level, s.turn, hand.join(), s.rows.join("|")].join(":");
    if (!memo.has(key)) memo.set(key, think(s, p, level, hand));
    return memo.get(key);
  }
  function think(s, p, level, hand) {
    const r = (k) => mix(s.seed ^ 0x6c8e, (s.turn * 11 + p) * 1000 + k);
    if (level === "easy" || (level === "normal" && r(0) < 0.35)) return hand[Math.floor(r(1) * hand.length)];
    const seen = new Set([...hand, ...s.rows.flat(), ...s.log.map((e) => e.c)]);
    const unseen = []; for (let c = 1; c <= 104; c++) if (!seen.has(c)) unseen.push(c);
    let risk;
    if (level === "hell") { // 模擬別人可能出的牌很多次，挑平均吃最少的
      const samples = Array.from({ length: 120 }, (_, k) => {
        const pool = unseen.slice(), out = [];
        for (let j = 0; j < s.n - 1; j++) out.push(pool.splice(Math.floor(r(k * 12 + j + 10) * pool.length), 1)[0]);
        return out;
      });
      risk = (c) => samples.reduce((total, others) => {
        const rows = s.rows.map((x) => x.slice());
        let got = 0;
        [...others, c].sort((a, b) => a - b).forEach((x) => { const g = place(rows, x, cheapest(rows)); if (x === c) got = g; });
        return total + got;
      }, 0) / samples.length;
    } else {
      risk = (c) => {
        const i = target(s.rows, c);
        if (i < 0) return sum(s.rows[cheapest(s.rows)]);
        const row = s.rows[i], end = row[row.length - 1];
        if (row.length >= TAKE6.rowMax) return sum(row);
        const between = unseen.filter((x) => x > end && x < c).length;
        return sum(row) * Math.min(1, (between * (s.n - 1)) / Math.max(1, unseen.length) / (TAKE6.rowMax - row.length + 1));
      };
    }
    return hand.map((c) => [risk(c) - (level === "hell" ? Math.abs(c - 52) * 0.035 : c * 0.0005), c]).sort((a, b) => a[0] - b[0])[0][1];
  }
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  return { bulls, sum, create, choose, step, needsRow, target, cheapest, rank, auto,
    enc: (n) => abc[n >> 6] + abc[n & 63], dec: (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]) };
})();
if (typeof module !== "undefined") module.exports = { TAKE6, Take6Rules };
