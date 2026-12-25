const REVERSI = {
  size: 8, idleSec: 60, offlineSec: 30, maxPlayers: 2, default: "normal",
  // noise：電腦隨機亂下的機率；depth：往後看幾手；exact：剩幾格時直接算到底
  levels: { easy: { name: "簡單", noise: 0.6, depth: 1, exact: 0 }, normal: { name: "普通", noise: 0.15, depth: 1, exact: 0 }, hard: { name: "困難", noise: 0, depth: 3, exact: 6 }, hell: { name: "地獄", noise: 0, depth: 5, exact: 10 } },
  // coins/exp：[勝, 敗, 和]
  solo: { easy: { coins: [10, 3, 6], exp: [12, 4, 8] }, normal: { coins: [18, 4, 9], exp: [20, 6, 12] }, hard: { coins: [28, 5, 14], exp: [30, 8, 16] }, hell: { coins: [40, 6, 20], exp: [42, 10, 22] } },
  multi: { coins: [40, 12, 20], exp: [40, 14, 24] },
};
const ReversiRules = (() => {
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  const D = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const row = [100, -20, 10, 5], W = [];
  const table = [row, [-20, -40, -2, -2], [10, -2, 3, 2], [5, -2, 2, 1]];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) W.push(table[Math.min(y, 7 - y)][Math.min(x, 7 - x)]);
  // b：陣列，0 空、1 黑、2 白
  const start = () => { const b = Array(64).fill(0); b[27] = b[36] = 2; b[28] = b[35] = 1; return b; };
  function flips(b, i, me) {
    if (b[i]) return [];
    const out = [];
    for (const [dx, dy] of D) {
      let x = i % 8 + dx, y = (i >> 3) + dy; const line = [];
      while (x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === 3 - me) { line.push(y * 8 + x); x += dx; y += dy; }
      if (line.length && x >= 0 && x < 8 && y >= 0 && y < 8 && b[y * 8 + x] === me) out.push(...line);
    }
    return out;
  }
  const moves = (b, me) => b.map((_, i) => ({ i, f: flips(b, i, me) })).filter((m) => m.f.length);
  const apply = (b, m, me) => { const n = b.slice(); n[m.i] = me; for (const j of m.f) n[j] = me; return n; };
  const diff = (b, me) => b.reduce((s, v) => s + (v === me ? 1 : v ? -1 : 0), 0);
  function search(b, me, depth, a, z, exact, passed) {
    const list = moves(b, me);
    if (!list.length) return passed ? diff(b, me) * 1000 : -search(b, 3 - me, depth, -z, -a, exact, true);
    if (!depth && !exact) return b.reduce((s, v, i) => s + (v === me ? W[i] : v ? -W[i] : 0), 0) + 8 * (list.length - moves(b, 3 - me).length);
    for (const m of list.sort((p, q) => W[q.i] - W[p.i])) {
      a = Math.max(a, -search(apply(b, m, me), 3 - me, depth - 1, -z, -a, exact, false));
      if (a >= z) break;
    }
    return a;
  }
  function ai(b, me, lv) {
    const L = REVERSI.levels[lv], list = moves(b, me);
    if (Math.random() < L.noise) return list[Math.floor(Math.random() * list.length)].i;
    const exact = b.filter((v) => !v).length <= L.exact;
    let best = -Infinity, pick = list[0].i;
    for (const m of list.sort(() => Math.random() - 0.5)) {
      const s = -search(apply(b, m, me), 3 - me, L.depth - 1, -Infinity, -best, exact, false);
      if (s > best) { best = s; pick = m.i; }
    }
    return pick;
  }
  return { start, flips, moves, apply, ai, encode: (i) => abc[i], decode: (t) => [...String(t)].map((c) => abc.indexOf(c)) };
})();
