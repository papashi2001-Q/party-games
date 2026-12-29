const JOKER = {
  pairs: 12, maxPlayers: 6, turnSec: 30, offlineSec: 8, rejoinMinShare: 0.5, maxSteps: 300, soloOpp: [1, 2, 3], soloDefault: 3,
  // coins/exp：[第 1 個脫手, 安全脫手, 抱到鬼牌]；調皮鬼牌躲貓貓靠運氣，單人獎勵較低，每多 1 位電腦 +15%
  oppBonus: 0.15,
  solo: { coins: [18, 11, 3], exp: [20, 12, 4] },
  multi: { coins: [40, 26, 10], exp: [40, 28, 12] },
};
const JokerRules = (() => {
  const GHOST = JOKER.pairs; // 牌面 0～11 是靈獸，12 是鬼牌
  function shuffle(a, seed) {
    let s = seed >>> 0;
    for (let i = a.length - 1; i > 0; i--) { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const holders = (s) => s.hands.filter((h) => h.length).length;
  const next = (s, i) => { do i = (i + 1) % s.hands.length; while (!s.hands[i].length); return i; };
  const finish = (s, i) => { if (!s.hands[i].length && !s.out.includes(i)) s.out.push(i); };
  function create(seed, n) {
    const deck = shuffle([...Array(JOKER.pairs * 2).keys()].map((i) => i % JOKER.pairs).concat(GHOST), seed);
    const hands = Array.from({ length: n }, () => []);
    deck.forEach((c, i) => hands[i % n].push(c));
    const s = { seed, hands: hands.map((h) => h.filter((c) => h.filter((x) => x === c).length !== 2)), out: [], log: [], turn: 0, step: 0, pending: null, last: [] };
    s.hands.forEach((_, i) => finish(s, i));
    s.turn = s.hands[seed % n].length ? seed % n : next(s, seed % n);
    return s;
  }
  // 動作：0～26 = 從下家抽第幾張；32+牌面 = 丟出對子
  const legal = (s, a) => (s.pending ? a === 32 + s.pending.card : a >= 0 && a < s.hands[next(s, s.turn)].length);
  const auto = (s) => (s.pending ? 32 + s.pending.card : Math.floor(Math.random() * s.hands[next(s, s.turn)].length));
  const pass = (s, from) => { if (holders(s) > 1) s.turn = s.hands[from].length ? from : next(s, from); };
  function apply(s, a) {
    const by = s.turn; s.step++;
    if (s.pending) {
      const { card, from } = s.pending; s.pending = null;
      s.hands[by] = s.hands[by].filter((c) => c !== card); finish(s, by);
      s.log.push({ by, from, card, pair: true }); return pass(s, from);
    }
    const from = next(s, by), [card] = s.hands[from].splice(a, 1), pair = card !== GHOST && s.hands[by].includes(card);
    s.hands[by].push(card);
    shuffle(s.hands[by], s.seed + s.step * 7919); // 重洗，避免記位置
    finish(s, from); s.last[by] = card; s.log.push({ by, from, card });
    if (pair) s.pending = { card, from }; else pass(s, from);
  }
  const over = (s) => (!s.pending && holders(s) < 2) || s.step >= JOKER.maxSteps;
  const loser = (s) => s.hands.findIndex((h) => h.includes(GHOST));
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  return { GHOST, create, apply, legal, auto, next, over, loser, enc: (n) => abc[n >> 6] + abc[n & 63], act: (k) => abc[k], dec: (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]), decAct: (c) => abc.indexOf(c) };
})();
