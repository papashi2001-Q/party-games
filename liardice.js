const LIARDICE = {
  dice: 5, lives: 3, maxPlayers: 6, turnSec: 30, offlineSec: 8, rejoinMinShare: 0.5, default: "normal", soloOpp: [1, 2, 3], soloDefault: 2,
  // call：成立機率低於此值就抓；noise：亂來機率；read：是否相信上家喊的點數
  levels: { easy: { name: "簡單", call: 0.5, noise: 0.35, read: 0 }, normal: { name: "普通", call: 0.35, noise: 0.1, read: 0 }, hard: { name: "困難", call: 0.2, noise: 0, read: 0 }, hell: { name: "地獄", call: 0.2, noise: 0, read: 1 } },
  // coins/exp：單人 [勝, 敗]，每多 1 位電腦勝利獎勵 +15%；多人 [第 1 名, 第 2 名(3 人以上), 其他]
  oppBonus: 0.15,
  solo: { easy: { coins: [10, 3], exp: [12, 4] }, normal: { coins: [18, 4], exp: [20, 6] }, hard: { coins: [28, 5], exp: [30, 8] }, hell: { coins: [40, 6], exp: [42, 10] } },
  multi: { coins: [46, 24, 10], exp: [46, 26, 12] },
};
const LiarRules = (() => {
  const CALL = 150;
  // 同一局、同一手、同一座位的骰子固定（由房間種子算出）
  function dice(seed, hand, seat) {
    let s = (seed + hand * 7919 + seat * 104729) >>> 0;
    return Array.from({ length: LIARDICE.dice }, () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return 1 + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 6); }).sort();
  }
  const code = (q, f) => (q - 1) * 5 + f - 2;
  const parse = (a) => ({ q: Math.floor(a / 5) + 1, f: (a % 5) + 2 });
  const create = (seed, n) => ({ seed, n, lives: Array(n).fill(LIARDICE.lives), hand: 0, turn: seed % n, bid: null, log: [], out: [], reveal: null });
  const alive = (s) => s.lives.map((l, i) => (l > 0 ? i : -1)).filter((i) => i >= 0);
  const total = (s) => alive(s).length * LIARDICE.dice;
  const next = (s, i) => { do i = (i + 1) % s.n; while (!s.lives[i]); return i; };
  const legal = (s, a) => (a === CALL ? !!s.bid : a >= 0 && a < CALL && parse(a).q <= total(s) && (!s.bid || a > code(s.bid.q, s.bid.f)));
  function apply(s, a) {
    const by = s.turn;
    if (a !== CALL) { s.bid = { ...parse(a), by }; s.log.push({ by, ...parse(a) }); s.turn = next(s, by); return; }
    const hands = alive(s).map((i) => ({ i, d: dice(s.seed, s.hand, i) })), { q, f } = s.bid;
    const found = hands.reduce((n, h) => n + h.d.filter((v) => v === f || v === 1).length, 0), loser = found >= q ? by : s.bid.by;
    s.reveal = { hands, q, f, found, loser, caller: by };
    s.lives[loser]--; if (!s.lives[loser]) s.out.push(loser);
    s.hand++; s.bid = null; s.log = []; s.turn = s.lives[loser] ? loser : next(s, loser);
  }
  // 電腦只看自己的骰子與公開的喊價
  function ai(s, lv) {
    const L = LIARDICE.levels[lv], mine = dice(s.seed, s.hand, s.turn), unknown = total(s) - LIARDICE.dice;
    const prob = (q, f) => {
      let need = q - mine.filter((v) => v === f || v === 1).length, n = unknown;
      if (L.read && s.bid && s.bid.f === f) { need -= 1; n -= 1; }
      if (need <= 0) return 1;
      let p = 0, c = 1;
      for (let k = 0; k <= n; k++) { if (k >= need) p += c * (1 / 3) ** k * (2 / 3) ** (n - k); c = (c * (n - k)) / (k + 1); }
      return p;
    };
    const opts = [];
    for (let f = 2; f <= 6; f++) for (let q = 1; q <= total(s); q++) if (legal(s, code(q, f))) { opts.push({ a: code(q, f), p: prob(q, f) + Math.random() * 0.05 }); break; }
    opts.sort((x, y) => y.p - x.p);
    if (s.bid && (!opts.length || prob(s.bid.q, s.bid.f) < L.call || (opts[0].p < 0.3 && prob(s.bid.q, s.bid.f) < 0.6))) return CALL;
    return opts[Math.random() < L.noise ? Math.floor(Math.random() * opts.length) : 0].a;
  }
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  const enc = (n) => abc[n >> 6] + abc[n & 63], dec = (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]);
  return { CALL, dice, code, create, alive, total, legal, apply, ai, enc, dec };
})();
