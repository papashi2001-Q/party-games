const POKER99 = {
  maxPlayers: 6, hand: 5, turnSec: 30, offlineSec: 8, rejoinMinShare: 0.5, maxSteps: 300, tideStart: 80, tideEvery: 40, soloOpp: [1, 2, 3, 5], soloDefault: 3,
  levels: { easy: { name: "簡單" }, normal: { name: "普通" }, hard: { name: "困難" }, hell: { name: "地獄" } }, default: "normal",
  oppBonus: 0.1,
  // coins/exp：[第 1 名, 第 2 名, 其他]
  solo: { easy: { coins: [14, 6, 4], exp: [16, 8, 5] }, normal: { coins: [20, 8, 5], exp: [24, 10, 6] }, hard: { coins: [28, 11, 6], exp: [32, 14, 8] }, hell: { coins: [36, 14, 8], exp: [42, 18, 10] } },
  multi: { coins: [45, 26, 12], exp: [45, 28, 14] },
};
const Poker99Rules = (() => {
  const RANK = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"], SUIT = ["♠", "♥", "♦", "♣"];
  const rank = (c) => c % 13, label = (c) => SUIT[Math.floor(c / 13)] + RANK[rank(c)];
  const effect = (c) => (c === 0 ? "歸零" : ({ 3: "迴轉", 4: "指定", 9: "±10", 10: "跳過", 11: "±20", 12: "直達99" })[rank(c)] || "+" + (rank(c) + 1));
  const swing = (c) => (rank(c) === 9 ? 10 : rank(c) === 11 ? 20 : 0);
  function value(total, c, opt) {
    const r = rank(c);
    if (c === 0) return 0;
    if (r === 3 || r === 4 || r === 10) return total;
    if (r === 12) return 99;
    if (swing(c)) return opt ? Math.max(0, total - swing(c)) : total + swing(c);
    return total + r + 1;
  }
  function shuffle(a, seed) {
    let s = seed >>> 0;
    for (let i = a.length - 1; i > 0; i--) { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const alive = (s) => s.hands.map((_, i) => i).filter((i) => !s.out.includes(i));
  const next = (s, i) => { const n = s.hands.length; do i = (i + s.dir + n) % n; while (s.out.includes(i)); return i; };
  // 動作 = 手牌位置 × 8 + 選項（±：0 加、1 減；指定：目標座位）
  function options(s, k) {
    const c = s.hands[s.turn][k];
    if (c === undefined) return [];
    const list = rank(c) === 4 ? alive(s).filter((i) => i !== s.turn) : swing(c) ? [0, 1] : [0];
    return list.filter((o) => value(s.total, c, o) <= 99).map((o) => k * 8 + o);
  }
  const moves = (s) => s.hands[s.turn].flatMap((_, k) => options(s, k));
  const over = (s) => alive(s).length < 2 || s.step >= POKER99.maxSteps;
  // 輪到的人沒有牌可出就出局
  function settle(s) {
    while (!over(s) && !moves(s).length) {
      const i = s.turn; s.out.push(i); s.pile.push(...s.hands[i]); s.hands[i] = [];
      s.log.push({ by: i, out: true }); s.turn = next(s, i);
    }
  }
  function create(seed, n) {
    const deck = shuffle([...Array(52).keys()], seed);
    const s = { seed, hands: Array.from({ length: n }, () => deck.splice(0, POKER99.hand)), deck, pile: [], out: [], log: [], total: 0, dir: 1, turn: seed % n, step: 0 };
    settle(s); return s;
  }
  function apply(s, a) {
    const by = s.turn, k = a >> 3, o = a & 7, [c] = s.hands[by].splice(k, 1);
    s.step++; s.total = value(s.total, c, o);
    if (rank(c) === 3) s.dir = -s.dir;
    s.turn = rank(c) === 4 ? o : next(s, by);
    s.log.push({ by, card: c, total: s.total, to: rank(c) === 4 ? o : undefined });
    if (!s.deck.length) s.deck = shuffle(s.pile.splice(0), seed2(s));
    s.pile.push(c);
    if (s.deck.length && s.hands[by].length < limit(s)) s.hands[by].push(s.deck.shift());
    settle(s);
  }
  const limit = (s) => Math.max(1, POKER99.hand - (s.step < POKER99.tideStart ? 0 : 1 + Math.floor((s.step - POKER99.tideStart) / POKER99.tideEvery))); // 漲潮：手牌上限遞減
  const seed2 = (s) => s.seed + s.step * 7919;
  const legal = (s, a) => !over(s) && moves(s).includes(a);
  // 電腦／代打：easy 亂出；normal 一半亂出；hard 留功能牌；hell 會看下家手牌設陷阱
  function auto(s, level) {
    const m = moves(s), rnd = () => m[Math.floor(Math.random() * m.length)];
    if (level === "easy" || (level !== "hard" && level !== "hell" && Math.random() < 0.5)) return rnd();
    const keep = (c) => (c === 0 ? 90 : ({ 3: 50, 4: 55, 9: 60, 10: 70, 11: 75, 12: 40 })[rank(c)] || 10 - rank(c));
    // 地獄會偷看下一位的手牌，能讓對方無牌可出就優先出
    const traps = (a) => { const c = s.hands[s.turn][a >> 3], n = rank(c) === 4 ? a & 7 : next({ hands: s.hands, out: s.out, dir: rank(c) === 3 ? -s.dir : s.dir }, s.turn), v = value(s.total, c, a & 7);
      return !s.hands[n].some((x) => [0, 1].some((o) => value(v, x, o) <= 99)); };
    const score = (a) => -keep(s.hands[s.turn][a >> 3]) - (a & 7) + (level === "hell" && traps(a) ? 200 : 0) + Math.random();
    return m.map((a) => [score(a), a]).sort((x, y) => y[0] - x[0])[0][1];
  }
  // 名次：0 第 1 名、1 第 2 名、2 其他（到步數上限時存活者同為第 1）
  const place = (s, i) => { if (!s.out.includes(i)) return 0; return s.hands.length - s.out.indexOf(i) === 2 ? 1 : 2; };
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  return { limit, create, apply, options, moves, legal, auto, over, alive, place, rank, label, effect, swing, value,
    enc: (n) => abc[n >> 6] + abc[n & 63], act: (a) => abc[a], dec: (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]), decAct: (c) => abc.indexOf(c) };
})();
if (typeof module !== "undefined") module.exports = { POKER99, Poker99Rules };
