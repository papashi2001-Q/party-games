/* ===== common.js (1/6) 共用工具 + Store v2 ===== */
"use strict";
if (typeof SHOP === "undefined") throw new Error("請先載入 beasts.js（要放在 common.js 前面）");

const SAVE_KEY = "pg_save_v2", OLD_KEY = "pg_save_v1", SAVE_VERSION = 2;
const SAVE_SALT = "isle-party-v2", OLD_SALT = "pg-party-8bit";
/* 全站共用工具（後面幾批不要再重複宣告） */
const clampInt = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(n) || 0)));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const dayStr = (ms) => { const d = new Date(ms); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

/* 一隻新神獸的存檔資料（靈蛋放入島上時建立；stage 1 = 蛋殼期） */
function newBeastData(now = Date.now()) {
  return { owned: true, stage: 1, hunger: 80, mood: 80, dirty: 0, bond: 0, exp: 0, care: 0,
    stageSince: now, lastTick: now, acc: { h: 0, m: 0, d: 0 }, trained: { atk: 0, def: 0, spd: 0 },
    skills: [], train: { day: "", atk: 0, def: 0, spd: 0, pat: 0 }, lastPat: 0,
    history: [{ stage: 1, at: now, type: "egg" }], wins: 0, losses: 0 };
}
const freshLimits = (day) => ({ day, coinsToday: 0, expToday: 0, rareToday: 0, arenaToday: 0, ultBuyToday: 0, feedToday: 0 });

/* ===== Store：localStorage 讀寫、校驗、v1 遷移 ===== */
const Store = (() => {
  let data = null;
  const subs = [];
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const sign = (o, salt = SAVE_SALT) => { const c = Object.assign({}, o); delete c.sig; return hash(salt + JSON.stringify(c)); };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  // 「今天」取現在與曾經見過的最大時間較晚者：把手機時間往回調也無法重領簽到
  const today = () => dayStr(Math.max(Date.now(), data && data.daily ? data.daily.maxSeen || 0 : 0));

  const fresh = () => {
    const bag = {}; Object.keys(SHOP).forEach((k) => { bag[k] = 0; });
    Object.assign(bag, { feed: 3, brush: 1, egg: 1, shard: 1 }); // 新手禮：1 顆靈蛋 + 1 個碎片（孵化用）
    return { v: SAVE_VERSION, profile: { id: uuid(), nick: "旅人", avatar: 1, customAvatar: "", createdAt: Date.now() },
      wallet: { coins: 0, totalEarned: 0 }, bag, activeId: null, beasts: {}, dex: {},
      pity: { A: 0, B: 0, C: 0, D: 0, ult: 0 }, arena: { wins: 0, losses: 0, streak: 0 },
      daily: { count: 0, last: "", maxSeen: Date.now() }, limits: freshLimits(dayStr(Date.now())),
      lastReward: { sig: "", at: 0 }, sig: "" };
  };
  // 舊存檔缺少的欄位補預設值；日後再改版本也從這裡遷移
  const fill = (t, d) => { for (const k in d) { if (t[k] === undefined) t[k] = d[k];
    else if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k]) && t[k] && typeof t[k] === "object") fill(t[k], d[k]); } return t; };
  const migrate = (o) => {
    fill(o, fresh()); o.v = SAVE_VERSION;
    for (const id in o.beasts) fill(o.beasts[id], newBeastData());
    o.wallet.coins = clampInt(o.wallet.coins, 0, 1e9);
    return o;
  };
  const backup = (raw) => { try { localStorage.setItem(SAVE_KEY + "_bad", raw); } catch (e) {} };

  /* 魔界電子雞時代的 v1 存檔：保留暱稱、金幣、道具；舊電子雞無法對應 12 神獸，改送靈蛋 */
  function fromV1() {
    try {
      const raw = localStorage.getItem(OLD_KEY); if (!raw) return null;
      const o = JSON.parse(raw); if (o.sig !== sign(o, OLD_SALT)) return null; // 被手改過的舊檔不遷移
      const d = fresh(), b = o.bag || {};
      d.profile.id = o.profile.id || d.profile.id;
      d.profile.nick = String(o.profile.nick || "旅人").replace(/[<>]/g, "").slice(0, 8) || "旅人";
      d.wallet.coins = clampInt(o.wallet.coins, 0, 1e9); d.wallet.totalEarned = clampInt(o.wallet.totalEarned, 0, 1e12);
      d.bag.feed = clampInt(b.feed, 0, 999); d.bag.brush = clampInt(b.brush, 0, 999);
      d.bag.shard = clampInt(b.evoShard, 0, 999) + 1; d.bag.stone = clampInt(b.evoStone, 0, 999);
      if (o.lastReward) d.lastReward = o.lastReward;
      return d;
    } catch (e) { return null; }
  }

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) {}
    if (raw) { try { const o = JSON.parse(raw); if (o.sig === sign(o)) data = migrate(o); else backup(raw); } catch (e) { backup(raw); } }
    if (!data) data = fromV1() || fresh();
    if (data.limits.day !== today()) data.limits = freshLimits(today());
    if (data.activeId && !data.beasts[data.activeId]) data.activeId = null;
    if (!data.activeId) data.activeId = Object.keys(data.beasts)[0] || null;
    save();
    return data;
  }
  function save() { data.daily.maxSeen = Math.max(data.daily.maxSeen || 0, Date.now()); data.sig = sign(data); try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {} }
  function commit(fn) { fn(data); save(); subs.forEach((f) => { try { f(data); } catch (e) {} }); return data; }

  // 多分頁同步：別的分頁改了存檔，這裡重新讀取（不寫回，避免互相觸發）
  window.addEventListener("storage", (e) => {
    if (e.key !== SAVE_KEY || !e.newValue) return;
    try { const o = JSON.parse(e.newValue); if (o.sig === sign(o)) { data = migrate(o); subs.forEach((f) => f(data)); } } catch (err) {}
  });

  /* 雲端存檔用：snapshot 取出目前存檔的文字；replaceRaw 用雲端抓回來的文字整份取代（簽章不對就拒絕，回傳 false） */
  const snapshot = () => JSON.stringify(data || load());
  function exportCloud() { // 雲端版：去掉只存在這台裝置的自訂頭像（圖檔太大），重新簽章後輸出
    const o = JSON.parse(JSON.stringify(data || load())); o.profile.customAvatar = ""; o.sig = sign(o); return JSON.stringify(o);
  }
  function replaceRaw(raw) {
    try {
      const o = JSON.parse(raw);
      if (!o || o.sig !== sign(o)) return false;
      const keepAvatar = data && data.profile ? data.profile.customAvatar : ""; // 自訂頭像留在這台裝置
      data = migrate(o);
      if (!data.profile.customAvatar && keepAvatar) data.profile.customAvatar = keepAvatar;
      if (data.limits.day !== today()) data.limits = freshLimits(today());
      if (data.activeId && !data.beasts[data.activeId]) data.activeId = null;
      if (!data.activeId) data.activeId = Object.keys(data.beasts)[0] || null;
      save(); subs.forEach((f) => { try { f(data); } catch (e) {} });
      return true;
    } catch (e) { return false; }
  }
  const wipe = () => { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} data = null; };
  return { get: () => data || load(), commit, save, today, uuid, onChange: (fn) => subs.push(fn), snapshot, exportCloud, replaceRaw, wipe, verify: (raw) => { try { const o = JSON.parse(raw); return !!o && o.sig === sign(o); } catch (e) { return false; } } };
})();
/* ===== common.js (2/6) AntiAbuse + Economy ===== */
const RARE_ITEMS = ["shard", "stone"];                                      // 稀有道具：機率 + 每日上限
const GRANT_COMMON = ["feed", "brush", "bookA", "bookB", "bookC", "bookD"]; // 遊戲結算可發的一般道具（靈蛋、高階書只能用買的）
const BOOK_IDS = ["bookA", "bookB", "bookC", "bookD"];
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const rulesOf = (game) => Object.assign({}, ANTI_ABUSE, ANTI_ABUSE.perGame[game] || {}); // 通用門檻 + 該遊戲覆寫

/* ===== AntiAbuse：判斷這一局能拿「完整 / 部分 / 不發」獎勵 ===== */
const AntiAbuse = {
  evaluate(ps, mode, last, now, game) {
    const th = rulesOf(game), steps = Number(ps.steps) || 0, seconds = Number(ps.seconds) || 0, reasons = [];
    if (steps < 1 || seconds < 3) return { tier: "none", factor: 0, reasons: ["no-play"] };
    if (steps < th.minSteps || seconds < th.minSeconds) return { tier: "partial", factor: 0, reasons: ["too-short"] };
    let factor = 1;
    if (now - (last.at || 0) < th.rapidRestartMs) { factor *= th.rapidFactor; reasons.push("rapid-restart"); }
    if (mode === "multi" && typeof ps.contribution === "number" && ps.contribution < th.minContribution) {
      factor *= 0.5; reasons.push("low-contribution");
    }
    return { tier: "full", factor, reasons };
  }
};

/* ===== Economy：金幣 / 背包 / 經驗 / 簽到的唯一寫入口 ===== */
const Economy = (() => {
  // 每次寫入前先檢查日期：跨日自動歸零每日上限
  const commit = (fn) => Store.commit((d) => { if (d.limits.day !== Store.today()) d.limits = freshLimits(Store.today()); fn(d); });
  const activeOf = (d) => (d.activeId && d.beasts[d.activeId]) || null;

  // 在 data 上替前台神獸加經驗：沒有前台、數值過低、或達每日上限就不加
  const applyExp = (d, n) => {
    const b = activeOf(d); if (!b) return 0;
    if (b.hunger < PET_DECAY.lowLine || b.mood < PET_DECAY.lowLine) return 0;
    const add = Math.min(clampInt(n, 0, 10000), ANTI_ABUSE.dailyExp - d.limits.expToday);
    if (add <= 0) return 0;
    b.exp += add; d.limits.expToday += add;
    return add;
  };

  return {
    coins: () => Store.get().wallet.coins,
    count: (id) => Store.get().bag[id] || 0,
    addExp(n) { let r = 0; commit((d) => { r = applyExp(d, n); }); return r; }, // 給養成互動、特訓使用
    spendCoins(n) {
      n = clampInt(n, 0, 1e9);
      if (Store.get().wallet.coins < n) return false;
      commit((d) => { d.wallet.coins -= n; });
      return true;
    },
    useItem(id, n = 1) {
      if (this.count(id) < n) return false;
      commit((d) => { d.bag[id] -= n; });
      return true;
    },

    /* 購買：回傳 { ok, msg }，畫面直接用 msg 當提示 */
    buy(id, qty = 1) {
      const it = SHOP[id], d = Store.get(); qty = clampInt(qty, 1, 99);
      if (!it) return { ok: false, msg: "沒有這個商品" };
      if (it.special === "egg") { // 靈蛋：已擁有的神獸 + 背包裡的蛋 ≥ 12 就不再販售
        qty = 1;
        if (Object.keys(d.beasts).length + (d.bag.egg || 0) >= BEASTS.length) return { ok: false, msg: "12 隻神獸都蒐集齊了！" };
      }
      if (it.daily) { // 每日限購（目前只有高階書）
        const used = d.limits.day === Store.today() ? d.limits.ultBuyToday : 0;
        qty = Math.min(qty, it.daily - used);
        if (qty <= 0) return { ok: false, msg: "今天的限購數量已買完，明天再來" };
      }
      const cost = it.price * qty;
      if (d.wallet.coins < cost) return { ok: false, msg: "金幣不足，去玩遊戲賺一點吧" };
      commit((x) => { x.wallet.coins -= cost; x.bag[id] = (x.bag[id] || 0) + qty; if (it.daily) x.limits.ultBuyToday += qty; });
      return { ok: true, msg: "買到了 " + it.emoji + it.name + (qty > 1 ? " ×" + qty : "") };
    },

    /* 每日簽到：累積制，漏簽不歸零；7 次一輪，第 7 次附隨機初階書 */
    dailyInfo() {
      const d = Store.get(), i = d.daily.count % DAILY.length;
      return { claimed: d.daily.last === Store.today(), next: i, count: d.daily.count, reward: DAILY[i] };
    },
    claimDaily() {
      const info = this.dailyInfo();
      if (info.claimed) return { ok: false, msg: "今天已經簽到過了" };
      const r = info.reward, got = { coins: r.coins, feed: r.feed || 0, brush: r.brush || 0, book: null };
      if (r.randBook) got.book = pickOne(BOOK_IDS);
      commit((d) => {
        d.daily.count++; d.daily.last = Store.today();
        d.wallet.coins += got.coins; d.wallet.totalEarned += got.coins; // 簽到金幣不占每日遊戲上限
        d.bag.feed += got.feed; d.bag.brush += got.brush;
        if (got.book) d.bag[got.book] += 1;
      });
      return { ok: true, day: info.next + 1, reward: got, msg: "簽到成功！第 " + (info.next + 1) + " 天" };
    },

    /* 唯一發獎入口：各遊戲結算只呼叫這裡 */
    grant(o) {
      o = o || {};
      const out = { granted: { coins: 0, exp: 0, item: {} }, tier: "none", reason: "" };
      if (!GAMES[o.game]) { out.reason = "unknown-game"; return out; }
      const ps = o.playStats || {}, now = Date.now(), th = rulesOf(o.game);
      const mode = o.game === "arena" || (ps.roomPlayers || 1) > 1 ? "multi" : "solo";
      const sig = [o.game, ps.startedAt, ps.endedAt].join("|"); // 同一局只能領一次
      commit((d) => {
        if (d.lastReward.sig === sig) { out.reason = "duplicate"; return; }
        const last = d.lastReward; d.lastReward = { sig, at: now };
        if (o.game === "arena" && d.limits.arenaToday >= th.arenaRewardsPerDay) { out.reason = "arena-cap"; return; }
        const ev = AntiAbuse.evaluate(ps, mode, last, now, o.game);
        out.tier = ev.tier; out.reason = ev.reasons.join(",");
        if (ev.tier === "none") return;
        if (o.game === "arena") d.limits.arenaToday++;
        const b = activeOf(d); if (b) b.hunger = Math.max(0, b.hunger - PET_DECAY.perGameHunger); // 每局消耗前台神獸飽食
        const give = (k, q) => { d.bag[k] = (d.bag[k] || 0) + q; out.granted.item[k] = (out.granted.item[k] || 0) + q; };
        let c = 0;
        if (ev.tier === "partial") {
          const [lo, hi] = th.consolation;
          c = lo + Math.floor(Math.random() * (hi - lo + 1));
        } else {
          c = Math.round(clampInt(o.coins, 0, th.maxCoinsPerGame) * ev.factor);
          out.granted.exp = applyExp(d, Math.round((Number(o.exp) || 0) * ev.factor));
          for (const k in (o.item || {})) {
            if (RARE_ITEMS.includes(k)) { // 稀有：完整獎勵、無減免、每日上限、機率
              if (ev.factor < 1 || d.limits.rareToday >= th.dailyRare || Math.random() > th.rareChance) continue;
              d.limits.rareToday++; give(k, 1);
            } else if (GRANT_COMMON.includes(k)) {
              let q = clampInt(o.item[k], 1, 3);
              if (k === "feed") { // 遊戲送的飼料有每日上限
                q = Math.min(q, Math.max(0, th.dailyFeed - (d.limits.feedToday || 0)));
                d.limits.feedToday = (d.limits.feedToday || 0) + q;
              }
              if (q > 0) give(k, q);
            }
          }
          if (!o.noBook && ps.result === "win" && ev.factor === 1 && Math.random() < th.bookDropChance) give(pickOne(BOOK_IDS), 1); // 贏了有機會掉初階書
        }
        c = Math.min(c, Math.max(0, th.dailyCoins[mode] - d.limits.coinsToday)); // 每日金幣上限
        d.limits.coinsToday += c; d.wallet.coins += c; d.wallet.totalEarned += c;
        out.granted.coins = c;
      });
      return out;
    }
  };
})();

// 各小遊戲只呼叫這支，不要自己改金幣或背包
const grantGameReward = (opts) => Economy.grant(opts);

/* ===== 結算文字（各遊戲共用）：把 grantGameReward 的結果變成幾行字，沒拿到金幣或經驗時會說明原因 ===== */
const RewardText = {
  REASON: { "too-short": "太快結束了（操作太少或時間太短），只給安慰金，沒有經驗", "rapid-restart": "短時間內重複開局，獎勵減半", "low-contribution": "這局貢獻較少，獎勵減半" },
  expWhy() { // 完整獎勵卻沒有經驗時，找出真正的原因
    const d = Store.get(), b = d.activeId && d.beasts[d.activeId], low = PET_DECAY.lowLine;
    if (!b) return "你還沒有出戰的靈獸（經驗只會給出戰中的靈獸）";
    if (b.hunger < low) return "靈獸太餓了（飽食度要 " + low + " 以上才拿得到經驗，先去餵食吧）";
    if (b.mood < low) return "靈獸心情太低了（心情值要 " + low + " 以上才拿得到經驗，先去陪牠吧）";
    return "今天的經驗已達上限（" + ANTI_ABUSE.dailyExp + "）";
  },
  lines(r) {
    if (r.reason === "duplicate") return ["這一局的獎勵已經領過了"];
    if (r.tier === "none") return ["這局沒有實際操作，沒有獎勵"];
    const g = r.granted, items = Object.keys(g.item).map((k) => SHOP[k].emoji + SHOP[k].name + " ×" + g.item[k]);
    const out = ["🪙 +" + g.coins + "　⭐ +" + g.exp + " EXP" + (items.length ? "　" + items.join("　") : "")];
    String(r.reason || "").split(",").filter(Boolean).forEach((k) => { if (RewardText.REASON[k]) out.push("⚠ " + RewardText.REASON[k]); });
    if (r.tier === "full" && g.coins === 0) out.push("⚠ 今天的金幣已達上限");
    if (r.tier === "full" && g.exp === 0) out.push("⚠ 沒有獲得經驗：" + RewardText.expWhy());
    return out;
  },
  text(r) { return RewardText.lines(r).join("\n"); }
};
/* ===== common.js (3/6) Beasts：衰減 / 照顧 / 進化 / 數值 ===== */
const Beasts = (() => {
  const clamp = (n) => Math.max(0, Math.min(100, n));
  const data = () => Store.get();
  const get = (id) => data().beasts[id || data().activeId] || null; // 沒帶 id 就是前台神獸
  const nowFix = (b) => { b.lastTick = Date.now(); b.acc = { h: 0, m: 0, d: 0 }; };

  /* 時間衰減：只有前台神獸會衰減，離線最多折算 8 小時；餘數存在 acc，頻繁呼叫也不會漏扣 */
  function tick(now = Date.now(), force = false) {
    const b = get(); if (!b) return;
    if (!force && now - b.lastTick < 5000) return;
    Store.commit((d) => {
      const p = d.beasts[d.activeId], D = PET_DECAY;
      const dt = Math.min(Math.max(0, now - p.lastTick), D.offlineCapMs);
      p.lastTick = now; p.acc.h += dt; p.acc.m += dt; p.acc.d += dt;
      const hs = Math.floor(p.acc.h / D.hungerEveryMs); p.acc.h -= hs * D.hungerEveryMs;
      const ms = Math.floor(p.acc.m / D.moodEveryMs);   p.acc.m -= ms * D.moodEveryMs;
      const ds = Math.floor(p.acc.d / D.dirtyEveryMs);  p.acc.d -= ds * D.dirtyEveryMs;
      p.hunger = clamp(p.hunger - hs * D.hungerAmt);
      p.mood = clamp(p.mood - ms * D.moodAmt * (p.dirty >= 70 ? 2 : 1)); // 太髒心情掉更快
      p.dirty = clamp(p.dirty + ds * D.dirtyAmt);
    });
  }

  /* 切換前台：先結算舊的，新的從現在起算（休息中的神獸不會衰減） */
  function setActive(id) {
    if (!get(id)) return { ok: false, msg: "還沒擁有這隻神獸" };
    if (data().activeId === id) return { ok: true, msg: "已經是前台了" };
    tick(Date.now(), true);
    Store.commit((d) => { d.activeId = id; nowFix(d.beasts[id]); });
    return { ok: true, msg: "換成「" + BEAST_MAP[id].name + "」出場！" };
  }

  /* 照顧互動：回傳 { ok, msg, exp }，畫面直接顯示 msg */
  function feed() {
    const b = get(); if (!b) return { ok: false, msg: "還沒有神獸" };
    if (b.hunger >= 95) return { ok: false, msg: "已經吃飽了～" };
    if (!Economy.useItem("feed")) return { ok: false, msg: "沒有飼料了，去商店買吧" };
    const exp = Economy.addExp(5);
    Store.commit((d) => { const p = d.beasts[d.activeId]; p.hunger = clamp(p.hunger + 20); p.care += 1; });
    return { ok: true, msg: "好好吃！", exp };
  }
  function pat() {
    const b = get(); if (!b) return { ok: false, msg: "還沒有神獸" };
    const now = Date.now(), left = 60e3 - (now - (b.lastPat || 0));
    if (left > 0) return { ok: false, msg: "再等 " + Math.ceil(left / 1000) + " 秒～" };
    const exp = Economy.addExp(3);
    Store.commit((d) => { const p = d.beasts[d.activeId]; p.lastPat = now; p.mood = clamp(p.mood + TRAIN.patMood); p.bond = clamp(p.bond + TRAIN.patBond); p.care += 1; });
    return { ok: true, msg: "好舒服 💗", exp };
  }
  function clean() {
    const b = get(); if (!b) return { ok: false, msg: "還沒有神獸" };
    if (b.dirty < 10) return { ok: false, msg: "很乾淨，不用洗～" };
    if (!Economy.useItem("brush")) return { ok: false, msg: "沒有清潔刷了，去商店買吧" };
    const exp = Economy.addExp(2);
    Store.commit((d) => { const p = d.beasts[d.activeId]; p.dirty = 0; p.mood = clamp(p.mood + 5); p.care += 2; });
    return { ok: true, msg: "洗香香 🧼", exp };
  }

  /* 進化條件：回傳 { ok, list }，每項含 label / cur / need / ok，畫面可直接畫成進度；究極完全體回傳 null */
  function requirements(id) {
    const b = get(id); if (!b || !EVOLVE[b.stage]) return null;
    const ev = EVOLVE[b.stage], bag = data().bag, list = [];
    list.push({ label: "停留時間", cur: Math.min(Date.now() - b.stageSince, ev.stayMs), need: ev.stayMs, time: true });
    list.push({ label: "經驗值", cur: b.exp, need: ev.exp });
    if (ev.care) list.push({ label: "照顧分", cur: b.care, need: ev.care });
    if (ev.avg) list.push({ label: "心情/飽食平均", cur: Math.round((b.hunger + b.mood) / 2), need: ev.avg });
    for (const k in ev.items) list.push({ label: SHOP[k].name, cur: bag[k] || 0, need: ev.items[k], item: k });
    list.forEach((r) => { r.ok = r.cur >= r.need; });
    return { ok: list.every((r) => r.ok), list };
  }
  function evolve(id) {
    id = id || data().activeId;
    const req = requirements(id); if (!req || !req.ok) return { ok: false, msg: "進化條件還沒達成" };
    const from = get(id).stage, ev = EVOLVE[from];
    Store.commit((d) => {
      for (const k in ev.items) d.bag[k] -= ev.items[k];
      const p = d.beasts[id], now = Date.now();
      p.stage = from + 1; p.exp = 0; p.stageSince = now;
      p.history.push({ stage: p.stage, at: now, type: from === 1 ? "hatch" : "evolve" });
      const dx = d.dex[id] || (d.dex[id] = { stages: [] });
      if (!dx.stages.includes(p.stage)) dx.stages.push(p.stage);
    });
    const name = BEAST_MAP[id].stages[from];
    return { ok: true, id, stage: from + 1, msg: (from === 1 ? "孵化成功！是「" : "進化成「") + name + "」！" };
  }

  /* 數值：幼年基礎 × 階段倍率 + 特訓加成（各自有階段上限）。stage 可傳入「校正後階段」供擂台使用 */
  function stats(id, stage) {
    const b = get(id), base = BEAST_MAP[id || b.id || data().activeId].base;
    stage = Math.min(stage || b.stage, b.stage);
    const m = STAGE_MUL[stage], cap = TRAIN_CAP[stage], t = b.trained;
    return { hp: Math.round(base.hp * m), atk: Math.round(base.atk * m) + Math.min(t.atk, cap),
      def: Math.round(base.def * m) + Math.min(t.def, cap), spd: Math.round(base.spd * m) + Math.min(t.spd, cap) };
  }
  const slotsOf = (stage) => SKILL_SLOTS[stage] || 0;
  // 佔位外觀：蛋殼 🥚、幼年純 Emoji、成長 ✨、究極 👑（黑白無常究極為 🖤🤍）
  function emojiOf(id, stage) {
    const d = BEAST_MAP[id]; if (!d) return "❓";
    return stage <= 1 ? "🥚" : stage === 2 ? d.emoji : stage === 3 ? d.emoji + "✨" : (d.emoji4 || d.emoji) + "👑";
  }

  return { get, tick, setActive, feed, pat, clean, requirements, evolve, stats, slotsOf, emojiOf, clamp, nowFix,
    owned: () => Object.keys(data().beasts).sort(),
    active: () => get(),
    isLow: (id) => { const b = get(id); return !!b && (b.hunger < PET_DECAY.lowLine || b.mood < PET_DECAY.lowLine); },
    nameOf: (id, stage) => BEAST_MAP[id].stages[(stage || get(id).stage) - 1] };
})();
/* ===== common.js (4/6) Beasts 續：孵化 / 特訓 / 技能書 / 裝備 / 快照 ===== */
const TRAIN_KINDS = ["atk", "def", "spd"];

/* 純函式數值計算：不碰存檔，擂台雙方手機用同樣輸入一定得到同樣結果 */
function calcStats(id, stage, trained) {
  const base = BEAST_MAP[id].base, m = STAGE_MUL[stage], cap = TRAIN_CAP[stage], t = trained || {};
  return { hp: Math.round(base.hp * m), atk: Math.round(base.atk * m) + Math.min(t.atk || 0, cap),
    def: Math.round(base.def * m) + Math.min(t.def || 0, cap), spd: Math.round(base.spd * m) + Math.min(t.spd || 0, cap) };
}
/* 出戰快照：只有一小段字串 "05|3|4|2|6|A1,C2"（神獸|階段|特訓攻|防|速|技能），這是唯一會上傳 Firebase 的神獸資料 */
function makeSnapshot(id) {
  const b = Store.get().beasts[id];
  if (!b || b.stage < 2 || !b.skills.length) return null;
  return [id, b.stage, b.trained.atk, b.trained.def, b.trained.spd, b.skills.join(",")].join("|");
}
function parseSnapshot(str) { // 收到對手的字串一律重新驗證，不信任格式與數值
  const p = String(str || "").split("|");
  if (p.length !== 6 || !BEAST_MAP[p[0]]) return null;
  const stage = clampInt(p[1], 0, 4); if (stage < 2) return null;
  const cap = TRAIN_CAP[stage], sk = [...new Set(p[5].split(","))].filter((x) => SKILLS[x]).slice(0, SKILL_SLOTS[stage]);
  if (!sk.length) return null;
  return { id: p[0], stage, trained: { atk: clampInt(p[2], 0, cap), def: clampInt(p[3], 0, cap), spd: clampInt(p[4], 0, cap) }, skills: sk };
}

Object.assign(Beasts, (() => {
  const B = Beasts, clamp = B.clamp;
  const dayReset = (p) => { const day = Store.today(); if (p.train.day !== day) p.train = { day, atk: 0, def: 0, spd: 0, pat: 0 }; };

  /* 孵化靈蛋：優先孵出「還沒擁有」的神獸；第一隻自動成為前台 */
  function openEgg() {
    const d = Store.get(), left = BEASTS.filter((b) => !d.beasts[b.id]);
    if ((d.bag.egg || 0) < 1) return { ok: false, msg: "沒有靈蛋了，去商店買吧" };
    if (!left.length) return { ok: false, msg: "12 隻神獸都蒐集齊了！" };
    const pick = pickOne(left);
    Store.commit((x) => { x.bag.egg -= 1; x.beasts[pick.id] = newBeastData(); x.dex[pick.id] = { stages: [1] }; if (!x.activeId) x.activeId = pick.id; });
    return { ok: true, id: pick.id, msg: "靈蛋裡有動靜…是「" + pick.stages[0] + "」！" };
  }

  /* 特訓結算：小遊戲結束後傳入 kind（atk/def/spd）與成績 0 普通 / 1 良好 / 2 完美 */
  function trainDone(kind, tierIdx) {
    const b = B.get(); if (!b) return { ok: false, msg: "還沒有神獸" };
    if (b.stage < 2 || !TRAIN_KINDS.includes(kind)) return { ok: false, msg: "蛋殼期還不能特訓，先孵化吧" };
    const T = TRAIN.tiers[clampInt(tierIdx, 0, 2)], cap = TRAIN_CAP[b.stage];
    const res = { ok: true, tier: T.name, gain: 0, exp: 0, effective: false, msg: "" };
    const low = b.hunger < TRAIN.minNeed || b.mood < TRAIN.minNeed;
    Store.commit((d) => {
      const p = d.beasts[d.activeId]; dayReset(p);
      p.hunger = clamp(p.hunger - TRAIN.hungerCost);
      if (low || p.train[kind] >= TRAIN.dailyEffective) return;
      p.train[kind]++; p.care += 1; res.effective = true;
      const g = Math.min(T.gain, cap - p.trained[kind]);
      if (g > 0) { p.trained[kind] += g; res.gain = g; }
    });
    if (res.effective) res.exp = Economy.addExp(T.exp);
    res.msg = low ? "太餓或心情太差，沒有訓練效果…" : !res.effective ? "今天這項特訓的有效次數用完了"
      : res.gain > 0 ? T.name + "！+" + res.gain : "已達這個階段的上限，進化後可以再提升";
    return res;
  }

  /* 摸頭猜心結算：猜對大幅加心情與親密度；每天前 4 次有效 */
  function guessDone(correct) {
    const b = B.get(); if (!b) return { ok: false, msg: "還沒有神獸" };
    const R = correct ? TRAIN.guessRight : TRAIN.guessWrong, res = { ok: true, effective: false, exp: 0, msg: "" };
    Store.commit((d) => {
      const p = d.beasts[d.activeId]; dayReset(p);
      p.mood = clamp(p.mood + R.mood);
      if (!correct || p.train.pat >= TRAIN.dailyEffective) return;
      p.train.pat++; p.bond = clamp(p.bond + R.bond); p.care += 1; res.effective = true;
    });
    if (res.effective) res.exp = Economy.addExp(3);
    res.msg = correct ? "猜對了！好開心 💗" : "不是這個…但還是有被摸到～";
    return res;
  }

  /* 技能書成功率：基礎 + 擅長系 + 心情 + 親密度 + 連敗保底 */
  function bookRate(bookId) {
    const d = Store.get(), b = B.get(), id = d.activeId, ult = bookId === "bookUlt", C = ult ? BOOK.ult : BOOK.basic;
    const key = ult ? "ult" : SHOP[bookId].aff;
    let rate = C.base + Math.min((d.pity[key] || 0) * C.pity, C.pityMax);
    if (!ult && b) {
      if (BEAST_MAP[id].aff === key) rate += C.aff;
      if (b.mood >= C.moodLine) rate += C.mood;
      if (b.bond >= C.bondLine) rate += C.bond;
    }
    return { rate, key, pity: d.pity[key] || 0 };
  }

  /* 使用技能書：書一用就消耗；成功時新技能暫存在 pending，要由 equip() 決定放哪格或 discard() 放棄 */
  function learn(bookId) {
    const d = Store.get(), b = B.get(), id = d.activeId, ult = bookId === "bookUlt";
    if (!b) return { ok: false, msg: "還沒有神獸" };
    if (!(bookId in SHOP) || !(ult || SHOP[bookId].aff)) return { ok: false, msg: "這不是技能書" };
    if (b.pending) return { ok: false, msg: "還有一個新技能等你決定" };
    if (b.stage < (ult ? 4 : 2)) return { ok: false, msg: ult ? "高階技能書要究極完全體才能用" : "蛋殼期還不能學技能" };
    if ((d.bag[bookId] || 0) < 1) return { ok: false, msg: "沒有這本技能書" };
    const pool = (ult ? NATIVE_POOL : SKILL_POOL[SHOP[bookId].aff]).filter((s) => !b.skills.includes(s));
    if (!pool.length) return { ok: false, msg: "這一類的技能你都學過了" };
    const R = bookRate(bookId), won = Math.random() * 100 < R.rate; let sid = null;
    if (won) {
      const w = pool.map((s) => (ult ? (SKILLS[s].owner === id ? BOOK.ult.wNative : BOOK.ult.wOther) : 1));
      let r = Math.random() * w.reduce((a, c) => a + c, 0), i = 0;
      while (i < pool.length - 1 && (r -= w[i]) >= 0) i++;
      sid = pool[i];
    }
    Store.commit((x) => { x.bag[bookId] -= 1; x.pity[R.key] = won ? 0 : (x.pity[R.key] || 0) + 1; if (won) x.beasts[x.activeId].pending = sid; });
    const exp = won ? 0 : Economy.addExp(BOOK.basic.failExp);
    return { ok: true, success: won, rate: R.rate, skillId: sid, own: !!sid && SKILLS[sid].owner === id, exp,
      msg: won ? "學會了新技能！" : "失敗了…（下次成功率更高）" };
  }

  /* 決定新技能：slot 為要覆蓋的格子索引；技能格還有空位時可省略直接加入 */
  function equip(slot) {
    const b = B.get(); if (!b || !b.pending) return { ok: false, msg: "沒有待決定的新技能" };
    const max = B.slotsOf(b.stage), add = slot === undefined || slot === null || slot < 0;
    if (add && b.skills.length >= max) return { ok: false, msg: "技能格已滿，請選一格覆蓋" };
    if (!add && slot >= b.skills.length) return { ok: false, msg: "沒有這一格" };
    let old = null;
    Store.commit((d) => { const p = d.beasts[d.activeId]; if (add) p.skills.push(p.pending); else { old = p.skills[slot]; p.skills[slot] = p.pending; } p.pending = null; });
    return { ok: true, replaced: old, msg: add ? "技能已加入！" : "已覆蓋舊技能" };
  }
  const discard = () => { Store.commit((d) => { const p = d.beasts[d.activeId]; if (p) p.pending = null; }); return { ok: true, msg: "放棄了新技能" }; };
  function moveSkill(from, to) { // 調整順序：擂台階段校正時只會使用前 N 格
    const b = B.get(); if (!b || !b.skills[from] || !b.skills[to]) return false;
    Store.commit((d) => { const s = d.beasts[d.activeId].skills; [s[from], s[to]] = [s[to], s[from]]; });
    return true;
  }

  return { openEgg, trainDone, guessDone, bookRate, learn, equip, discard, moveSkill,
    pending: () => (B.get() || {}).pending || null,
    canFight: (id) => { const b = B.get(id); return !!b && b.stage >= 2 && b.skills.length > 0; },
    snapshot: makeSnapshot };
})());
/* ===== common.js (5/6) Net：房間 / 匿名登入 / presence / 房主移交 / 擂台 duel ===== */
const NET_VER = "1"; // 戰鬥規則版本：不同版本的手機不能對戰，改了 battle.js 就把這個數字加 1
const Net = (() => {
  const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 排除 0/O、1/I
  const TTL = 6 * 3600e3, SESSION_KEY = "pg_room";
  let db = null, TS = null, code = null, offs = [], timer = null, lastTouch = 0, authP = null, duelOff = null;
  let metaC = null, playersC = {};
  const subs = { meta: [], players: [], resync: [] };
  const me = () => Store.get().profile;
  const ref = (p) => db.ref("rooms/" + code + (p ? "/" + p : ""));
  const genCode = () => Array.from({ length: 4 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join("");
  const playerList = () => {
    const arr = Object.keys(playersC).map((id) => Object.assign({ id, me: id === me().id, host: !!metaC && metaC.host === id }, playersC[id]))
      .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    const seen = {}; // 同名的旅人依加入順序自動加編號（旅人、旅人 2、旅人 3），房間裡才分得出誰是誰；只影響顯示，不會寫回存檔
    arr.forEach((p) => { const base = String(p.nick || "旅人"); seen[base] = (seen[base] || 0) + 1; p.nick = seen[base] > 1 ? base + " " + seen[base] : base; });
    return arr;
  };
  function mineInfo() { // 同步給房間的旅人資料：暱稱、頭像編號、前台神獸（不含任何養成數值）
    const d = Store.get(), b = d.activeId && d.beasts[d.activeId];
    return { nick: me().nick, avatar: me().avatar, petId: b ? d.activeId : "", petStage: b ? b.stage : 0 };
  }

  function auth() { // 沿用已登入的使用者（帳號或匿名）；都沒有才匿名登入。uid 就是玩家在房間裡的身分
    if (!authP) authP = new Promise((resolve, reject) => {
      const a = firebase.auth(), off = a.onAuthStateChanged((u) => {
        off();
        if (u) resolve(u); else a.signInAnonymously().then((c) => resolve(c.user), reject);
      });
    }).then((user) => {
      const uid = user.uid;
      if (Store.get().profile.id !== uid) Store.commit((d) => { d.profile.id = uid; });
      return uid;
    }).catch(() => { authP = null; throw new Error("no-auth"); });
    return authP;
  }
  const resetAuth = () => { authP = null; }; // 登入、登出之後讓 auth() 重新取得目前的使用者
  function ready() { // 沒填 firebaseConfig 或沒載入 auth SDK 時回傳 false，單人模式照常運作
    if (db) return true;
    if (!window.FIREBASE_READY || typeof firebase === "undefined" || typeof firebase.auth !== "function") return false;
    try {
      if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      db = firebase.database(); TS = firebase.database.ServerValue.TIMESTAMP; auth().catch(() => {});
      const resync = () => { if (!code || document.hidden) return; db.goOnline(); subs.resync.forEach((f) => f()); touch(); };
      document.addEventListener("visibilitychange", resync);
      window.addEventListener("online", resync);
      return true;
    } catch (e) { return false; }
  }

  /* 房主離線時：在線且最早加入的玩家用 transaction 接手（只會有一人成功） */
  function checkHost() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!metaC) return;
      const list = playerList(), hostP = list.find((p) => p.host);
      if (hostP && hostP.online) return;
      const first = list.find((p) => p.online);
      if (!first || !first.me) return;
      const old = metaC.host;
      ref("meta/host").transaction((cur) => (cur === old ? me().id : undefined)).catch(() => {});
    }, 3000); // 延遲 3 秒，避免房主只是短暫斷線就被換掉
  }

  async function attach(c) {
    code = c.toUpperCase();
    const pRef = ref("players/" + me().id), conRef = db.ref(".info/connected");
    const onCon = conRef.on("value", (s) => { // 每次（重新）連上線都重設 presence
      if (!s.val()) return;
      pRef.onDisconnect().update({ online: false, lastSeen: TS });
      pRef.update(Object.assign(mineInfo(), { online: true, lastSeen: TS }));
      pRef.child("joinedAt").transaction((v) => v || Date.now());
    });
    const mRef = ref("meta"), plRef = ref("players");
    const onMeta = mRef.on("value", (s) => { metaC = s.val(); subs.meta.forEach((f) => f(metaC)); checkHost(); });
    const onPl = plRef.on("value", (s) => { playersC = s.val() || {}; subs.players.forEach((f) => f(playerList())); checkHost(); });
    offs = [() => conRef.off("value", onCon), () => mRef.off("value", onMeta), () => plRef.off("value", onPl)];
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ code, at: Date.now() })); } catch (e) {}
    return code;
  }

  async function createRoom(opts = {}) {
    if (!ready()) throw new Error("no-firebase");
    await auth();
    for (let i = 0; i < 8; i++) {
      const c = genCode(), now = Date.now();
      const r = await db.ref("rooms/" + c + "/meta").transaction((cur) => {
        if (cur && now - (cur.lastActive || 0) < TTL) return; // 房號被占用 → 放棄，換一組
        return Object.assign({ game: "minesweeper", mode: "coop", status: "lobby", host: me().id, round: 0, ver: NET_VER,
          createdAt: now, lastActive: now, seed: Math.floor(Math.random() * 2147483647) }, opts);
      });
      if (!r.committed) continue;
      await db.ref("rooms/" + c).update({ players: null, state: null, duel: null }); // 清掉過期房殘留
      return attach(c);
    }
    throw new Error("code-busy");
  }

  async function joinRoom(c) {
    if (!ready()) throw new Error("no-firebase");
    await auth();
    c = String(c || "").trim().toUpperCase();
    if (!/^[A-Z2-9]{4}$/.test(c)) throw new Error("bad-code");
    const meta = (await db.ref("rooms/" + c + "/meta").once("value")).val();
    if (!meta || Date.now() - (meta.lastActive || 0) > TTL) throw new Error("no-room");
    if (meta.max) { // 擂台限 2 人：自己已在房內（換頁回來）可以進，否則要有空位
      const pl = (await db.ref("rooms/" + c + "/players").once("value")).val() || {};
      const others = Object.keys(pl).filter((id) => id !== me().id && pl[id].online).length;
      if (!pl[me().id] && others >= meta.max) throw new Error("room-full");
    }
    return attach(c);
  }

  // 換頁後（大廳 → 遊戲頁）或重新整理後自動回房；失敗回傳 null
  async function resume() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (s && s.code && Date.now() - s.at < TTL && ready()) return await joinRoom(s.code);
    } catch (e) {}
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    return null;
  }
  function touch() { // 更新房間活躍時間（最多每 60 秒一次）
    if (!code || Date.now() - lastTouch < 60e3) return;
    lastTouch = Date.now(); ref("meta/lastActive").set(TS).catch(() => {});
  }
  function detach() { offs.forEach((f) => f()); offs = []; clearTimeout(timer); stopDuel(); } // 解除所有監聽（不離房）

  async function leave() {
    if (!code) return;
    const c = code, id = me().id, wasHost = !!metaC && metaC.host === id, alone = !playerList().some((p) => !p.me && p.online);
    detach();
    try {
      await db.ref("rooms/" + c + "/players/" + id).onDisconnect().cancel();
      await db.ref("rooms/" + c + "/players/" + id).remove();
      if (wasHost && alone) await db.ref("rooms/" + c).remove(); // 房主且沒人了才刪房
    } catch (e) {}
    code = null; metaC = null; playersC = {};
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  /* ===== 擂台 duel：每回合只寫約 100 bytes，所有結算與動畫都在本機 =====
     ua/ub 座位玩家 uid、fa/fb 出戰快照、pa/pb 本回合出招 "回合:代號"、c 本回合定案 "回合:A招|B招"、res 結果 */
  function stopDuel() { if (duelOff) { duelOff(); duelOff = null; } }
  function watchDuel(fn) { // 只有一個監聽；有變動就把整個 duel 節點（很小）交給 fn
    stopDuel(); const r = ref("duel"), h = r.on("value", (s) => fn(s.val() || {}));
    duelOff = () => r.off("value", h);
  }
  async function joinDuel(snap) { // 用 transaction 搶座位（A 先、B 後），回傳 "a" 或 "b"；已滿丟 room-full
    const id = me().id;
    for (const s of ["a", "b"]) {
      const r = await ref("duel/u" + s).transaction((cur) => (cur === null || cur === id ? id : undefined));
      if (r.committed) { await ref("duel/f" + s).set(snap); return s; }
    }
    throw new Error("room-full");
  }
  const seatOf = (d) => (d.ua === me().id ? "a" : d.ub === me().id ? "b" : null);
  const pickMove = (seat, turn, move) => ref("duel/p" + seat).set(turn + ":" + move);
    const commitTurn = (turn, a, b) => ref("duel/c").transaction((cur) => { // 累積所有回合的出招；同一回合先寫的人生效
    const last = cur ? parseInt(cur.slice(cur.lastIndexOf(";") + 1), 10) : 0;
    return last >= turn ? undefined : (cur ? cur + ";" : "") + turn + ":" + a + "|" + b;
  });
  const postResult = (str) => ref("duel/res").transaction((cur) => (cur ? undefined : str));
  const resetDuel = () => ref("duel").remove(); // 房主開新局前呼叫

  const on = (k) => (fn) => { subs[k].push(fn); if (k === "meta" && metaC) fn(metaC); if (k === "players" && code) fn(playerList()); };
  return {
    ready, auth, resetAuth, createRoom, joinRoom, resume, leave, detach, touch,
    code: () => code, meta: () => metaC, players: playerList,
    isHost: () => !!metaC && metaC.host === me().id,
    onMeta: on("meta"), onPlayers: on("players"), onResync: on("resync"),
    updateMe: (patch) => code && ref("players/" + me().id).update(patch), // 例：{ ready: true }
    setMeta: (patch) => code && ref("meta").update(patch),               // 例：{ status:"playing" }（只有房主寫得進去）
    getState: async () => (await ref("state").once("value")).val(),
    onState: (fn) => { const r = ref("state"), h = r.on("value", (s) => fn(s.val())); offs.push(() => r.off("value", h)); },
    // 以 transaction 更新狀態並自動 rev+1；fn 必須是純函式，收到舊狀態（可能是 null），回傳 undefined 表示放棄
    updateState: (fn) => ref("state").transaction((cur) => { const n = fn(cur); if (n === undefined) return; n.rev = ((cur && cur.rev) || 0) + 1; return n; })
      .then((r) => r.snapshot.val()),
    watchDuel, stopDuel, joinDuel, seatOf, pickMove, commitTurn, postResult, resetDuel
  };
})();
/* ===== common.js (6/6) UI：彈窗 / 頭像與神獸圖 / 狀態列 / boot ===== */
const UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const imgOk = {}; // 圖檔不存在的網址只記一次，之後直接用 Emoji，不再重複請求
  let toastEl = null, toastT = null;

  function toast(msg, ok = false, ms = 1800) {
    if (toastEl) toastEl.remove();
    toastEl = document.createElement("div");
    toastEl.className = "toast" + (ok ? " ok" : "");
    toastEl.textContent = msg;
    document.body.appendChild(toastEl);
    clearTimeout(toastT);
    toastT = setTimeout(() => { toastEl && toastEl.remove(); toastEl = null; }, ms);
  }

  /* 彈窗：html 只放你自己寫的標籤，玩家輸入的文字務必先用 esc()。回傳 Promise，值為按下按鈕的 value，點背景關閉為 null */
  function modal(title, html, buttons = [{ text: "好", value: true }]) {
    return new Promise((resolve) => {
      const mask = document.createElement("div");
      mask.className = "modal-mask";
      mask.innerHTML = '<div class="modal"><h2>' + esc(title) + "</h2><div>" + html + '</div><div class="btn-row" style="margin-top:12px"></div></div>';
      const row = $(".btn-row", mask), close = (v) => { mask.remove(); resolve(v); };
      buttons.forEach((b) => {
        const el = document.createElement("button");
        el.className = "btn " + (b.cls || ""); el.textContent = b.text; el.onclick = () => close(b.value);
        row.appendChild(el);
      });
      mask.addEventListener("click", (e) => { if (e.target === mask) close(null); });
      document.body.appendChild(mask);
    });
  }
  const confirmBox = (title, text) => modal(title, "<p>" + esc(text) + "</p>", [{ text: "取消", cls: "ghost", value: false }, { text: "確定", value: true }]);

  /* 圖檔載入失敗時，把 <img> 換成 Emoji（由 HTML 的 onerror 呼叫） */
  function imgFail(img) {
    imgOk[img.getAttribute("src")] = false;
    img.replaceWith(document.createTextNode(img.dataset.fb || "❓"));
  }
  const imgTag = (url, fb, alt) => imgOk[url] === false ? esc(fb)
    : '<img src="' + url + '" alt="' + esc(alt || "") + '" data-fb="' + esc(fb) + '" onerror="UI.imgFail(this)">';

  /* 旅人頭像：avatar 1~12 對應 assets/avatar_01.png；0 = 自己上傳的圖（只存在本機） */
  function avatarHtml(n, custom) {
    if (n === 0) return custom ? '<img src="' + esc(custom) + '" alt="">' : "📷";
    const a = AVATARS[(n || 1) - 1] || AVATARS[0];
    return imgTag("assets/avatar/avatar_" + String(a.id).padStart(2, "0") + ".png", a.emoji, a.name);
  }
  function setAvatar(n) {
    n = clampInt(n, 0, AVATARS.length);
    if (n === 0 && !Store.get().profile.customAvatar) return false;
    Store.commit((d) => { d.profile.avatar = n; });
    if (Net.code()) Net.updateMe({ avatar: n });
    return true;
  }
  /* 自訂頭像：取正中央正方形縮成 64×64，存在本機 localStorage；不會上傳，其他玩家只會看到 📷 */
  function uploadAvatar(file) {
    return new Promise((resolve) => {
      if (!file || !/^image\//.test(file.type)) return resolve(false);
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const c = document.createElement("canvas"); c.width = c.height = 64;
        const s = Math.min(im.width, im.height);
        c.getContext("2d").drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, 64, 64);
        URL.revokeObjectURL(url);
        Store.commit((d) => { d.profile.customAvatar = c.toDataURL("image/png"); });
        resolve(setAvatar(0));
      };
      im.onerror = () => { URL.revokeObjectURL(url); resolve(false); };
      im.src = url;
    });
  }
  /* 暱稱：限 1～8 字，過濾掉會破壞版面的字元 */
  function setNick(n) {
    n = String(n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 8);
    if (!n) return false;
    Store.commit((d) => { d.profile.nick = n; });
    if (Net.code()) Net.updateMe({ nick: n });
    return true;
  }

  /* 神獸外觀：全站只有這一處。圖檔 assets/pet_{id}_{階段1~4}.png（透明、面向右），找不到就用 Emoji 佔位。
     el 通常是 .beast-stage；蛋殼期會加上 .egg 並以神獸代表色當邊框；心情太低時加 😢 */
  function renderBeast(el, id, stage, mood = 80, opt = {}) {
    const info = BEAST_MAP[id];
    if (!info) { el.textContent = "❓"; return; }
    const sad = stage > 1 && mood < PET_DECAY.lowLine, emoji = Beasts.emojiOf(id, stage) + (sad ? "😢" : "");
    el.style.setProperty("--bc", info.color);
    el.classList.toggle("egg", stage <= 1);
    const body = imgTag("assets/pet/pet_" + id + "_" + stage + ".png", emoji, info.stages[stage - 1]);
    el.innerHTML = '<span class="' + (sad || opt.still ? "" : "bounce") + '">' + body + "</span>";
  }
  const beastBadge = () => {
    const d = Store.get(), b = d.activeId && d.beasts[d.activeId];
    return b ? '<span class="badge">' + esc(Beasts.emojiOf(d.activeId, b.stage)) + " " + esc(STAGE_NAME[b.stage - 1]) + "</span>"
      : '<span class="badge">🥚 尚無神獸</span>';
  };

  /* 頂部狀態列：頭像 / 暱稱 / 金幣 / 前台神獸徽章，存檔變動時自動更新 */
  function mountTopbar(el) {
    const draw = (d) => {
      el.className = "topbar";
      el.innerHTML = '<span class="avatar">' + avatarHtml(d.profile.avatar, d.profile.customAvatar) + '</span><span class="nick">' + esc(d.profile.nick) +
        '</span><span class="coins">🪙 ' + d.wallet.coins + "</span>" + beastBadge();
    };
    draw(Store.get()); Store.onChange(draw);
  }

  const setBar = (el, v) => { el.style.setProperty("--v", Math.max(0, Math.min(100, v))); el.classList.toggle("low", v < PET_DECAY.lowLine); };
  const pulse = (el, cls, ms = 450) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
  function floatNum(el, text, cls = "") { // 跳字：el 需要是定位元素（.fighter、.beast-stage 都是）
    const n = document.createElement("div");
    n.className = "float-num " + cls; n.textContent = text; n.style.left = 30 + Math.random() * 40 + "%";
    el.appendChild(n); setTimeout(() => n.remove(), 1000);
  }
  function fmtDur(ms) {
    const t = Math.ceil(ms / 60e3); if (t <= 0) return "0 分";
    const h = Math.floor(t / 60), m = t % 60;
    return ((h ? h + " 小時 " : "") + (m || !h ? m + " 分" : "")).trim();
  }

  /* 每個頁面載入後呼叫一次：讀存檔、神獸衰減、把前台神獸變動同步給房間 */
  function boot() {
    Store.get(); Beasts.tick();
    setInterval(() => Beasts.tick(), 30e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) Beasts.tick(); });
    const key = (d) => d.activeId + ":" + (d.activeId && d.beasts[d.activeId] ? d.beasts[d.activeId].stage : 0);
    let last = key(Store.get());
    Store.onChange((d) => {
      if (key(d) === last) return;
      last = key(d);
      if (Net.code()) { const b = d.activeId && d.beasts[d.activeId]; Net.updateMe({ petId: b ? d.activeId : "", petStage: b ? b.stage : 0 }); }
    });
  }

  return { $, toast, modal, confirmBox, imgFail, imgTag, avatarHtml, setAvatar, uploadAvatar, setNick, renderBeast,
    beastBadge, mountTopbar, setBar, pulse, floatNum, fmtDur, boot };
})();
