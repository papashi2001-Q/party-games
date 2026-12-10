/* ===== common.js (1/5) 設定常數 + Store ===== */
"use strict";

const SAVE_KEY = "pg_save_v1", SAVE_VERSION = 1, SAVE_SALT = "pg-party-8bit";

/* 電子雞階段表：evolve = 「離開本階段」所需條件，之後調平衡只改這裡 */
const PET_STAGES = [
  { id: 0, name: "蛋殼期",     emoji: "🥚", evolve: { stayMs: 30 * 60e3,   exp: 150,  care: 15,  avg: 0,  items: { evoShard: 1 } } },
  { id: 1, name: "幼年期",     emoji: "🐣", evolve: { stayMs: 12 * 3600e3, exp: 800,  care: 0,   avg: 50, items: { evoStone: 1 } } },
  { id: 2, name: "成長期",     emoji: "🐥", evolve: { stayMs: 48 * 3600e3, exp: 3000, care: 120, avg: 0,  items: { evoStone: 2 } } },
  { id: 3, name: "究極完全體", emoji: "🦄", evolve: null } // 最終階段
];

/* 衰減節奏（離線最多折算 8 小時，不會死亡） */
const PET_DECAY = {
  hungerEveryMs: 10 * 60e3, hungerAmt: 2,
  moodEveryMs: 15 * 60e3,   moodAmt: 1,
  dirtyEveryMs: 20 * 60e3,  dirtyAmt: 2,
  offlineCapMs: 8 * 3600e3, perGameHunger: 3, lowLine: 20
};

/* 商店（價格集中於此） */
const SHOP = {
  feed:     { name: "飼料",     emoji: "🍓", price: 10 },
  brush:    { name: "清潔刷",   emoji: "🧼", price: 15 },
  evoShard: { name: "進化碎片", emoji: "💎", price: 80 },
  evoStone: { name: "進化石",   emoji: "🔮", price: 200 }
};

/* 遊戲設定：solo / multi 決定能不能單人或多人玩 */
const GAMES = {
  minesweeper: { name: "踩地雷", emoji: "💣", page: "minesweeper.html", solo: true, multi: true }
};

/* 防刷分門檻（可調） */
const ANTI_ABUSE = {
  minSteps: 8, minSeconds: 20,
  consolation: [1, 3],                 // 未達門檻的安慰金範圍
  maxCoinsPerGame: 60,                 // 單局金幣上限
  dailyCoins: { solo: 180, multi: 300 }, // 單人約為多人的 60%
  dailyExp: 600, dailyRare: 2,
  rapidRestartMs: 30e3, rapidFactor: 0.5, // 短時間重複開局 → 獎勵減半
  minContribution: 0.1,                // 多人局貢獻占比低於此值，獎勵降低
  rareChance: 0.15
};

/* ===== Store：localStorage 讀寫、校驗、遷移 ===== */
const Store = (() => {
  let data = null;
  const subs = [];
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const sign = (o) => { const c = Object.assign({}, o); delete c.sig; return hash(SAVE_SALT + JSON.stringify(c)); };
  const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : "u" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));

  const fresh = () => ({
    v: SAVE_VERSION,
    profile: { id: uuid(), nick: "小精靈", createdAt: Date.now() },
    wallet: { coins: 0, totalEarned: 0 },
    bag: { feed: 3, brush: 1, evoStone: 0, evoShard: 0 },
    pet: { stage: 0, hunger: 80, mood: 80, exp: 0, dirty: 0, lastTick: Date.now(), stageSince: Date.now(),
           careScore: 0, history: [{ stage: 0, at: Date.now(), type: "hatch" }], dex: [0] },
    limits: { day: today(), coinsToday: 0, expToday: 0, rareToday: 0 },
    lastReward: { sig: "", at: 0 }, sig: ""
  });

  // 把舊存檔缺少的欄位補上預設值（日後改版本也從這裡遷移）
  const fill = (t, d) => { for (const k in d) { if (t[k] === undefined) t[k] = d[k]; else if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k])) fill(t[k], d[k]); } return t; };
  const migrate = (o) => { fill(o, fresh()); o.v = SAVE_VERSION; return o; };
  const backup = (raw) => { try { localStorage.setItem(SAVE_KEY + "_bad", raw); } catch (e) {} };

  function load() {
    let raw = null;
    try { raw = localStorage.getItem(SAVE_KEY); } catch (e) {}
    if (raw) {
      try { const o = JSON.parse(raw); if (o.sig === sign(o)) data = migrate(o); else backup(raw); }
      catch (e) { backup(raw); }
    }
    if (!data) data = fresh();
    if (data.limits.day !== today()) data.limits = { day: today(), coinsToday: 0, expToday: 0, rareToday: 0 };
    save();
    return data;
  }
  function save() { data.sig = sign(data); try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {} }
  function commit(fn) { fn(data); save(); subs.forEach((f) => { try { f(data); } catch (e) {} }); return data; }

  // 多分頁同步：別的分頁改了存檔，這裡重新讀取（不寫回，避免互相觸發）
  window.addEventListener("storage", (e) => {
    if (e.key !== SAVE_KEY || !e.newValue) return;
    try { const o = JSON.parse(e.newValue); if (o.sig === sign(o)) { data = migrate(o); subs.forEach((f) => f(data)); } } catch (err) {}
  });

  return {
    get: () => data || load(),
    commit, save, today, uuid,
    onChange: (fn) => subs.push(fn)
  };
})();

/* ===== common.js (2/5) AntiAbuse + Economy + grantGameReward ===== */
const RARE_ITEMS = ["evoShard", "evoStone"];
const clampInt = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(Number(n) || 0)));

/* ===== AntiAbuse：判斷這一局能拿「完整 / 部分 / 不發」獎勵 ===== */
const AntiAbuse = {
  evaluate(ps, mode, last, now) {
    const steps = Number(ps.steps) || 0, seconds = Number(ps.seconds) || 0, reasons = [];
    if (steps < 1 || seconds < 3) return { tier: "none", factor: 0, reasons: ["no-play"] };
    if (steps < ANTI_ABUSE.minSteps || seconds < ANTI_ABUSE.minSeconds)
      return { tier: "partial", factor: 0, reasons: ["too-short"] };
    let factor = 1;
    if (now - (last.at || 0) < ANTI_ABUSE.rapidRestartMs) { factor *= ANTI_ABUSE.rapidFactor; reasons.push("rapid-restart"); }
    if (mode === "multi" && typeof ps.contribution === "number" && ps.contribution < ANTI_ABUSE.minContribution) {
      factor *= 0.5; reasons.push("low-contribution");
    }
    return { tier: "full", factor, reasons };
  }
};

/* ===== Economy：金幣 / 背包 / 經驗的唯一寫入口 ===== */
const Economy = (() => {
  const commit = (fn) => Store.commit(fn);

  // 在 data 上加經驗：數值過低或達每日上限就不加（供內部與 Pet 使用）
  const applyExp = (d, n) => {
    if (d.pet.hunger < PET_DECAY.lowLine || d.pet.mood < PET_DECAY.lowLine) return 0;
    const add = Math.min(clampInt(n, 0, 10000), ANTI_ABUSE.dailyExp - d.limits.expToday);
    if (add <= 0) return 0;
    d.pet.exp += add; d.limits.expToday += add;
    return add;
  };

  return {
    coins: () => Store.get().wallet.coins,
    count: (id) => Store.get().bag[id] || 0,
    addExp(n) { let r = 0; commit((d) => { r = applyExp(d, n); }); return r; }, // 給 Pet 的互動使用
    spendCoins(n) {
      n = clampInt(n, 0, 1e9);
      if (Store.get().wallet.coins < n) return false;
      commit((d) => { d.wallet.coins -= n; });
      return true;
    },
    buy(id, qty = 1) {
      const it = SHOP[id]; qty = clampInt(qty, 1, 99);
      if (!it || !this.spendCoins(it.price * qty)) return false;
      commit((d) => { d.bag[id] = (d.bag[id] || 0) + qty; });
      return true;
    },
    useItem(id, n = 1) {
      if (this.count(id) < n) return false;
      commit((d) => { d.bag[id] -= n; });
      return true;
    },

    /* 唯一發獎入口：各遊戲結算只呼叫這裡 */
    grant(o) {
      o = o || {};
      const out = { granted: { coins: 0, exp: 0, item: {} }, tier: "none", reason: "" };
      if (!GAMES[o.game]) { out.reason = "unknown-game"; return out; }
      const ps = o.playStats || {}, now = Date.now();
      const mode = (ps.roomPlayers || 1) > 1 ? "multi" : "solo";
      const sig = [o.game, ps.startedAt, ps.endedAt].join("|"); // 同一局只能領一次
      commit((d) => {
        if (d.lastReward.sig === sig) { out.reason = "duplicate"; return; }
        const ev = AntiAbuse.evaluate(ps, mode, d.lastReward, now);
        out.tier = ev.tier; out.reason = ev.reasons.join(",");
        d.lastReward = { sig, at: now };
        if (ev.tier === "none") return;
        d.pet.hunger = Math.max(0, d.pet.hunger - PET_DECAY.perGameHunger); // 每局消耗飽食
        let c = 0;
        if (ev.tier === "partial") {
          const [lo, hi] = ANTI_ABUSE.consolation;
          c = lo + Math.floor(Math.random() * (hi - lo + 1));
        } else {
          c = Math.round(clampInt(o.coins, 0, ANTI_ABUSE.maxCoinsPerGame || 60) * ev.factor);
          out.granted.exp = applyExp(d, Math.round((Number(o.exp) || 0) * ev.factor));
          for (const k in (o.item || {})) {
            if (!SHOP[k]) continue;
            if (RARE_ITEMS.includes(k)) {
              if (ev.factor < 1 || d.limits.rareToday >= ANTI_ABUSE.dailyRare || Math.random() > ANTI_ABUSE.rareChance) continue;
              d.limits.rareToday++; d.bag[k] = (d.bag[k] || 0) + 1; out.granted.item[k] = 1;
            } else {
              const q = clampInt(o.item[k], 1, 3);
              d.bag[k] = (d.bag[k] || 0) + q; out.granted.item[k] = q;
            }
          }
        }
        c = Math.min(c, Math.max(0, ANTI_ABUSE.dailyCoins[mode] - d.limits.coinsToday)); // 每日上限
        d.limits.coinsToday += c; d.wallet.coins += c; d.wallet.totalEarned += c;
        out.granted.coins = c;
      });
      return out;
    }
  };
})();

// 各小遊戲只呼叫這支，不要自己改金幣或背包
const grantGameReward = (opts) => Economy.grant(opts);

/* ===== common.js (3/5) Pet：衰減 / 互動 / 進化 ===== */
const Pet = (() => {
  const P = () => Store.get().pet;
  const clamp = (n) => Math.max(0, Math.min(100, n));

  /* 時間衰減：離線最多折算 8 小時；餘數存在 acc，頻繁呼叫也不會漏扣 */
  function tick(now = Date.now()) {
    if (now - P().lastTick < 5000) return;
    Store.commit((d) => {
      const p = d.pet, D = PET_DECAY;
      p.acc = p.acc || { h: 0, m: 0, d: 0 };
      const dt = Math.min(Math.max(0, now - p.lastTick), D.offlineCapMs);
      p.lastTick = now;
      p.acc.h += dt; p.acc.m += dt; p.acc.d += dt;
      const hs = Math.floor(p.acc.h / D.hungerEveryMs); p.acc.h -= hs * D.hungerEveryMs;
      const ms = Math.floor(p.acc.m / D.moodEveryMs);   p.acc.m -= ms * D.moodEveryMs;
      const ds = Math.floor(p.acc.d / D.dirtyEveryMs);  p.acc.d -= ds * D.dirtyEveryMs;
      p.hunger = clamp(p.hunger - hs * D.hungerAmt);
      p.mood = clamp(p.mood - ms * D.moodAmt * (p.dirty >= 70 ? 2 : 1)); // 太髒心情掉更快
      p.dirty = clamp(p.dirty + ds * D.dirtyAmt);
    });
  }

  /* 互動：回傳 { ok, msg }，UI 直接用 msg 顯示 toast */
  function feed() {
    if (P().hunger >= 95) return { ok: false, msg: "已經吃飽了～" };
    if (!Economy.useItem("feed")) return { ok: false, msg: "沒有飼料了，去商店買吧" };
    const exp = Economy.addExp(5);
    Store.commit((d) => { d.pet.hunger = clamp(d.pet.hunger + 20); d.pet.careScore += 1; });
    return { ok: true, msg: "好好吃！", exp };
  }
  function pat() {
    const now = Date.now(), left = 60e3 - (now - (P().lastPat || 0));
    if (left > 0) return { ok: false, msg: "再等 " + Math.ceil(left / 1000) + " 秒～" };
    const exp = Economy.addExp(3);
    Store.commit((d) => { d.pet.lastPat = now; d.pet.mood = clamp(d.pet.mood + 8); d.pet.careScore += 1; });
    return { ok: true, msg: "好舒服 💗", exp };
  }
  function clean() {
    if (P().dirty < 10) return { ok: false, msg: "很乾淨，不用洗～" };
    if (!Economy.useItem("brush")) return { ok: false, msg: "沒有清潔刷了，去商店買吧" };
    const exp = Economy.addExp(2);
    Store.commit((d) => { d.pet.dirty = 0; d.pet.mood = clamp(d.pet.mood + 5); d.pet.careScore += 2; });
    return { ok: true, msg: "洗香香 🧼", exp };
  }

  /* 進化條件：回傳 { ok, list }，list 每項含 label / cur / need / ok，可直接畫成進度 */
  function requirements() {
    const p = P(), ev = PET_STAGES[p.stage].evolve;
    if (!ev) return null;
    const bag = Store.get().bag, avg = (p.hunger + p.mood) / 2, list = [];
    list.push({ label: "停留時間", cur: Math.min(Date.now() - p.stageSince, ev.stayMs), need: ev.stayMs, time: true });
    list.push({ label: "經驗值", cur: p.exp, need: ev.exp });
    if (ev.care) list.push({ label: "照顧分", cur: p.careScore, need: ev.care });
    if (ev.avg) list.push({ label: "心情/飽食平均", cur: Math.round(avg), need: ev.avg });
    for (const k in ev.items) list.push({ label: SHOP[k].name, cur: bag[k] || 0, need: ev.items[k], item: k });
    list.forEach((r) => { r.ok = r.cur >= r.need; });
    return { ok: list.every((r) => r.ok), list };
  }

  function evolve() {
    const req = requirements();
    if (!req || !req.ok) return { ok: false, msg: "進化條件還沒達成" };
    const ev = PET_STAGES[P().stage].evolve, from = P().stage;
    Store.commit((d) => {
      for (const k in ev.items) d.bag[k] -= ev.items[k];
      const p = d.pet, now = Date.now();
      p.stage = from + 1; p.exp = 0; p.stageSince = now;
      p.history.push({ stage: p.stage, at: now, type: from === 0 ? "hatch" : "evolve" });
      if (!p.dex.includes(p.stage)) p.dex.push(p.stage);
    });
    return { ok: true, msg: "進化成「" + PET_STAGES[from + 1].name + "」！", stage: from + 1 };
  }

  return {
    tick, feed, pat, clean, requirements, evolve,
    state: P,
    stageInfo: () => PET_STAGES[P().stage],
    isLow: () => P().hunger < PET_DECAY.lowLine || P().mood < PET_DECAY.lowLine
  };
})();

/* ===== common.js (4/5) Net：Firebase 房間 / presence / 房主移交 / 重連 ===== */
const Net = (() => {
  const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 排除 0/O、1/I
  const TTL = 6 * 3600e3, SESSION_KEY = "pg_room";
  let db = null, TS = null, code = null, offs = [], timer = null, lastTouch = 0, authP = null;
  let metaC = null, playersC = {};
  const subs = { meta: [], players: [], resync: [] };
  const me = () => Store.get().profile;
  const ref = (p) => db.ref("rooms/" + code + (p ? "/" + p : ""));
  const genCode = () => Array.from({ length: 4 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join("");
  const playerList = () => Object.keys(playersC).map((id) => Object.assign({ id, me: id === me().id, host: !!metaC && metaC.host === id }, playersC[id]))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));

  function auth() { // 匿名登入；uid 就是玩家在房間裡的身分（取代原本的隨機 id）
    if (!authP) authP = firebase.auth().signInAnonymously()
    .then((c) => {
      const uid = c.user.uid;
      if (Store.get().profile.id !== uid) Store.commit((d) => { d.profile.id = uid; });
      return uid;
    })
    .catch(() => { authP = null; throw new Error("no-auth"); });
    return authP;
  }

  function ready() { // 沒填 firebaseConfig 時回傳 false，單人模式照常運作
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
      ref("meta/host").transaction((cur) => (cur === old ? me().id : undefined));
    }, 3000); // 延遲 3 秒，避免房主只是短暫斷線就被換掉
  }

  async function attach(c) {
    code = c.toUpperCase();
    const id = me().id, pRef = ref("players/" + id), conRef = db.ref(".info/connected");
    const onCon = conRef.on("value", (s) => { // 每次（重新）連上線都重設 presence
      if (!s.val()) return;
      pRef.onDisconnect().update({ online: false, lastSeen: TS });
      pRef.update({ nick: me().nick, petStage: Pet.state().stage, online: true, lastSeen: TS });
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
        return Object.assign({ game: "minesweeper", mode: "coop", status: "lobby", host: me().id,
          createdAt: now, lastActive: now, seed: Math.floor(Math.random() * 2147483647) }, opts);
      });
      if (!r.committed) continue;
      await db.ref("rooms/" + c).update({ players: null, state: null, actions: null }); // 清掉過期房殘留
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

  async function leave() {
    if (!code) return;
    const c = code, id = me().id;
    offs.forEach((f) => f()); offs = []; clearTimeout(timer);
    try {
      await db.ref("rooms/" + c + "/players/" + id).onDisconnect().cancel();
      await db.ref("rooms/" + c + "/players/" + id).remove();
      if (metaC && metaC.host === id && !playerList().some((p) => !p.me && p.online)) await db.ref("rooms/" + c).remove(); // 房主且沒人了才刪房
    } catch (e) {}
    code = null; metaC = null; playersC = {};
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  const on = (k) => (fn) => { subs[k].push(fn); if (k === "meta" && metaC) fn(metaC); if (k === "players" && code) fn(playerList()); };

  return {
    ready, createRoom, joinRoom, resume, leave, touch,
    code: () => code, meta: () => metaC, players: playerList,
    isHost: () => !!metaC && metaC.host === me().id,
    onMeta: on("meta"), onPlayers: on("players"), onResync: on("resync"),
    updateMe: (patch) => code && ref("players/" + me().id).update(patch), // 例：{ score, frozenUntil }
    setMeta: (patch) => code && ref("meta").update(patch),                // 例：{ status:"playing" }
    pushAction: (a) => { touch(); return ref("actions").push(Object.assign({ pid: me().id, t: TS }, a)); },
    onActions: (fn) => { const r = ref("actions"), h = r.on("child_added", (s) => fn(s.val(), s.key)); offs.push(() => r.off("child_added", h)); },
    getState: async () => (await ref("state").once("value")).val(),
    onState: (fn) => { const r = ref("state"), h = r.on("value", (s) => fn(s.val())); offs.push(() => r.off("value", h)); },
    // 以 transaction 更新狀態並自動 rev+1；fn 收到舊狀態（可能是 null）、回傳新狀態，回傳 undefined 表示放棄
    updateState: (fn) => ref("state").transaction((cur) => { const n = fn(cur); if (n === undefined) return; n.rev = ((cur && cur.rev) || 0) + 1; return n; })
      .then((r) => r.snapshot.val())
  };
})();

/* ===== common.js (5/5) UI：toast / 彈窗 / 徽章 / renderPet / boot ===== */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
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

  /* 彈窗：html 只放你自己寫的標籤，玩家輸入的文字務必先用 esc() 處理
     回傳 Promise，resolve 為被按下按鈕的 value（點背景關閉則為 null） */
  function modal(title, html, buttons = [{ text: "好", value: true }]) {
    return new Promise((resolve) => {
      const mask = document.createElement("div");
      mask.className = "modal-mask";
      mask.innerHTML = '<div class="modal"><h2>' + esc(title) + "</h2><div>" + html + '</div><div class="btn-row" style="margin-top:12px"></div></div>';
      const row = $(".btn-row", mask);
      const close = (v) => { mask.remove(); resolve(v); };
      buttons.forEach((b) => {
        const el = document.createElement("button");
        el.className = "btn " + (b.cls || ""); el.textContent = b.text;
        el.onclick = () => close(b.value);
        row.appendChild(el);
      });
      mask.addEventListener("click", (e) => { if (e.target === mask) close(null); });
      document.body.appendChild(mask);
    });
  }
  const confirmBox = (title, text) => modal(title, "<p>" + esc(text) + "</p>", [{ text: "取消", cls: "ghost", value: false }, { text: "確定", value: true }]);

  /* 暱稱：限 1～8 字，過濾掉會破壞版面的字元 */
  function setNick(n) {
    n = String(n || "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, 8);
    if (!n) return false;
    Store.commit((d) => { d.profile.nick = n; });
    if (Net.code()) Net.updateMe({ nick: n });
    return true;
  }

  /* 電子雞外觀：全站只有這一處，之後換圖只要把圖放進 assets/pet_0.png ~ pet_3.png
     找不到圖片就退回 Emoji；mood 太低時加上 😢 */
  const imgOk = {};
  function renderPet(el, stage, mood = 80) {
    const info = PET_STAGES[stage] || PET_STAGES[0];
    const sad = mood < PET_DECAY.lowLine, url = "assets/pet_" + stage + ".png";
    const showEmoji = () => { el.textContent = info.emoji + (sad ? "😢" : ""); };
    el.classList.toggle("bounce", !sad);
    if (imgOk[url] === false) return showEmoji();
    if (imgOk[url] === true) { el.innerHTML = '<img src="' + url + '" alt="' + esc(info.name) + '">'; return; }
    showEmoji(); // 圖片載入判斷完成前先顯示 Emoji
    const im = new Image();
    im.onload = () => { imgOk[url] = true; renderPet(el, stage, mood); };
    im.onerror = () => { imgOk[url] = false; };
    im.src = url;
  }
  const badge = (stage) => '<span class="badge">' + PET_STAGES[stage].emoji + " " + esc(PET_STAGES[stage].name) + "</span>";

  /* 頂部狀態列：暱稱 / 金幣 / 階段徽章，存檔變動時自動更新 */
  function mountTopbar(el) {
    const draw = (d) => {
      el.className = "topbar";
      el.innerHTML = "<span>" + esc(d.profile.nick) + '</span><span class="coins">🪙 ' + d.wallet.coins + "</span>" + badge(d.pet.stage);
    };
    draw(Store.get()); Store.onChange(draw);
  }

  // 能量條：el 是 .bar 元素，value 0~100
  function setBar(el, value) {
    el.style.setProperty("--v", Math.max(0, Math.min(100, value)));
    el.classList.toggle("low", value < PET_DECAY.lowLine);
  }

  /* 每個頁面載入後呼叫一次：讀存檔、電子雞衰減、同步階段徽章給房間 */
  function boot() {
    Store.get(); Pet.tick();
    setInterval(() => Pet.tick(), 30e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) Pet.tick(); });
    let last = Pet.state().stage;
    Store.onChange((d) => {
      if (d.pet.stage !== last) { last = d.pet.stage; if (Net.code()) Net.updateMe({ petStage: last }); }
    });
  }

  return { $, toast, modal, confirmBox, setNick, renderPet, badge, mountTopbar, setBar, boot };
})();