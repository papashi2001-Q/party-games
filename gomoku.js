const GOMOKU = {
  size: 13, idleSec: 60, offlineSec: 30, maxPlayers: 2, default: "normal",
  // noise：電腦隨機亂下的機率；force：往後搜尋幾次連續衝四的必勝
  levels: { easy: { name: "簡單", noise: 0.45, def: 0.5 }, normal: { name: "普通", noise: 0.15, def: 0.8 }, hard: { name: "困難", noise: 0, def: 0.95 }, hell: { name: "地獄", noise: 0, def: 0.95, force: 6 } },
  // coins/exp：[勝, 敗, 和]
  solo: { easy: { coins: [10, 3, 6], exp: [12, 4, 8] }, normal: { coins: [18, 4, 9], exp: [20, 6, 12] }, hard: { coins: [28, 5, 14], exp: [30, 8, 16] }, hell: { coins: [40, 6, 20], exp: [42, 10, 22] } },
  multi: { coins: [40, 12, 20], exp: [40, 14, 24] },
};
const GomokuRules = (() => {
  const N = GOMOKU.size, wins = [], at = Array.from({ length: N * N }, () => []);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const ex = x + dx * 4, ey = y + dy * 4;
    if (ex < 0 || ex >= N || ey < 0 || ey >= N) continue;
    const w = [0, 1, 2, 3, 4].map((k) => (y + dy * k) * N + x + dx * k);
    wins.push(w); w.forEach((i) => at[i].push(w));
  }
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  const V = [1, 12, 140, 1800, 100000];
  // b：陣列，0 空、1 黑、2 白
  const five = (b) => wins.find((w) => b[w[0]] && w.every((i) => b[i] === b[w[0]]));
  const score = (b, i, me, def) => at[i].reduce((s, w) => {
    let m = 0, o = 0; for (const j of w) if (b[j] === me) m++; else if (b[j]) o++;
    return s + (o ? 0 : V[m]) + (m ? 0 : V[o] * def);
  }, 0);
  const ranked = (b, me, def) => b.map((v, i) => (v ? null : { i, s: score(b, i, me, def) + Math.random() })).filter(Boolean).sort((x, y) => y.s - x.s);
  // 找出「me 已有 n 子、對方沒有子」的五格窗裡的空點
  const spots = (b, me, n) => { const set = new Set(); for (const w of wins) { let m = 0, o = 0; for (const j of w) if (b[j] === me) m++; else if (b[j]) o++; if (m === n && !o) for (const j of w) if (!b[j]) set.add(j); } return [...set]; };
  // 連續衝四找必勝（對手每手只能擋），回傳第一手
  function force(b, me, depth) {
    if (!depth) return -1;
    for (const i of spots(b, me, 3)) {
      b[i] = me; const p = spots(b, me, 4); let ok = p.length > 1;
      if (p.length === 1) { b[p[0]] = 3 - me; ok = !spots(b, 3 - me, 4).length && force(b, me, depth - 1) >= 0; b[p[0]] = 0; }
      b[i] = 0; if (ok) return i;
    }
    return -1;
  }
  function ai(b, me, lv) {
    const L = GOMOKU.levels[lv], list = ranked(b, me, L.def);
    if (!b.some(Boolean)) return (N * N - 1) / 2;
    if (Math.random() < L.noise) { const near = list.slice(0, 12); return near[Math.floor(Math.random() * near.length)].i; }
    if (L.force) {
      const now = spots(b, me, 4)[0] ?? spots(b, 3 - me, 4)[0];
      if (now !== undefined) return now;
      const f = force(b, me, L.force); if (f >= 0) return f;
    }
    return list[0].i;
  }
  return { five, ai, encode: (i) => abc[i >> 6] + abc[i & 63], decode: (t) => (String(t).match(/../g) || []).map((p) => abc.indexOf(p[0]) * 64 + abc.indexOf(p[1])) };
})();
