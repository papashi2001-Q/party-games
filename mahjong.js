const MAHJONG = {
  maxPlayers: 4, turnSec: 30, claimSec: 15, offlineSec: 8, rejoinMinShare: 0.5, wall: 16, maxSteps: 400, botLevel: "hard",
  levels: { easy: { name: "簡單" }, normal: { name: "普通" }, hard: { name: "困難" }, hell: { name: "地獄" } }, default: "normal",
  perTai: 2, maxCoins: 60,
  // coins/exp：[胡牌（再加台數）, 未胡／流局, 放槍]
  solo: { easy: { coins: [14, 6, 4], exp: [18, 8, 5] }, normal: { coins: [20, 8, 5], exp: [26, 10, 6] }, hard: { coins: [28, 11, 6], exp: [34, 14, 8] }, hell: { coins: [36, 14, 8], exp: [44, 18, 10] } },
  multi: { coins: [40, 16, 8], exp: [45, 22, 12] },
};
const MahjongRules = (() => {
  const PASS = 34, HU = 35, PONG = 36, KONG = 37, CHI = 38, SELF = 41, TING = 47, WIND = "東南西北", FLOWER = "春夏秋冬梅蘭竹菊", NUM = "一二三四五六七八九";
  const name = (t) => (t < 9 ? NUM[t] + "萬" : t < 18 ? NUM[t - 9] + "筒" : t < 27 ? NUM[t - 18] + "條" : t < 34 ? (WIND + "中發白")[t - 27] : FLOWER[t - 34]);
  const count = (h) => h.reduce((c, t) => (c[t]++, c), Array(34).fill(0));
  const seq = (t) => t < 27 && t % 9 < 7; // 可作順子開頭
  function melds(c, i = 0) {
    while (i < 34 && !c[i]) i++;
    if (i === 34) return true;
    let ok = false;
    if (c[i] >= 3) { c[i] -= 3; ok = melds(c, i); c[i] += 3; }
    if (!ok && seq(i) && c[i + 1] && c[i + 2]) { c[i]--; c[i + 1]--; c[i + 2]--; ok = melds(c, i); c[i]++; c[i + 1]++; c[i + 2]++; }
    return ok;
  }
  function wins(hand) {
    if (hand.length % 3 !== 2) return false;
    const c = count(hand);
    return c.some((n, p) => { if (n < 2) return false; c[p] -= 2; const ok = melds(c); c[p] += 2; return ok; });
  }
  // 向聽數（-1 = 已胡），need = 還需要幾組面子
  const memo = new Map();
  function shanten(hand) {
    const c = count(hand), key = c.join("");
    if (memo.has(key)) return memo.get(key);
    const need = Math.floor(hand.length / 3); let best = 99;
    (function go(i, m, p, pair) {
      while (i < 34 && !c[i]) i++;
      if (i === 34 || m === need && pair) { best = Math.min(best, 2 * (need - m) - Math.min(p, need - m) - pair); return; }
      const use = (ts, dm, dp, dj) => { ts.forEach((t) => c[t]--); go(i, m + dm, p + dp, pair + dj); ts.forEach((t) => c[t]++); };
      if (c[i] >= 3 && m < need) use([i, i, i], 1, 0, 0);
      if (seq(i) && c[i + 1] && c[i + 2] && m < need) use([i, i + 1, i + 2], 1, 0, 0);
      if (c[i] >= 2) { if (!pair) use([i, i], 0, 0, 1); if (m + p < need) use([i, i], 0, 1, 0); }
      if (m + p < need) { if (i < 27 && i % 9 < 8 && c[i + 1]) use([i, i + 1], 0, 1, 0); if (seq(i) && c[i + 2]) use([i, i + 2], 0, 1, 0); }
      const n = c[i]; c[i] = 0; go(i + 1, m, p, pair); c[i] = n;
    })(0, 0, 0, 0);
    memo.set(key, best); return best;
  }
  const without = (h, ...ts) => { const r = h.slice(); ts.forEach((t) => r.splice(r.indexOf(t), 1)); return r; };
  const rng = (seed, k) => { let t = (seed + k * 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function create(seed, dealer = seed % 4, streak = 0) {
    const wall = [];
    for (let t = 0; t < 34; t++) wall.push(t, t, t, t);
    for (let t = 34; t < 42; t++) wall.push(t);
    for (let i = wall.length - 1; i > 0; i--) { const j = Math.floor(rng(seed, i) * (i + 1)); [wall[i], wall[j]] = [wall[j], wall[i]]; }
    const s = { seed, wall, dealer, streak, rob: null, ting: [false, false, false, false], declaring: false, hands: [[], [], [], []], sets: [[], [], [], []], flowers: [[], [], [], []], river: [], riverBy: [], log: [], hist: [], step: 0, queue: [], last: null, drawn: null, kongDraw: false, end: null };
    for (let i = 0; i < 4; i++) { const p = (s.dealer + i) % 4; for (let k = 0; k < 16; k++) draw(s, p, true); }
    s.turn = s.dealer; draw(s, s.turn); return s;
  }
  function draw(s, p, deal) {
    for (;;) {
      if (!deal && s.wall.length <= MAHJONG.wall) { s.end = { winner: -1 }; return; }
      const t = s.wall.shift();
      if (t < 34) { s.hands[p].push(t); s.hands[p].sort((a, b) => a - b); if (!deal) s.drawn = t; return; }
      s.flowers[p].push(t);
    }
  }
  const selfKongs = (s, p) => { const h = s.hands[p], c = count(h); return [...c.keys()].filter((t) => c[t] === 4 || (c[t] && s.sets[p].some((m) => m.k === "p" && m.t === t))); };
  const chiLows = (h, t) => [t - 2, t - 1, t].map((lo, i) => (lo >= 0 && seq(lo) && Math.floor(lo / 9) === Math.floor(t / 9) && [lo, lo + 1, lo + 2].every((x) => x === t || h.includes(x)) ? i : -1)).filter((i) => i >= 0);
  // 目前輪到誰決定、可以做什麼
  const actor = (s) => (s.queue.length ? s.queue[0].p : s.turn);
  // 打掉後能聽牌的牌
  const tingTiles = (s) => { const h = s.hands[s.turn]; return [...new Set(h)].filter((t) => { const r = without(h, t); return [...Array(34).keys()].some((d) => wins([...r, d])); }); };
  // 已喊聽的人不用按：能胡就胡，否則打出剛摸的牌
  const forced = (s) => (!s.end && !s.declaring && s.ting[actor(s)] ? (legal(s).includes(HU) ? HU : s.drawn) : null);
  function legal(s) {
    if (s.end) return [];
    if (s.queue.length) return [...s.queue[0].acts, PASS];
    const h = s.hands[s.turn];
    if (s.ting[s.turn] && !s.declaring) return wins(h) ? [HU] : [s.drawn]; // 聽牌後只能胡或摸什麼打什麼
    const list = [...new Set(h)];
    if (s.declaring) return tingTiles(s);
    if (tingTiles(s).length) list.push(TING);
    if (s.drawn !== null) { if (wins(h)) list.push(HU); selfKongs(s, s.turn).slice(0, 6).forEach((_, i) => list.push(SELF + i)); }
    return list;
  }
  // 別人打牌後：胡（依順位）→ 碰／槓 → 吃（只有下家）
  function claims(s, from, t) {
    const order = [1, 2, 3].map((d) => (from + d) % 4), q = [];
    order.forEach((p) => { if (wins([...s.hands[p], t])) q.push({ p, acts: [HU] }); });
    order.filter((p) => !s.ting[p]).forEach((p) => { const n = s.hands[p].filter((x) => x === t).length; if (n >= 2) q.push({ p, acts: n === 3 && s.wall.length > MAHJONG.wall ? [PONG, KONG] : [PONG] }); });
    const lows = chiLows(s.hands[order[0]], t);
    if (lows.length && !s.ting[order[0]]) q.push({ p: order[0], acts: lows.map((i) => CHI + i) });
    return q;
  }
  const addKong = (s, p, t) => { s.rob = null; s.sets[p].find((x) => x.k === "p" && x.t === t).k = "g"; s.hands[p] = without(s.hands[p], t); s.turn = p; s.kongDraw = true; draw(s, p); };
  const nextTurn = (s, from) => { s.turn = (from + 1) % 4; s.kongDraw = false; draw(s, s.turn); };
  function apply(s, a) {
    const p = actor(s), h = s.hands[p]; s.step++; s.hist.push(a);
    if (a === HU) {
      const self = !s.queue.length, from = self ? -1 : s.last.p, rob = !!s.rob;
      if (!self) { h.push(s.last.t); h.sort((x, y) => x - y); if (rob) s.hands[from] = without(s.hands[from], s.last.t); else { s.river.pop(); s.riverBy.pop(); } }
      s.end = { winner: p, from, tai: tai(s, p, self ? s.drawn : s.last.t, self, from) }; s.queue = []; s.log.push({ p, a }); return;
    }
    if (s.queue.length) {
      const { t, p: from } = s.last;
      if (a === PASS) { s.queue.shift(); if (!s.queue.length) { if (s.rob) addKong(s, from, t); else nextTurn(s, from); } return; }
      s.queue = []; s.river.pop(); s.riverBy.pop(); s.turn = p; s.drawn = null; s.log.push({ p, a, t });
      if (a >= CHI) { const lo = t - 2 + (a - CHI), use = [lo, lo + 1, lo + 2].filter((x) => x !== t); s.hands[p] = without(h, ...use); s.sets[p].push({ k: "c", t: lo }); }
      else { const n = a === KONG ? 3 : 2; s.hands[p] = without(h, ...Array(n).fill(t)); s.sets[p].push({ k: a === KONG ? "g" : "p", t }); if (a === KONG) { s.kongDraw = true; draw(s, p); } }
      return;
    }
    if (a === TING) { s.declaring = true; s.ting[p] = true; s.log.push({ p, a }); return; }
    if (a >= SELF) {
      const t = selfKongs(s, p)[a - SELF], m = s.sets[p].find((x) => x.k === "p" && x.t === t);
      if (m) { // 加槓：先問有沒有人要搶槓
        s.log.push({ p, a, t }); s.last = { t, p };
        const q = [1, 2, 3].map((d) => (p + d) % 4).filter((x) => wins([...s.hands[x], t])).map((x) => ({ p: x, acts: [HU] }));
        if (q.length) { s.queue = q; s.rob = true; } else addKong(s, p, t);
        return;
      } else { s.hands[p] = without(h, t, t, t, t); s.sets[p].push({ k: "g", t, dark: true }); }
      s.log.push({ p, a, t }); s.kongDraw = true; draw(s, p); return;
    }
    s.declaring = false; s.hands[p] = without(h, a); s.drawn = null; s.river.push(a); s.riverBy.push(p); s.last = { t: a, p }; s.log.push({ p, a: "d", t: a });
    s.queue = claims(s, p, a); if (!s.queue.length) nextTurn(s, p);
  }
  function tai(s, p, winTile, self, from) {
    const out = [], add = (n, v) => out.push([n, v]), sets = s.sets[p], h = s.hands[p], seat = (p - s.dealer + 4) % 4;
    const closed = sets.every((m) => m.dark), c = count(h), all = [...h, ...sets.flatMap((m) => (m.k === "c" ? [m.t, m.t + 1, m.t + 2] : [m.t, m.t, m.t]))];
    const trip = (t) => c[t] >= 3 || sets.some((m) => m.k !== "c" && m.t === t);
    // 莊家台：莊家胡、莊家放槍、或自摸（莊家要付）時才算
    if (seat === 0 || self || from === s.dealer) { add("莊家", 1); if (s.streak) add("連" + s.streak + "拉" + s.streak, 2 * s.streak); }
    if (s.rob) add("搶槓", 1);
    if (s.ting[p]) add("聽牌", 1);
    if (closed && self) add("門清自摸", 3); else if (closed) add("門清", 1); else if (self) add("自摸", 1);
    const f = s.flowers[p].map((x) => x - 34);
    f.forEach((x) => { if (x % 4 === seat) add("正花 " + FLOWER[x], 1); });
    [0, 4].forEach((b) => { if ([0, 1, 2, 3].every((i) => f.includes(b + i))) add("花槓", 2); });
    const dragons = [31, 32, 33].filter(trip), winds = [27, 28, 29, 30].filter(trip);
    if (dragons.length === 3) add("大三元", 8);
    else if (dragons.length === 2 && [31, 32, 33].some((t) => c[t] === 2)) add("小三元", 4);
    else dragons.forEach((t) => add(name(t) + "刻", 1));
    if (winds.length === 4) add("大四喜", 16);
    else if (winds.length === 3 && [27, 28, 29, 30].some((t) => c[t] === 2)) add("小四喜", 8);
    else winds.forEach((t) => { if (t === 27) add("圈風東", 1); if (t === 27 + seat) add("門風 " + name(t), 1); });
    const suits = new Set(all.filter((t) => t < 27).map((t) => Math.floor(t / 9))), honor = all.some((t) => t >= 27);
    if (!suits.size) add("字一色", 16); else if (suits.size === 1) add(honor ? "混一色" : "清一色", honor ? 4 : 8);
    const triplets = sets.every((m) => m.k !== "c") && c.filter((n) => n % 3 === 2).length === 1 && c.every((n) => n % 3 !== 1);
    if (triplets) add("碰碰胡", 4);
    else if (!self && !honor && !f.length && sets.every((m) => m.k === "c")) {
      const onlySeq = c.some((n, q) => { if (n < 2) return false; const d = c.slice(); d[q] -= 2; for (let t = 0; t < 27; t++) { const k = d[t]; if (!k) continue; if (!seq(t) || d[t + 1] < k || d[t + 2] < k) return false; d[t + 1] -= k; d[t + 2] -= k; d[t] = 0; } return true; });
      if (onlySeq) add("平胡", 2);
    }
    const before = without(h, winTile);
    if ([...Array(34).keys()].filter((t) => wins([...before, t])).length === 1) add("獨聽", 1);
    if (h.length === 2 && !self && sets.every((m) => !m.dark)) add("全求人", 2);
    if (self && s.kongDraw) add("槓上開花", 1);
    if (self && s.wall.length <= MAHJONG.wall) add("海底撈月", 1);
    return { list: out, total: out.reduce((n, x) => n + x[1], 0) };
  }
  function waits(s, p, hand) {
    const seen = count([...hand, ...s.river, ...s.sets.flatMap((m, i) => m.flatMap((x) => (x.dark && i !== p ? [] : x.k === "c" ? [x.t, x.t + 1, x.t + 2] : Array(x.k === "g" ? 4 : 3).fill(x.t))))]);
    return [...Array(34).keys()].filter((t) => wins([...hand, t])).map((t) => [t, Math.max(0, 4 - seen[t])]);
  }
  // 聽牌提示用：胡這張會有幾台（self＝自摸；不含海底、槓上等臨時加台）
  function preview(s, p, hand, t, self) {
    const hands = s.hands.slice(); hands[p] = [...hand, t].sort((a, b) => a - b);
    return tai({ ...s, hands, rob: false, kongDraw: false, wall: Array(99) }, p, t, self, -1).total;
  }
  // 電腦／代打：固定算法（同樣局面一定同樣出法），所以電腦的動作不用同步
  const useful = (h, t) => h.reduce((n, x) => n + (x === t ? 4 : t < 27 && Math.floor(x / 9) === Math.floor(t / 9) ? [0, 2, 1][Math.abs(x - t)] || 0 : 0), 0) - 4 + (t < 27 && t % 9 > 0 && t % 9 < 8 ? 0.5 : 0);
  const decided = new Map();
  function auto(s, level) {
    const key = level + s.seed + ":" + s.hist.join(",");
    if (!decided.has(key)) decided.set(key, think(s, level));
    return decided.get(key);
  }
  function think(s, level) {
    const list = legal(s), p = actor(s), h = s.hands[p], r = rng(s.seed ^ 0x5a5a, s.step + 1);
    if (list.includes(HU)) return HU;
    if (s.queue.length) {
      if (level === "easy") return r < 0.2 ? list[0] : PASS;
      const t = s.last.t, now = shanten(h);
      for (const a of list) {
        if (a === PASS) continue;
        const lo = t - 2 + (a - CHI), rest = a >= CHI ? without(h, ...[lo, lo + 1, lo + 2].filter((x) => x !== t)) : without(h, ...Array(a === KONG ? 3 : 2).fill(t));
        const after = a === KONG ? shanten(rest) : Math.min(...rest.map((x) => shanten(without(rest, x))));
        if (after < now) return a;
      }
      return PASS;
    }
    if (list.some((a) => a >= SELF && a < TING)) return SELF;
    const tiles = list.filter((a) => a < 34), low = (ts) => ts.reduce((b, t) => (useful(h, t) < useful(h, b) ? t : b));
    if (level === "easy" || level === "normal") return r < (level === "easy" ? 0.6 : 0.15) ? tiles[Math.floor(rng(s.seed, s.step + 500) * tiles.length)] : low(tiles);
    const scored = tiles.map((t) => [shanten(without(h, t)), t]), min = Math.min(...scored.map((x) => x[0])), best = scored.filter((x) => x[0] === min).map((x) => x[1]);
    if (level === "hard") return low(best);
    // 地獄：再比「摸到哪些牌能前進」的剩餘張數
    const seen = count([...h, ...s.river, ...s.sets.flatMap((m) => m.flatMap((x) => (x.k === "c" ? [x.t, x.t + 1, x.t + 2] : [x.t, x.t, x.t])))].filter((t) => t < 34));
    const wide = (t) => { const rest = without(h, t); let n = 0; for (let d = 0; d < 34; d++) { if (seen[d] >= 4 || !rest.some((x) => x === d || (d < 27 && x < 27 && Math.floor(x / 9) === Math.floor(d / 9) && Math.abs(x - d) < 3))) continue; const more = [...rest, d]; if ([...new Set(more)].some((x) => shanten(without(more, x)) < min)) n += 4 - seen[d]; } return n - useful(h, t) * 0.1; };
    return best.map((t) => [wide(t), t]).sort((a, b) => b[0] - a[0])[0][1];
  }
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  return { TING, forced, PASS, HU, PONG, KONG, CHI, SELF, name, wins, shanten, create, apply, actor, legal, auto, selfKongs, waits, preview, without,
    enc: (n) => abc[n >> 6] + abc[n & 63], act: (a) => abc[a], dec: (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]), decAct: (c) => abc.indexOf(c) };
})();
if (typeof module !== "undefined") module.exports = { MAHJONG, MahjongRules };
