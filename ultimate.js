/* 爆爆氣球終極碼（代號 ultimate）：參數 + 純規則 + 電腦 AI（不碰畫面與存檔，單人、多人共用）
   暗藏一個數字，大家輪流猜；猜錯會縮小範圍，猜中的人「爆炸」。 */
"use strict";
/* ===== 平衡參數：實測後改這裡 ===== */
const ULT = {
  default: "normal",
  minPlayers: 2, maxPlayers: 8,        // 輪流制，人太多等太久；座位編號與同步字串也只做到 8 人
  soloOpp: [1, 3, 5, 7], soloDefault: 3, // 單人可選的電腦對手數（總人數 = 對手數 + 1）
  /* max 密碼範圍 1～max；fuse 打氣次數：猜滿幾步還沒結束，下一位就爆炸（同步字串長度限制，fuse 不要超過 24）；
     opt 電腦照「最佳策略」出招的機率，其餘亂猜 */
  levels: {
    easy:   { name: "簡單", max: 30,  fuse: 14, opt: 0 },
    normal: { name: "普通", max: 99,  fuse: 18, opt: 0.5 },
    hard:   { name: "困難", max: 300, fuse: 22, opt: 0.85 },
    hell:   { name: "地獄", max: 999, fuse: 24, opt: 1 }
  },
  turnMs: 20e3,            // 多人：輪到自己 20 秒沒猜，由自己的畫面代猜
  forfeitMs: 30e3,         // 多人：輪到的人離線超過 30 秒，其他人可宣告他離席
  hardMs: 45e3,            // 多人：輪到的人一直沒猜（即使顯示在線）超過 45 秒也可宣告離席
  rejoinMinShare: 0.5,     // 多人：被判離席後可以「歸隊」（回到畫面自動恢復操作）；自己親自猜的步數至少要佔自己所有步數的這個比例，才有獎勵
  aiThinkMs: [700, 1400],  // 單人：電腦「思考」的時間
  bonusPlayers: 8,
  reward: {
    /* 結果三種：killer 絕殺（把下一位逼到只剩 1 個數字的人）；live 生還；boom 爆炸 */
    solo: { easy: { killer: 9, live: 5, boom: 2 }, normal: { killer: 15, live: 9, boom: 3 },
            hard: { killer: 21, live: 12, boom: 4 }, hell: { killer: 30, live: 17, boom: 5 } },
    soloExp: { killer: 14, live: 8, boom: 3 },
    /* 多人：絕殺 = killer + perPlayer ×（人數 − 2，最多算到 bonusPlayers）；生還、爆炸 */
    multi: { killer: { easy: 10, normal: 14, hard: 18, hell: 24 }, perPlayer: 3,
             live: { easy: 6, normal: 9, hard: 12, hell: 16 }, boom: 2 },
    multiExp: { killer: 14, live: 9, boom: 3 },
    killerItem: { feed: 1 },
    rare: { solo: "hell", multiLevel: "hell", multiMin: 4 } // 地獄絕殺、地獄 4 人以上絕殺，再附一個進化碎片（仍受機率與每日上限）
  }
};

const UltRules = {
  hash(a, b, c) {
    let h = (a >>> 0) ^ Math.imul(b + 1, 2654435761) ^ Math.imul(c + 7, 40503);
    h = Math.imul(h ^ (h >>> 15), 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
    return h >>> 0;
  },
  /* 由種子決定密碼與起始座位，多人每個人的畫面算出來都一樣 */
  create(seed, n, level) {
    const L = ULT.levels[level];
    let x = (seed >>> 0) || 1;
    const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    const secret = 1 + Math.floor(rnd() * L.max), start = Math.floor(rnd() * n);
    return { seed: seed >>> 0, n, level, max: L.max, fuse: L.fuse, secret, start, low: 0, high: L.max + 1, turn: 0, mover: start,
      corner: -1, over: false, burster: -1, killer: -1, reason: "", log: [] };
  },
  size: (s) => s.high - s.low - 1,                       // 目前還剩幾個數字可猜（low、high 不含）
  valid: (s, g) => Number.isInteger(g) && g > s.low && g < s.high,
  /* 猜一個數字：回傳新狀態（不合法就回傳原狀態） */
  play(s, g) {
    if (s.over || !UltRules.valid(s, g)) return s;
    const seat = s.mover, n = Object.assign({}, s);
    const entry = { t: s.turn, seat, g };
    if (g === s.secret) { // 猜中：爆炸。範圍本來就只剩 1 個，是前一位把他逼到這一步 = 絕殺
      entry.res = "boom"; n.over = true; n.burster = seat; n.reason = "hit";
      n.killer = UltRules.size(s) === 1 ? s.corner : -1; n.turn = s.turn + 1; n.log = s.log.concat([entry]); return n;
    }
    if (g > s.secret) { n.high = g; entry.res = "big"; } else { n.low = g; entry.res = "small"; }
    entry.low = n.low; entry.high = n.high;
    n.turn = s.turn + 1; n.mover = (seat + 1) % s.n; n.log = s.log.concat([entry]);
    if (UltRules.size(n) === 1) n.corner = seat;
    if (n.turn >= s.fuse) { // 打氣次數用完：下一位爆炸
      n.over = true; n.burster = n.mover; n.reason = "fuse"; n.killer = UltRules.size(n) === 1 ? seat : -1;
    }
    return n;
  },
  /* 逾時或離席：由「種子 + 第幾步」決定要猜幾，所有人算出來都一樣 */
  autoGuess(seed, turn, low, high) {
    const size = high - low - 1;
    return low + 1 + (UltRules.hash(seed, turn, 77) % Math.max(1, size));
  },
  outcome: (s, seat) => (seat === s.burster ? "boom" : seat === s.killer ? "killer" : "live"),
  rewardSolo(level, kind) {
    const R = ULT.reward, item = kind === "killer" ? Object.assign({}, R.killerItem) : {};
    if (kind === "killer" && level === R.rare.solo) item.shard = 1;
    return { coins: R.solo[level][kind], exp: R.soloExp[kind], item, result: kind === "killer" ? "win" : kind === "live" ? "draw" : "lose" };
  },
  rewardMulti(level, kind, n) {
    const R = ULT.reward, M = R.multi;
    const coins = kind === "killer" ? M.killer[level] + M.perPlayer * (Math.min(n, ULT.bonusPlayers) - 2) : kind === "live" ? M.live[level] : M.boom;
    const item = kind === "killer" ? Object.assign({}, R.killerItem) : {};
    if (kind === "killer" && level === R.rare.multiLevel && n >= R.rare.multiMin) item.shard = 1;
    return { coins, exp: R.multiExp[kind], item, result: kind === "killer" ? "win" : kind === "live" ? "draw" : "lose" };
  },

  /* ===== 多人同步字串（每人只寫自己的 pick/uid） =====
     「局號:我猜過的數字(每個 2 碼 36 進位)|宣告」，宣告每筆 3 碼＝座位 1 碼 + 從第幾步起由系統代猜 2 碼。
     歸隊標記 "r" + 第幾步（2 碼），只有本人寫自己的，表示從那一步起恢復自己操作；離席期間系統代猜的位置，我的數字用 "00" 補空位（會被忽略）。
     例 "7:0k1f|203r07"。第 k 次輪到某座位時，用他的第 k 個數字。 */
  encode(round, guesses, claims, resumes) {
    const tail = claims.map(([p, t]) => p + String(t).padStart(2, "0")).join("") + (resumes || []).map((t) => "r" + String(t).padStart(2, "0")).join("");
    return round + ":" + guesses.map((g) => g.toString(36).padStart(2, "0")).join("") + (tail ? "|" + tail : "");
  },
  decode(str, round) {
    const m = /^(\d+):((?:[0-9a-z]{2})*)(?:\|((?:[0-7]\d\d|r\d\d)*))?$/.exec(String(str || ""));
    if (!m || Number(m[1]) !== round) return { guesses: [], claims: [], resumes: [] };
    const guesses = []; for (let i = 0; i < m[2].length; i += 2) guesses.push(parseInt(m[2].slice(i, i + 2), 36));
    const claims = [], resumes = [];
    for (let i = 0; m[3] && i < m[3].length; i += 3) { if (m[3][i] === "r") resumes.push(Number(m[3].slice(i + 1, i + 3))); else claims.push([Number(m[3][i]), Number(m[3].slice(i + 1, i + 3))]); }
    return { guesses, claims, resumes };
  },

  /* ===== 電腦 AI =====
     V[s][i] = 還剩 s 個數字、大家都想讓自己少爆炸時，「從現在這位算起第 i 位」最後爆炸的機率。
     每位玩家都選讓自己爆炸機率最低的猜法，用動態規劃算出來（猜 j：1/s 直接爆；(j-1)/s 範圍縮成 j-1；(s-j)/s 範圍縮成 s-j）。 */
  _dp: {},
  solve(maxS, n) {
    const key = maxS + "|" + n; if (this._dp[key]) return this._dp[key];
    const V = [new Float64Array(n)];
    for (let s = 1; s <= maxS; s++) {
      let bestJ = 1, best = 2;
      for (let j = 1; j <= s; j++) {
        const v = 1 / s + ((j - 1) / s) * V[j - 1][n - 1] + ((s - j) / s) * V[s - j][n - 1];
        if (v < best - 1e-12) { best = v; bestJ = j; }
      }
      const vec = new Float64Array(n);
      for (let i = 0; i < n; i++) {
        const prev = (i - 1 + n) % n;
        vec[i] = (i === 0 ? 1 / s : 0) + ((bestJ - 1) / s) * V[bestJ - 1][prev] + ((s - bestJ) / s) * V[s - bestJ][prev];
      }
      V.push(vec);
    }
    return (this._dp[key] = V);
  },
  aiGuess(s, level) {
    const size = UltRules.size(s), L = ULT.levels[level];
    if (size === 1) return s.low + 1;
    if (Math.random() >= L.opt) return s.low + 1 + Math.floor(Math.random() * size);
    const V = UltRules.solve(L.max, s.n), cand = []; let best = 2;
    for (let j = 1; j <= size; j++) {
      const v = 1 / size + ((j - 1) / size) * V[j - 1][s.n - 1] + ((size - j) / size) * V[size - j][s.n - 1];
      if (v < best - 1e-9) { best = v; cand.length = 0; cand.push(j); } else if (Math.abs(v - best) <= 1e-9) cand.push(j);
    }
    return s.low + cand[Math.floor(Math.random() * cand.length)];
  }
};
