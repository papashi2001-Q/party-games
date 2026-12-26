const COMPETITION = {
  pairs: 12, turnPlayers: 6, racePlayers: 30, raceSec: 75, readySec: 3, turnSec: 20, offlineSec: 8, rejoinMinShare: 0.5, maxSteps: 300, peekMs: 1400, default: "normal",
  // 單人：時間內全部配完就勝利
  levels: { easy: { name: "簡單", pairs: 6, sec: 40 }, normal: { name: "普通", pairs: 8, sec: 50 }, hard: { name: "困難", pairs: 10, sec: 60 }, hell: { name: "地獄", pairs: 12, sec: 70 } },
  // coins/exp：單人 [勝, 敗]；多人 [第 1 名, 第 2 名(3 人以上), 其他]
  solo: { easy: { coins: [10, 3], exp: [12, 4] }, normal: { coins: [18, 4], exp: [20, 6] }, hard: { coins: [28, 5], exp: [30, 8] }, hell: { coins: [40, 6], exp: [42, 10] } },
  multi: { coins: [46, 24, 10], exp: [46, 26, 12] },
};
const CompRules = (() => {
  // 由種子洗出牌面：0～pairs-1 各兩張
  function deck(seed, pairs) {
    const a = [...Array(pairs * 2).keys()].map((i) => i % pairs);
    let s = seed >>> 0;
    for (let i = a.length - 1; i > 0; i--) { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const create = (seed, n, pairs) => ({ deck: deck(seed, pairs), pairs, owner: Array(pairs * 2).fill(-1), score: Array(n).fill(0), turn: seed % n, open: -1, miss: null, step: 0 });
  const legal = (s, i) => i >= 0 && i < s.deck.length && s.owner[i] < 0 && i !== s.open;
  function apply(s, i) {
    s.step++; s.miss = null;
    if (s.open < 0) { s.open = i; return; }
    const a = s.open; s.open = -1;
    if (s.deck[a] === s.deck[i]) { s.owner[a] = s.owner[i] = s.turn; s.score[s.turn]++; return; } // 配對成功再翻一次
    s.miss = [a, i]; s.turn = (s.turn + 1) % s.score.length;
  }
  const over = (s) => s.owner.every((o) => o >= 0) || s.step >= COMPETITION.maxSteps;
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  return { deck, create, legal, apply, over, enc: (n) => abc[n >> 6] + abc[n & 63], act: (k) => abc[k], dec: (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]), decAct: (c) => abc.indexOf(c) };
})();
