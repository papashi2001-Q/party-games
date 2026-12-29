/* 1A2B 符文破譯（代號 bulls）：參數 + 純規則（不碰畫面與存檔，單人、多人共用）
   密碼是「不重複的數字」。A = 數字對、位置也對；B = 數字對、位置不對。 */
"use strict";
/* ===== 平衡參數：實測後改這裡 ===== */
const BULLS = {
  default: "normal",
  minPlayers: 2, maxPlayers: 30, // 人數上限：要和 beasts.js 的 GAMES.bulls.max、Firebase 規則的 meta.max 上限一起改
  bonusPlayers: 8,                  // 多人第 1 名的「每多 1 人加金幣」最多只算到這個人數，避免大房間金幣暴增
  /* digits 密碼位數；tries 最多猜幾次；par 幾次內破解算「神速」；limit 多人每局秒數 */
  levels: {
    easy:   { name: "簡單", digits: 3, tries: 8,  par: 5, limit: 150 },
    normal: { name: "普通", digits: 4, tries: 10, par: 7, limit: 240 },
    hard:   { name: "困難", digits: 4, tries: 8,  par: 6, limit: 240 },
    hell:   { name: "地獄", digits: 5, tries: 9,  par: 7, limit: 360 }
  },
  /* 多人「不限時」模式（meta.mode = relax）：沒有總時限、名次只比次數（同次數並列）；
     為了不讓一個放著不動的人卡住大家，每一步最多想 idleMs，超過就視為放棄 */
  idleMs: 180e3, relaxMul: 0.75, // relaxMul：不限時多人的金幣與經驗倍率（沒有速度壓力，所以略少）
  graceMs: 10e3, // 多人：自己時間到之後，再等 10 秒讓其他人的最後結果寫進來才結算
  reward: {
    /* 單人：par = 在 par 次內破解；solve = 破解；fail = 沒破解 */
    solo: { easy: { par: 10, solve: 6, fail: 2 }, normal: { par: 16, solve: 10, fail: 3 },
            hard: { par: 22, solve: 14, fail: 4 }, hell: { par: 32, solve: 20, fail: 6 } },
    soloExp: { par: 14, solve: 9, fail: 3 },
    /* 多人：第 1 名 = first + perPlayer ×（人數 − 2）；前半 upper；後半但有破解 lower；沒破解 fail */
    multi: { first: { easy: 10, normal: 14, hard: 18, hell: 24 }, perPlayer: 3,  // 第 1 名最多 24 + 3×6 = 42（加成只算到 8 人）
             upper: { easy: 7, normal: 10, hard: 13, hell: 17 }, lower: { easy: 4, normal: 5, hard: 6, hell: 8 }, fail: 2 },
    multiExp: { first: 14, upper: 9, lower: 6, fail: 3 },
    firstItem: { feed: 1 },                       // 神速或第 1 名多給的靈果飼料
    rare: { solo: "hell", multiLevel: "hell", multiMin: 4 } // 地獄神速、地獄 4 人以上第 1 名，再附一個進化碎片（仍受機率與每日上限）
  }
};

const BullsRules = {
  /* 由種子洗出不重複密碼，多人每個人的畫面算出來都一樣 */
  secret(seed, d) {
    let x = (seed >>> 0) || 1;
    const rnd = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    const a = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.slice(0, d);
  },
  randomSecret: (d) => BullsRules.secret(Math.floor(Math.random() * 2147483646) + 1, d),
  valid: (g, d) => Array.isArray(g) && g.length === d && g.every((v) => Number.isInteger(v) && v >= 0 && v <= 9) && new Set(g).size === d,
  judge(secret, guess) {
    let a = 0, b = 0;
    guess.forEach((v, i) => { if (v === secret[i]) a++; else if (secret.includes(v)) b++; });
    return { a, b };
  },
  /* 單人獎勵：solved 是否破解、g 猜了幾次 */
  rewardSolo(level, solved, g) {
    const R = BULLS.reward, L = BULLS.levels[level], k = !solved ? "fail" : g <= L.par ? "par" : "solve";
    const item = k === "par" ? Object.assign({}, R.firstItem) : {};
    if (k === "par" && level === R.rare.solo) item.shard = 1;
    return { coins: R.solo[level][k], exp: R.soloExp[k], item, result: solved ? "win" : "lose", kind: k };
  },
  /* 多人名次：entries = [{ solved, g, t }]，回傳第 idx 個人的名次（沒破解的都排在破解者後面並列）。
     byTime = true（限時）次數相同再比秒數；false（不限時）只比次數，次數相同並列 */
  rank(entries, idx, byTime = true) {
    const me = entries[idx];
    if (!me.solved) return 1 + entries.filter((e) => e.solved).length;
    return 1 + entries.filter((e) => e.solved && (e.g < me.g || (byTime && e.g === me.g && e.t < me.t))).length;
  },
  rewardMulti(level, entries, idx, relax) {
    const R = BULLS.reward, me = entries[idx], n = entries.length, rk = BullsRules.rank(entries, idx, !relax);
    const tier = !me.solved ? "fail" : rk === 1 ? "first" : rk <= Math.ceil(n / 2) ? "upper" : "lower";
    const coins = tier === "first" ? R.multi.first[level] + R.multi.perPlayer * (Math.min(n, BULLS.bonusPlayers) - 2) : tier === "fail" ? R.multi.fail : R.multi[tier][level];
    const item = tier === "first" ? Object.assign({}, R.firstItem) : {};
    if (tier === "first" && !relax && level === R.rare.multiLevel && n >= R.rare.multiMin) item.shard = 1; // 不限時不掉進化碎片
    const mul = relax ? BULLS.relaxMul : 1, scale = (v) => Math.max(1, Math.round(v * mul));
    return { coins: scale(coins), exp: scale(R.multiExp[tier]), item, result: tier === "first" ? "win" : tier === "fail" ? "lose" : "draw", tier, rank: rk };
  },
  /* 多人進度字串（每人寫自己的 pick/uid）：「局號:猜了幾次:AB」，破解再加「:用了幾秒」，沒破解加「:x」，例如 "3:5:12"、"3:6:40:87" */
  encode(round, g, r, state) { return round + ":" + g + ":" + r.a + r.b + (state === "x" ? ":x" : state > 0 ? ":" + state : ""); },
  decode(str, round, d, tries, limit) {
    const m = /^(\d+):(\d{1,2}):(\d)(\d)(?::(\d+|x))?$/.exec(String(str || ""));
    const none = { g: 0, a: 0, b: 0, solved: false, failed: false, t: 0 };
    if (!m || Number(m[1]) !== round) return none;
    const g = Number(m[2]), a = Number(m[3]), b = Number(m[4]);
    if (g > tries || a > d || a + b > d) return none; // 不合理的資料一律當作沒進度
    const solved = m[5] !== undefined && m[5] !== "x" && a === d && Number(m[5]) >= 1 && Number(m[5]) <= limit;
    return { g, a, b, solved, failed: !solved && (m[5] === "x" || g >= tries || (m[5] !== undefined && m[5] !== "x")), t: solved ? Number(m[5]) : 0 };
  }
};
