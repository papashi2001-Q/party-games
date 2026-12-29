/* 魔印翻轉大對決（代號 seal）：參數 + 純規則 + 電腦 AI（不碰畫面與存檔，單人、多人共用） */
"use strict";
/* ===== 平衡參數：實測後改這裡 ===== */
const SEAL = {
  rounds: 6,                            // 回合數 = 每人印章數（每枚印章只能用一次）
  stampSum: 13,                         // 印章 k 的正面 = k、反面 = 13 − k（正面 1～6 小號、反面 7～12 大號）
  prizes: [1, 2, 2, 3, 3, 4],           // 每回合的靈果分數（開局洗牌）；數量要等於回合數
  seasons: {                            // 每回合的季節規則（四季各至少出現一次，另外 2 回合隨機）
    spring: { icon: "🌸", name: "春", title: "高者得", desc: "沒人撞號的數字裡，最大的拿分" },
    summer: { icon: "☀️", name: "夏", title: "中庸得", desc: "沒人撞號、且最接近全場平均（四捨五入）的拿分" },
    autumn: { icon: "🍁", name: "秋", title: "低者得", desc: "沒人撞號的數字裡，最小的拿分" },
    winter: { icon: "❄️", name: "冬", title: "少數面", desc: "正面、反面人數較少的那一面，平分分數（每人至少 1 分）" }
  },
  maxPlayers: 8, minPlayers: 2,
  soloOpp: [2, 3, 5, 7], soloDefault: 3, // 單人可選的電腦對手數（總人數 = 對手數 + 1）
  default: "normal",
  /* noise 亂出機率；samples 每個選項模擬幾次；lam 機會成本（越大越捨不得把好印章用在這回合）；model 是否猜對手會偏向哪些數字 */
  levels: {
    easy:   { name: "簡單", noise: 0.6,  samples: 16,  lam: 0,    model: false },
    normal: { name: "普通", noise: 0.25, samples: 30,  lam: 0.15, model: false },
    hard:   { name: "困難", noise: 0.08, samples: 60,  lam: 0.3,  model: true },
    hell:   { name: "地獄", noise: 0,    samples: 120, lam: 0.5,  model: true }
  },
  /* 獎勵：依最終名次分三檔。first = 第 1 名（同分並列都算）；upper = 前半；lower = 後半 */
  reward: {
    solo:  { easy: { first: 8, upper: 5, lower: 3 }, normal: { first: 14, upper: 8, lower: 4 },
             hard: { first: 20, upper: 11, lower: 5 }, hell: { first: 28, upper: 15, lower: 6 } },
    multi: { first: 12, perPlayer: 3, upper: 9, lower: 4 }, // 多人第 1 名 = 12 + 3 ×（人數 − 2）；8 人 30
    exp: { first: 14, upper: 8, lower: 4 },
    firstItem: { feed: 1 },                                  // 第 1 名多給的靈果飼料
    rareFirst: { solo: "hell", multiMin: 4 }                 // 地獄第 1 名 / 4 人以上多人第 1 名，再附一個進化碎片（仍受機率與每日上限）
  },
  pickMs: 25e3,      // 多人：每回合自己 25 秒沒出，由自己的畫面代出
  forfeitMs: 30e3,   // 多人：對方離線超過 30 秒，其餘人可宣告他「離席」，剩下的回合由系統代出
  hardMs: 75e3,      // 多人：對方一直沒出（即使顯示在線）超過 75 秒也可宣告離席
  rejoinMinShare: 0.5 // 多人：被判離席後可以「歸隊」（回到畫面自動恢復操作）；整局至少要有這個比例的回合是自己親自出的，才有獎勵
};

/* 一個「選擇」= 0～11：印章編號 (code>>1)+1，面 code&1（0 正面、1 反面）；網路上用 a～l 一個字元表示 */
const SealRules = {
  stampOf: (c) => (c >> 1) + 1,
  faceOf: (c) => c & 1,
  valueOf: (c) => ((c & 1) ? SEAL.stampSum - ((c >> 1) + 1) : (c >> 1) + 1),
  codeOf: (value) => (value <= SEAL.stampSum / 2 ? (value - 1) * 2 : (SEAL.stampSum - value - 1) * 2 + 1),
  toChar: (c) => String.fromCharCode(97 + c),
  fromChar: (ch) => { const c = String(ch).charCodeAt(0) - 97; return c >= 0 && c < SEAL.rounds * 2 ? c : -1; },
  hash(a, b, c) {
    let h = (a >>> 0) ^ Math.imul(b + 1, 2654435761) ^ Math.imul(c + 7, 40503);
    h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
    return h >>> 0;
  },
  create(seed, n) { // 多人傳房間的 seed，各端洗出相同的季節與分數順序
    let x = (seed >>> 0) || 1;
    const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const keys = Object.keys(SEAL.seasons), pool = keys.slice();
    while (pool.length < SEAL.rounds) pool.push(keys[Math.floor(rnd() * keys.length)]);
    const seasons = shuffle(pool), prizes = shuffle(SEAL.prizes.slice());
    const hand = []; for (let k = 1; k <= SEAL.rounds; k++) hand.push(k);
    return { seed: seed >>> 0, n, sched: seasons.map((season, i) => ({ season, prize: prizes[i] })), round: 0, carry: 0,
      hands: Array.from({ length: n }, () => hand.slice()), score: new Array(n).fill(0), last: null, hist: [] };
  },
  over: (s) => s.round >= SEAL.rounds,
  pot: (s) => s.carry + (s.sched[s.round] ? s.sched[s.round].prize : 0),
  /* 單回合結算：回傳每個座位得幾分（可獨立測試，電腦 AI 也用它模擬） */
  resolve(season, pot, vals, faces) {
    const n = vals.length, gains = new Array(n).fill(0), seats = {};
    vals.forEach((v, i) => { (seats[v] = seats[v] || []).push(i); });
    const uniq = Object.keys(seats).map(Number).filter((v) => seats[v].length === 1);
    if (season === "winter") {
      const c1 = faces.filter((f) => f === 1).length, c0 = n - c1;
      if (c0 && c1 && c0 !== c1) {
        const f = c0 < c1 ? 0 : 1, cnt = Math.min(c0, c1), each = Math.max(1, Math.floor(pot / cnt));
        faces.forEach((x, i) => { if (x === f) gains[i] = each; });
      }
      return gains;
    }
    if (!uniq.length) return gains;
    let best;
    if (season === "spring") best = Math.max(...uniq);
    else if (season === "autumn") best = Math.min(...uniq);
    else { // summer：最接近平均；距離相同取較大的
      const target = Math.round(vals.reduce((a, b) => a + b, 0) / n);
      best = uniq.reduce((b, v) => { const dv = Math.abs(v - target), db = Math.abs(b - target); return dv < db || (dv === db && v > b) ? v : b; }, uniq[0]);
    }
    gains[seats[best][0]] = pot;
    return gains;
  },
  play(s, codes) { // codes[seat] = 選擇；任何一個不合法就回傳原狀態
    if (SealRules.over(s)) return s;
    for (let i = 0; i < s.n; i++) if (!(codes[i] >= 0 && codes[i] < SEAL.rounds * 2) || !s.hands[i].includes(SealRules.stampOf(codes[i]))) return s;
    const cur = s.sched[s.round], pot = SealRules.pot(s);
    const vals = codes.map(SealRules.valueOf), faces = codes.map(SealRules.faceOf);
    const gains = SealRules.resolve(cur.season, pot, vals, faces), total = gains.reduce((a, b) => a + b, 0);
    const score = s.score.map((v, i) => v + gains[i]);
    const last = { round: s.round, season: cur.season, pot, vals, faces, gains, carried: total === 0 };
    return { seed: s.seed, n: s.n, sched: s.sched, round: s.round + 1, carry: total === 0 ? pot : 0, score,
      hands: s.hands.map((h, i) => h.filter((k) => k !== SealRules.stampOf(codes[i]))), last, hist: s.hist.concat([last]) };
  },
  /* 離席或逾時由系統代出：只由 (種子, 座位, 回合) 決定，所有人算出來都一樣 */
  autoPick(seed, seat, round, hand) {
    const opts = []; hand.forEach((k) => { opts.push((k - 1) * 2, (k - 1) * 2 + 1); });
    return opts[SealRules.hash(seed, seat, round) % opts.length];
  },
  rank(score, seat) { return 1 + score.filter((v) => v > score[seat]).length; },
  tier(score, seat) {
    const r = SealRules.rank(score, seat), n = score.length;
    return r === 1 ? "first" : r <= Math.ceil(n / 2) ? "upper" : "lower";
  },
  /* 結算獎勵內容（呼叫 grantGameReward 前用） */
  rewardOf(tier, solo, level, n) {
    const R = SEAL.reward;
    const coins = solo ? R.solo[level][tier] : tier === "first" ? R.multi.first + R.multi.perPlayer * (n - 2) : R.multi[tier];
    const item = tier === "first" ? Object.assign({}, R.firstItem) : {};
    if (tier === "first" && (solo ? level === R.rareFirst.solo : n >= R.rareFirst.multiMin)) item.shard = 1;
    return { coins, exp: R.exp[tier], item, result: tier === "first" ? "win" : tier === "upper" ? "draw" : "lose" };
  },

  /* ===== 電腦 AI：只看公開資訊（季節、分數、自己的印章），用模擬估算期望得分，不偷看玩家出什麼 ===== */
  sampleValue(season, model) {
    let tot = 0; const w = [];
    for (let v = 1; v <= 12; v++) {
      let x = 1;
      if (model) x = season === "spring" ? Math.sqrt(v) : season === "autumn" ? Math.sqrt(13 - v) : season === "summer" ? 1 + (6 - Math.abs(v - 6.5)) / 3 : 1;
      w.push(x); tot += x;
    }
    let r = Math.random() * tot;
    for (let v = 1; v <= 12; v++) { r -= w[v - 1]; if (r <= 0) return v; }
    return 12;
  },
  expected(code, season, pot, n, L, samples) {
    let sum = 0;
    for (let t = 0; t < samples; t++) {
      const vals = [SealRules.valueOf(code)], faces = [SealRules.faceOf(code)];
      for (let j = 1; j < n; j++) { const v = SealRules.sampleValue(season, L.model); vals.push(v); faces.push(v > SEAL.stampSum / 2 ? 1 : 0); }
      sum += SealRules.resolve(season, pot, vals, faces)[0];
    }
    return sum / samples;
  },
  aiPick(s, seat, level) {
    const L = SEAL.levels[level], hand = s.hands[seat], opts = [];
    hand.forEach((k) => { opts.push((k - 1) * 2, (k - 1) * 2 + 1); });
    if (Math.random() < L.noise) return opts[Math.floor(Math.random() * opts.length)];
    const cur = s.sched[s.round], pot = SealRules.pot(s), futureCache = {};
    const future = (k) => { // 這枚印章留到之後最好能拿多少期望分
      if (futureCache[k] !== undefined) return futureCache[k];
      let best = 0;
      for (let r = s.round + 1; r < SEAL.rounds; r++) for (const f of [0, 1]) {
        best = Math.max(best, SealRules.expected((k - 1) * 2 + f, s.sched[r].season, s.sched[r].prize, s.n, L, Math.max(10, Math.floor(L.samples / 3))));
      }
      return (futureCache[k] = best);
    };
    let bestCode = opts[0], bestScore = -1e9;
    for (const c of opts) {
      const now = SealRules.expected(c, cur.season, pot, s.n, L, L.samples);
      const regret = L.lam ? L.lam * Math.max(0, future(SealRules.stampOf(c)) - now) : 0;
      const sc = now - regret + Math.random() * 0.01; // 微小隨機：分數相同時不要永遠選同一個
      if (sc > bestScore) { bestScore = sc; bestCode = c; }
    }
    return bestCode;
  }
};
