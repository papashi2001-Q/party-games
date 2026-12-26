/* account.js：帳號（帳號名稱＋密碼）、雲端存檔、好友、邀請好友。
   用法：在 common.js 之後載入，再呼叫 Account.init({ pull, social })：
     pull   = true：這個頁面會抓取別台裝置存的新進度（大廳、靈獸島用；遊戲頁不要，避免遊戲中途被重新整理）
     social = true：這個頁面會監聽好友邀請、好友請求（只有大廳用）
   帳號名稱怎麼運作：Firebase 只認 Email，所以「qoo123」會在背後轉成假 Email「qoo123@<ACCOUNT_DOMAIN>」登入，玩家看不到也不用輸入 Email。
   需要：Firebase Authentication 開啟「電子郵件／密碼」（只是底層，玩家不會用到 Email），以及新版 Firebase 規則（saves、profiles、friendCodes、friends、friendReq、friendAcc、friendDel、invites）。
   沒有登入帳號的玩家（訪客）一切照舊，存檔只在這台裝置。 */
"use strict";
const Account = (() => {
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 好友碼 6 碼，沒有容易看錯的 0 O 1 I
  const META_KEY = "pg_cloud_v1";                      // 這台裝置的雲端同步紀錄（上次同步的版本、有沒有尚未上傳的改動）
  const DOMAIN = window.ACCOUNT_DOMAIN || "siji-island-player.com"; // 假 Email 的網域：只是 Firebase 要求的格式，不會寄信。帳號建立後不要再改，否則舊帳號登不進去
  const NAME_RE = /^[a-z0-9_]{3,16}$/;
  const normName = (v) => String(v || "").trim().toLowerCase();
  const toEmail = (v) => { const n = normName(v); return n.includes("@") ? n : n + "@" + DOMAIN; }; // 有 @ 的當成真的 Email（相容之前測試時用 Email 建的帳號）
  const nameOfEmail = (em) => String(em || "").endsWith("@" + DOMAIN) ? String(em).slice(0, -DOMAIN.length - 1) : String(em || "");
  const CFG = { maxFriends: 50, inviteTtlMs: 10 * 60e3, pushMinMs: 20e3, pushDebounceMs: 4e3, maxSaveChars: 300000 };
  const S = { available: false, ready: false, signedIn: false, username: "", uid: "", code: "", sync: "off", syncedAt: 0,
    friends: {}, requests: {}, invites: {} }; // friends[uid] = { state: "friend" | "pending", profile }
  const subs = [], inviteSubs = [];
  let db = null, TS = null, user = null, opts = {}, applying = false, pushing = false, pushTimer = 0, lastPushAt = 0;
  let changeCount = 0, lastFp = "", conflictShownFor = 0, socialOn = false, profileKey = "", cloudStarted = false, profileHooked = false, ptTimer = 0;
  const watchers = {}, offs = [];
  const emit = () => subs.forEach((f) => { try { f(S); } catch (e) {} });

  /* ---------- 這台裝置的同步紀錄 ---------- */
  const getMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY) || "{}"); } catch (e) { return {}; } };
  const setMeta = (p) => { try { localStorage.setItem(META_KEY, JSON.stringify(Object.assign(getMeta(), p))); } catch (e) {} };
  const devId = (() => { const m = getMeta(); if (m.dev) return m.dev; const d = Store.uuid().slice(0, 12); setMeta({ dev: d }); return d; })();

  const BAD_NAME = "帳號只能用英文字母、數字、底線，長度 3～16 個字";
  const WRONG = "帳號或密碼不對";
  const ERR = { "auth/email-already-in-use": "這個帳號名稱已經有人用了，換一個試試", "auth/credential-already-in-use": "這個帳號名稱已經有人用了，換一個試試",
    "auth/invalid-email": BAD_NAME, "bad-username": BAD_NAME, "auth/weak-password": "密碼太簡單，至少要 6 個字",
    "auth/operation-not-allowed": "還沒有開啟登入功能（要到 Firebase 的 Authentication 開啟「電子郵件／密碼」，玩家不會看到 Email）",
    "auth/wrong-password": WRONG, "auth/user-not-found": WRONG, "auth/invalid-credential": WRONG, "auth/invalid-login-credentials": WRONG,
    "auth/too-many-requests": "試太多次了，請稍後再試", "auth/network-request-failed": "網路連線失敗，請檢查網路", "auth/missing-password": "請輸入密碼",
    "auth/missing-email": "請輸入帳號", "auth/user-disabled": "這個帳號已被停用", "auth/requires-recent-login": "請重新登入後再試",
    "bad-code": "好友碼是 6 碼英數字", "self": "這是你自己的好友碼喔", "no-user": "找不到這個好友碼", "already": "你們已經是好友了",
    "pending": "已經送出邀請了，等對方接受", "full": "好友人數已達上限（" + 50 + " 位）", "no-room": "你還沒有進入房間", "not-signed-in": "請先登入帳號",
    "no-firebase": "尚未設定連線", "no-code": "好友碼產生失敗，請再試一次", "same-password": "新密碼和舊密碼一樣" };
  const errText = (e) => ERR[e && (e.code || e.message)] || "發生錯誤，請稍後再試";

  /* ---------- 工具 ---------- */
  const fpOf = (raw) => { // 比對「有沒有實質改動」：忽略每次存檔都會變的時間欄位
    try {
      const o = JSON.parse(raw); delete o.sig; if (o.daily) delete o.daily.maxSeen;
      for (const id in o.beasts) { delete o.beasts[id].lastTick; delete o.beasts[id].acc; }
      return JSON.stringify(o);
    } catch (e) { return raw; }
  };
  const isFresh = (d) => !Object.keys(d.beasts || {}).length && !(d.wallet && d.wallet.totalEarned) && !(d.daily && d.daily.count);
  function describe(raw) { // 衝突視窗要顯示的存檔摘要
    try {
      const o = JSON.parse(raw), n = Object.keys(o.beasts || {}).length;
      return esc(o.profile.nick || "旅人") + "・靈獸 " + n + " 隻・金幣 " + ((o.wallet && o.wallet.coins) || 0);
    } catch (e) { return "（讀不到內容）"; }
  }
  const saveRef = () => db.ref("saves/" + user.uid);
  const myProfileFields = () => {
    const d = Store.get(), b = d.activeId && d.beasts[d.activeId], av = d.profile.avatar;
    return { nick: String(d.profile.nick || "旅人").slice(0, 16), avatar: av >= 1 && av <= 12 ? av : 1, petId: b ? d.activeId : "", petStage: b ? b.stage : 0 };
  };

  /* ---------- 雲端存檔 ---------- */
  async function pushNow(force) {
    if (!S.signedIn || !db || pushing || applying) return;
    const raw = Store.exportCloud(), fp = fpOf(raw);
    if (raw.length > CFG.maxSaveChars) { S.sync = "error"; emit(); return; }
    if (!force && fp === lastFp) { if (!changeCount) setMeta({ dirty: false }); return; }
    pushing = true; const startedAt = changeCount; S.sync = "saving"; emit();
    try {
      await saveRef().set({ data: raw, savedAt: TS, dev: devId });
      const at = (await saveRef().child("savedAt").once("value")).val();
      lastFp = fp; lastPushAt = Date.now();
      setMeta({ uid: user.uid, syncedAt: at, dirty: changeCount !== startedAt });
      S.syncedAt = at; S.sync = "ok";
    } catch (e) { S.sync = "error"; } finally { pushing = false; emit(); }
    if (getMeta().dirty) schedulePush();
  }
  function schedulePush() {
    if (!S.signedIn || pushTimer) return;
    const wait = Math.max(CFG.pushDebounceMs, CFG.pushMinMs - (Date.now() - lastPushAt)); // 頻繁改動時，最多每 20 秒上傳一次
    pushTimer = setTimeout(() => { pushTimer = 0; pushNow(false); }, wait);
  }
  function onLocalChange() {
    if (!S.signedIn || applying) return;
    changeCount++; setMeta({ dirty: true }); schedulePush();
  }

  async function applyRemote(remoteAt, raw) {
    applying = true;
    try {
      if (!Store.replaceRaw(raw)) throw new Error("bad-save");
      if (Store.get().profile.id !== user.uid) Store.commit((d) => { d.profile.id = user.uid; });
      lastFp = fpOf(Store.exportCloud());
      setMeta({ uid: user.uid, syncedAt: remoteAt, dirty: false }); S.syncedAt = remoteAt; S.sync = "ok";
    } finally { applying = false; }
    emit();
    if (opts.onApplied) opts.onApplied(); else location.reload();
  }

  async function conflict(remoteAt, remoteRaw) { // 雲端和這台裝置都有改動：讓玩家選
    const localRaw = Store.exportCloud();
    const pick = await UI.modal("存檔不一樣", "<p>雲端存檔和這台裝置的存檔不同，要用哪一份？（沒選的那份會被蓋掉）</p>" +
      "<p><b>☁️ 雲端</b>：" + describe(remoteRaw) + "</p><p><b>📱 這台裝置</b>：" + describe(localRaw) + "</p>",
      [{ text: "用雲端", value: "cloud" }, { text: "用這台", value: "local", cls: "ghost" }, { text: "先不要", value: null, cls: "ghost" }]);
    if (pick === "cloud") await applyRemote(remoteAt, remoteRaw);
    else if (pick === "local") { await pushNow(true); }
    return pick;
  }

  async function handleRemote(remoteAt) { // 雲端出現比這台裝置記得的更新的版本
    const m = getMeta();
    if (!remoteAt || remoteAt <= (m.syncedAt || 0) || pushing || applying) return;
    const snap = await saveRef().child("data").once("value"), raw = snap.val();
    if (!raw || !Store.verify(raw)) return; // 雲端內容壞掉或被改過：不採用
    const dev = m.dirty ? (await saveRef().child("dev").once("value")).val() : "";
    const core = (s) => { try { const o = JSON.parse(fpOf(s)); for (const id in o.beasts) { delete o.beasts[id].hunger; delete o.beasts[id].mood; delete o.beasts[id].dirty; } return JSON.stringify(o); } catch (e) { return s; } };
    if (m.dirty && (dev === devId || core(raw) === core(Store.exportCloud()))) { setMeta({ uid: user.uid, syncedAt: remoteAt }); schedulePush(); return; } // 多半是切出畫面時上傳到一半
    if (!m.dirty) await applyRemote(remoteAt, raw);
    else if (conflictShownFor !== remoteAt) { conflictShownFor = remoteAt; await conflict(remoteAt, raw); }
  }

  function startCloud() {
    if (cloudStarted) return; cloudStarted = true;
    Store.onChange(onLocalChange);
    saveRef().child("savedAt").once("value").then((snap) => {
      if (!snap.val()) return pushNow(true);            // 這個帳號還沒有雲端存檔：把這台裝置的存上去
      if (getMeta().dirty) schedulePush();              // 上次還沒上傳的改動，補傳
    }).catch(() => {});
    if (opts.pull) saveRef().child("savedAt").on("value", (s) => { if (s.val()) handleRemote(s.val()).catch(() => {}); }); // 別台裝置存了新進度就會通知這裡
    document.addEventListener("visibilitychange", () => { if (document.hidden && getMeta().dirty) pushNow(false); });
    window.addEventListener("pagehide", () => { if (getMeta().dirty) pushNow(false); });
  }

  /* ---------- 公開資料與好友碼 ---------- */
  function randomCode() { let c = ""; for (let i = 0; i < 6; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]; return c; }
  async function claimCode() {
    for (let i = 0; i < 12; i++) {
      const c = randomCode(), r = await db.ref("friendCodes/" + c).transaction((cur) => (cur === null ? user.uid : undefined));
      if (r.committed && r.snapshot.val() === user.uid) return c;
    }
    throw new Error("no-code");
  }
  async function publishProfile(force) {
    if (!S.signedIn || !S.code) return;
    const f = myProfileFields(), key = JSON.stringify(f);
    if (!force && key === profileKey) return;
    profileKey = key;
    await db.ref("profiles/" + user.uid).update(Object.assign({ code: S.code, online: true, lastSeen: TS }, f));
  }
  async function ensureProfile() {
    const ref = db.ref("profiles/" + user.uid), p = (await ref.once("value")).val() || {};
    S.code = /^[A-Z2-9]{6}$/.test(p.code || "") ? p.code : await claimCode();
    await publishProfile(true);
    if (!profileHooked) {
      profileHooked = true;
      db.ref(".info/connected").on("value", (s) => {
        if (!s.val()) return;
        ref.update({ online: true });
        ref.child("online").onDisconnect().set(false);
        ref.child("lastSeen").onDisconnect().set(TS);
      });
      Store.onChange(() => { clearTimeout(ptTimer); ptTimer = setTimeout(() => publishProfile(false).catch(() => {}), 2000); }); // 暱稱、頭像、出戰靈獸有變就更新公開資料
    }
    emit();
  }

  /* ---------- 好友 ---------- */
  function watchProfile(id) {
    if (watchers[id]) return;
    const r = db.ref("profiles/" + id), h = r.on("value", (s) => { if (S.friends[id]) { S.friends[id].profile = s.val() || null; emit(); } });
    watchers[id] = () => r.off("value", h);
  }
  function startSocial() {
    if (socialOn || !S.signedIn) return; socialOn = true;
    const me = user.uid, listen = (path, fn) => { const r = db.ref(path), h = r.on("value", (s) => fn(s.val() || {})); offs.push(() => r.off("value", h)); };
    listen("friends/" + me, (v) => {
      const next = {};
      Object.keys(v).forEach((id) => { next[id] = { state: v[id] === true ? "friend" : "pending", profile: (S.friends[id] || {}).profile || null }; watchProfile(id); });
      Object.keys(watchers).forEach((id) => { if (!next[id]) { watchers[id](); delete watchers[id]; } });
      S.friends = next; emit();
    });
    listen("friendReq/" + me, (v) => { S.requests = v; emit(); });
    listen("friendAcc/" + me, (v) => Object.keys(v).forEach(async (from) => { // 對方接受了我送出的邀請（我這邊要有「等待中」的紀錄才採用）
      const cur = (await db.ref("friends/" + me + "/" + from).once("value")).val();
      if (cur === false) await db.ref("friends/" + me + "/" + from).set(true);
      db.ref("friendAcc/" + me + "/" + from).remove();
    }));
    listen("friendDel/" + me, (v) => Object.keys(v).forEach((from) => { db.ref("friends/" + me + "/" + from).remove(); db.ref("friendDel/" + me + "/" + from).remove(); }));
    listen("invites/" + me, (v) => {
      const now = Date.now(), fresh = {};
      Object.keys(v).forEach((from) => { const it = v[from]; if (it && now - (it.ts || 0) < CFG.inviteTtlMs && now - (it.ts || 0) > -60e3) fresh[from] = it; else db.ref("invites/" + me + "/" + from).remove(); });
      const added = Object.keys(fresh).filter((k) => !S.invites[k] || S.invites[k].ts !== fresh[k].ts);
      S.invites = fresh; emit();
      added.forEach((k) => inviteSubs.forEach((f) => { try { f(k, fresh[k]); } catch (e) {} }));
    });
  }

  async function addByCode(raw) {
    if (!S.signedIn) throw new Error("not-signed-in");
    const code = String(raw || "").toUpperCase().replace(/[^A-Z2-9]/g, "");
    if (code.length !== 6) throw new Error("bad-code");
    if (code === S.code) throw new Error("self");
    const target = (await db.ref("friendCodes/" + code).once("value")).val();
    if (!target) throw new Error("no-user");
    if (target === user.uid) throw new Error("self");
    const cur = S.friends[target];
    if (cur && cur.state === "friend") throw new Error("already");
    if (cur && cur.state === "pending") throw new Error("pending");
    if (Object.keys(S.friends).length >= CFG.maxFriends) throw new Error("full");
    const prof = (await db.ref("profiles/" + target).once("value")).val() || {};
    if (S.requests[target]) { await accept(target); return { uid: target, nick: prof.nick || "旅人", accepted: true }; } // 對方已經先邀請我：直接成為好友
    const f = myProfileFields();
    await db.ref("friends/" + user.uid + "/" + target).set(false);
    await db.ref("friendReq/" + target + "/" + user.uid).set({ nick: f.nick, avatar: f.avatar, ts: TS });
    return { uid: target, nick: prof.nick || "旅人", accepted: false };
  }
  async function accept(from) {
    await db.ref("friends/" + user.uid + "/" + from).set(true);
    await db.ref("friendAcc/" + from + "/" + user.uid).set({ ts: TS });
    await db.ref("friendReq/" + user.uid + "/" + from).remove();
  }
  const decline = (from) => db.ref("friendReq/" + user.uid + "/" + from).remove();
  async function removeFriend(id) {
    const wasPending = S.friends[id] && S.friends[id].state === "pending";
    await db.ref("friends/" + user.uid + "/" + id).remove();
    if (wasPending) await db.ref("friendReq/" + id + "/" + user.uid).remove(); // 取消還沒被接受的邀請
    else await db.ref("friendDel/" + id + "/" + user.uid).set({ ts: TS });     // 通知對方把我也移除
  }

  /* ---------- 邀請好友一起玩 ---------- */
  async function invite(friendId) {
    if (!S.signedIn) throw new Error("not-signed-in");
    const room = Net.code(), meta = Net.meta();
    if (!room || !meta) throw new Error("no-room");
    await db.ref("invites/" + friendId + "/" + user.uid).set({ room, game: meta.game, nick: myProfileFields().nick, ts: TS });
  }
  const dismissInvite = (from) => db.ref("invites/" + user.uid + "/" + from).remove();

  /* ---------- 註冊、登入、登出 ---------- */
  async function afterSignIn() {
    user = firebase.auth().currentUser; Net.resetAuth();
    S.signedIn = !!user && !user.isAnonymous; S.username = S.signedIn ? nameOfEmail(user.email) : ""; S.uid = user ? user.uid : "";
    if (!S.signedIn) { emit(); return; }
    startCloud(); await ensureProfile();
    if (opts.social) startSocial();
    emit();
  }
  async function signUp(name, password) { // 把目前的訪客升級成帳號：uid 不變，所以現在的存檔、房間身分都不變
    if (!db) throw new Error("no-firebase");
    if (!NAME_RE.test(normName(name))) throw new Error("bad-username");
    await Net.auth();
    const u = firebase.auth().currentUser;
    if (!u) throw new Error("no-firebase");
    if (!u.isAnonymous) throw new Error("auth/requires-recent-login");
    try { await u.linkWithCredential(firebase.auth.EmailAuthProvider.credential(toEmail(name), password)); }
    catch (e) { throw Object.assign(new Error(e.code || e.message), { code: e.code }); }
    setMeta({ uid: u.uid, syncedAt: 0, dirty: true });
    await afterSignIn(); await pushNow(true);
  }
  async function signIn(name, password) { // 登入既有帳號：決定用雲端還是這台裝置的存檔
    if (!db) throw new Error("no-firebase");
    if (!normName(name).includes("@") && !NAME_RE.test(normName(name))) throw new Error("bad-username");
    try { await firebase.auth().signInWithEmailAndPassword(toEmail(name), password); }
    catch (e) { throw Object.assign(new Error(e.code || e.message), { code: e.code }); }
    user = firebase.auth().currentUser; Net.resetAuth();
    const snap = await db.ref("saves/" + user.uid).once("value"), cloud = snap.val(), local = Store.get();
    const goLocal = async () => { // 用這台裝置的存檔蓋掉雲端（syncedAt 先設成雲端目前的版本，才不會又跳出衝突視窗）
      Store.commit((d) => { d.profile.id = user.uid; });
      setMeta({ uid: user.uid, syncedAt: (cloud && cloud.savedAt) || 0, dirty: true }); await afterSignIn(); await pushNow(true);
    };
    if (!cloud || !cloud.data || !Store.verify(cloud.data)) { await goLocal(); return { used: "local" }; }
    const useCloud = async () => { setMeta({ uid: user.uid, syncedAt: cloud.savedAt, dirty: false }); await afterSignIn(); await applyRemote(cloud.savedAt, cloud.data); };
    if (isFresh(local)) { await useCloud(); return { used: "cloud" }; } // 這台裝置是全新的：直接用雲端
    const pick = await UI.modal("要用哪份存檔？", "<p>這台裝置已經有進度，而這個帳號的雲端也有存檔。沒選的那份會被蓋掉。</p>" +
      "<p><b>☁️ 雲端</b>：" + describe(cloud.data) + "</p><p><b>📱 這台裝置</b>：" + describe(Store.exportCloud()) + "</p>",
      [{ text: "用雲端", value: "cloud" }, { text: "用這台", value: "local", cls: "ghost" }, { text: "取消登入", value: null, cls: "ghost" }]);
    if (pick === "cloud") { await useCloud(); return { used: "cloud" }; }
    if (pick === "local") { await goLocal(); return { used: "local" }; }
    await firebase.auth().signOut(); Net.resetAuth(); user = null; S.signedIn = false; emit(); await Net.auth().catch(() => {});
    return { used: null };
  }
  async function signOut() {
    if (!S.signedIn) return;
    if (Net.code()) { try { await Net.leave(); } catch (e) {} }
    if (getMeta().dirty) await pushNow(true);
    if (getMeta().dirty) throw Object.assign(new Error("sync-failed"), { code: "sync-failed" }); // 還有沒上傳的進度，先不要登出
    try { db.ref("profiles/" + user.uid).update({ online: false, lastSeen: TS }); } catch (e) {}
    await firebase.auth().signOut();
    Store.wipe(); try { localStorage.removeItem(META_KEY); } catch (e) {}
    location.replace("index.html");
  }
  async function changePassword(oldPw, newPw) { // 沒有「忘記密碼」可以找回，所以提供登入後改密碼（要先輸入舊密碼確認是本人）
    if (!S.signedIn) throw new Error("not-signed-in");
    if (oldPw === newPw) throw new Error("same-password");
    try {
      await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, oldPw));
      await user.updatePassword(newPw);
    } catch (e) { throw Object.assign(new Error(e.code || e.message), { code: e.code }); }
  }
  async function syncNow() { if (!S.signedIn) return; await pushNow(true); if (opts.pull) { const s = await saveRef().child("savedAt").once("value"); await handleRemote(s.val()); } }

  const firstUser = () => new Promise((res) => { const off = firebase.auth().onAuthStateChanged((u) => { off(); res(u); }); });
  async function init(o) {
    opts = Object.assign({}, window.ACCOUNT_OPTS || {}, o || {});
    if (!window.FIREBASE_READY || typeof firebase === "undefined" || typeof firebase.auth !== "function") { emit(); return; }
    if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
    if (!opts.always) { // 單人遊戲頁：訪客不需要連線；有登入帳號才連上雲端同步進度
      const u = await firstUser(); if (!u || u.isAnonymous) { emit(); return; }
    }
    if (!Net.ready()) { emit(); return; }
    db = firebase.database(); TS = firebase.database.ServerValue.TIMESTAMP; S.available = true;
    try { await Net.auth(); } catch (e) { emit(); return; }
    ERR["full"] = "好友人數已達上限（" + CFG.maxFriends + " 位）";
    S.ready = true; await afterSignIn();
  }

  return { state: S, init, on: (f) => subs.push(f), onInvite: (f) => inviteSubs.push(f), errText, describe,
    signUp, signIn, signOut, changePassword, syncNow, addByCode, accept, decline, removeFriend, invite, dismissInvite, CFG };
})();
/* 載入後自動啟動（頁面可以先設定 window.ACCOUNT_OPTS，並在這之前用 Account.on / Account.onInvite 訂閱） */
setTimeout(() => Account.init().catch(() => {}), 0);
