/* ===== training.js (1/3) 骨架 + 摸頭猜心 ===== */
"use strict";
/* 注意：這個檔案不宣告 $、esc 這類名字，避免和頁面或 common.js 的宣告撞名
   約定：每個小遊戲是 TrainGames[kind] = (api) => { ... }，結束時呼叫 api.finish(結果, 結束文字, 毫秒) */
const TrainGames = {};
const Training = (() => {
  let run = null;
  const q = (s, r) => (r || document).querySelector(s);

  function cleanup() { // 清掉計時器、事件、畫面（放棄、切頁籤、結束都走這裡）
    if (!run) return;
    const r = run; run = null;
    cancelAnimationFrame(r.raf); r.timers.forEach(clearTimeout); r.offs.forEach((f) => f());
    r.ctx.area.innerHTML = ""; r.ctx.controls.innerHTML = ""; r.ctx.score.textContent = "";
  }

  function start(kind, ctx, done) {
    cleanup();
    const me = { ctx, done, raf: 0, timers: [], offs: [], over: false, last: 0 };
    run = me;
    const alive = () => run === me && !me.over;
    const api = {
      area: ctx.area, controls: ctx.controls, beast: ctx.beast,
      q: (s) => q(s, ctx.area), over: () => !alive(),
      setScore: (t) => { if (run === me) ctx.score.textContent = t; },
      after(fn, ms) { const id = setTimeout(() => { if (alive()) fn(); }, ms); me.timers.push(id); return id; },
      on(el, ev, fn) { el.addEventListener(ev, fn); me.offs.push(() => el.removeEventListener(ev, fn)); },
      /* 影格迴圈：fn(dt 秒)。dt 最多 0.05 秒，所以切到別的分頁再回來遊戲只是暫停，不會一次跳很多 */
      loop(fn) {
        me.last = performance.now();
        const tick = (now) => {
          if (!alive()) return;
          const dt = Math.min(0.05, Math.max(0, (now - me.last) / 1000)); me.last = now;
          fn(dt);
          if (alive()) me.raf = requestAnimationFrame(tick);
        };
        me.raf = requestAnimationFrame(tick);
      },
      msg(text) { // 畫面中央的大字提示；傳空字串就移除
        let el = q(".train-msg", ctx.area);
        if (!text) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement("div"); el.className = "train-msg"; ctx.area.appendChild(el); }
        el.textContent = text;
      },
      pet(el, mood) { UI.renderBeast(el, ctx.beast.id, ctx.beast.stage, mood || 80, { still: true }); }, // 把玩家的靈獸畫進 el（和全站同一個外觀函式）
      /* 說明 + 開始按鈕：玩家按了才真正開始，避免一進來就被手忙腳亂 */
      ready(text, go) {
        ctx.controls.innerHTML = '<p class="dim center">' + esc(text) + '</p><button class="btn grass block">▶ 開始</button>';
        api.on(q("button", ctx.controls), "click", () => { ctx.controls.innerHTML = ""; go(); });
      },
      /* 結束：先顯示一句結果，過一下才呼叫 done。呼叫 done 之前 running() 已經是 false */
      finish(res, text, ms) {
        if (!alive()) return;
        me.over = true; cancelAnimationFrame(me.raf); api.msg(text || "");
        me.timers.push(setTimeout(() => { if (run !== me) return; cleanup(); done(res); }, ms || 900));
      }
    };
    const game = TrainGames[kind];
    if (!game) { api.msg("這個訓練還沒準備好"); return; }
    game(api);
  }

  return { start, stop: cleanup, running: () => !!run,
    tier: (score, mid, high) => (score >= high ? 2 : score >= mid ? 1 : 0) }; // 分數換成成績：0 普通 / 1 良好 / 2 完美
})();

/* ===== 💗 摸頭猜心：記住牠的心願順序，再依序點出來（共 3 關，過 2 關算猜對） ===== */
TrainGames.guess = (api) => {
  const ICONS = ["🍓", "⚽", "💤"], LEN = [2, 3, 4];
  let round = 0, won = 0, seq = [], pos = 0, listening = false;
  api.area.innerHTML = '<div class="center" style="padding-top:16px"><div id="tgPet" style="font-size:64px;min-height:72px"></div><div class="bubble" id="tgBub">？</div></div>';
  api.pet(api.q("#tgPet"));
  const bub = api.q("#tgBub");

  function nextRound() {
    if (round >= LEN.length) return api.finish({ correct: won >= 2 }, won >= 2 ? "全部記住了！💗" : "再加油！", 900);
    seq = Array.from({ length: LEN[round] }, () => Math.floor(Math.random() * ICONS.length)); pos = 0; listening = false;
    api.setScore("第 " + (round + 1) + "/" + LEN.length + " 關"); api.controls.innerHTML = ""; bub.textContent = "看好囉…";
    let i = 0;
    const step = () => {
      if (i >= seq.length) { bub.textContent = "？"; showButtons(); listening = true; return; }
      bub.textContent = ICONS[seq[i++]];
      api.after(() => { bub.textContent = "·"; api.after(step, 220); }, 650);
    };
    api.after(step, 800);
  }
  function showButtons() {
    api.controls.innerHTML = '<div class="guess-btns">' + ICONS.map((e, i) => '<button class="btn" data-i="' + i + '">' + e + "</button>").join("") + "</div>";
  }
  api.on(api.controls, "click", (e) => {
    const b = e.target.closest("[data-i]"); if (!b || !listening || api.over()) return;
    const i = Number(b.dataset.i);
    if (i !== seq[pos]) { listening = false; bub.textContent = "✖"; return api.finish({ correct: won >= 2 }, "猜錯了…", 900); }
    bub.textContent = ICONS[i]; pos++;
    if (pos >= seq.length) { listening = false; won++; round++; bub.textContent = "✔"; api.after(nextRound, 700); }
  });
  api.ready("牠會在泡泡裡想著一串心願（🍓 ⚽ 💤），記住順序，再依序點出來！", nextRound);
};

/* ===== training.js (2/3) 🍃 風鈴閃避 / 🌳 年輪蓄力 ===== */

/* 🍃 風鈴閃避：點想去的軌道，閃開花瓣、接住星星。30 秒，3 條命；成績看接到幾顆星 */
TrainGames.spd = (api) => {
  const DUR = 30, ITEM = 28, RUN_H = 46, BASE_B = 26; // 秒數 / 落下物大小 / 靈獸高度 / 靈獸離地高度
  api.area.innerHTML = '<div class="lane-field"><div class="lane" data-lane="0"></div><div class="lane" data-lane="1"></div><div class="lane" data-lane="2"></div></div>' +
    '<div class="runner" id="tsRun" style="pointer-events:none"></div>';
  const run = api.q("#tsRun"); api.pet(run);
  let lane = 1, t = 0, spawnT = 0.6, lives = 3, stars = 0, started = false; const items = [];
  const H = () => api.area.clientHeight || 280;
  const place = () => { run.style.left = lane * 33.333 + "%"; };
  const hud = () => api.setScore("❤️".repeat(Math.max(0, lives)) + "　⭐ " + stars + "　⏱ " + Math.max(0, Math.ceil(DUR - t)));
  place(); hud();
  api.on(api.area, "pointerdown", (e) => { // 點到哪一條軌道，靈獸就移到那一條
    const l = e.target.closest("[data-lane]");
    if (l && started && !api.over()) { lane = Number(l.dataset.lane); place(); }
  });
  function spawn() {
    const l = Math.floor(Math.random() * 3), star = Math.random() < 0.38, el = document.createElement("div");
    el.className = "drop"; el.style.cssText = "pointer-events:none;top:-30px;left:" + l * 33.333 + "%";
    el.textContent = star ? "⭐" : Math.random() < 0.5 ? "🌸" : "🍂";
    api.area.appendChild(el); items.push({ el, lane: l, y: -30, star });
  }
  function hit(it) {
    it.el.remove();
    if (it.star) { stars++; UI.floatNum(api.area, "+1", "note"); }
    else { lives--; UI.floatNum(api.area, "撞到！", ""); api.area.classList.add("flash"); api.after(() => api.area.classList.remove("flash"), 300); }
  }
  api.ready("點想去的軌道，靈獸就會移過去。閃開 🌸🍂，接住 ⭐！共 30 秒，有 3 條命。", () => {
    started = true;
    api.loop((dt) => {
      t += dt; spawnT -= dt;
      if (spawnT <= 0) { spawnT = Math.max(0.32, 0.6 - t / 90); spawn(); } // 越到後面越密
      const v = 150 + t * 3.5, h = H(), rt = h - BASE_B - RUN_H; // 落下速度越來越快；rt = 靈獸頂端
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i]; it.y += v * dt; it.el.style.top = it.y + "px";
        if (it.lane === lane && it.y + ITEM > rt + 8 && it.y < rt + RUN_H - 8) { hit(it); items.splice(i, 1); continue; }
        if (it.y > h) { it.el.remove(); items.splice(i, 1); }
      }
      hud();
      if (lives <= 0) return api.finish({ tier: Training.tier(stars, 12, 20) }, "撞太多次了…", 1000);
      if (t >= DUR) api.finish({ tier: Training.tier(stars, 12, 20) }, "時間到！接到 " + stars + " 顆星", 1000);
    });
  });
};

/* 🌳 年輪蓄力：年輪光圈由外向內縮，縮到金圈時點「施法」。共 5 輪，滿分 15 */
TrainGames.atk = (api) => {
  const ROUNDS = 5, DURS = [1.8, 1.6, 1.45, 1.3, 1.15], GOLD = 0.38; // 每輪光圈縮完的秒數（越來越快）/ 金圈位置（縮放比例）
  api.area.innerHTML = '<div class="ring-box"><i class="r-out"></i><i class="r-gold"></i><i class="r-shrink" id="taRing"></i></div><div class="ring-pet" id="taPet"></div>';
  api.pet(api.q("#taPet"));
  const ring = api.q("#taRing");
  let round = 0, total = 0, s = 1, t = 0, live = false;
  const pts = (d) => (d <= 0.05 ? 3 : d <= 0.12 ? 2 : d <= 0.24 ? 1 : 0); // 離金圈越近分數越高
  const hud = () => api.setScore("第 " + Math.min(round + 1, ROUNDS) + "/" + ROUNDS + " 輪　得分 " + total);

  function startRound() { s = 1; t = 0; live = true; ring.style.setProperty("--s", 1); api.msg(""); hud(); }
  function resolve(p, text) {
    live = false; total += p; round++;
    UI.floatNum(api.area, p ? "+" + p : "0", p === 3 ? "crit" : "note");
    if (round >= ROUNDS) return api.finish({ tier: Training.tier(total, 7, 12) }, text + "　合計 " + total + " 分", 1100);
    api.msg(text); hud(); api.after(startRound, 800);
  }
  function tap() {
    if (!live || api.over()) return;
    const d = Math.abs(s - GOLD), p = pts(d);
    resolve(p, p === 3 ? "完美！" : p === 2 ? "不錯！" : p === 1 ? "普通" : s > GOLD ? "太早了" : "差一點");
  }
  api.ready("年輪光圈會慢慢縮小，縮到金色圈圈的位置時，按「施法」！共 5 輪。", () => {
    api.controls.innerHTML = '<button class="btn coral block" id="taBtn" style="min-height:64px">✨ 施法</button>';
    api.on(api.controls.querySelector("#taBtn"), "pointerdown", tap);
    api.on(api.area, "pointerdown", tap); // 點畫面也可以
    startRound();
    api.loop((dt) => {
      if (!live) return;
      t += dt; s = 1 - t / DURS[round];
      ring.style.setProperty("--s", Math.max(0, s));
      if (s <= 0) resolve(0, "錯過了…");
    });
  });
};

/* ===== training.js (3/3) 🪨 岩盤守護 ===== */

/* 🪨 岩盤守護：岩塊從上、左、右飛來，在它快撞到時點對應方向的盾牌。共 10 顆、3 條命
   每顆：擋住 1 分、在最後一刻擋住（完美）2 分；連擊到 5、10 各加 1 分。亂按會有短暫冷卻 */
TrainGames.def = (api) => {
  const N = 10, DIRS = ["L", "U", "R"], ARROW = { L: "⬅️", U: "⬆️", R: "➡️" };
  api.area.innerHTML = '<div class="guard-pet" id="tdPet"></div>';
  api.pet(api.q("#tdPet"));
  let t = 0, spawned = 0, nextAt = 0.8, lives = 3, score = 0, combo = 0, fin = 0, lock = 0; const rocks = [];
  const W = () => api.area.clientWidth || 320, H = () => api.area.clientHeight || 280;
  const center = () => ({ x: W() / 2, y: H() - 62 });
  const from = (dir) => { const c = center(); return dir === "L" ? { x: -24, y: c.y } : dir === "R" ? { x: W() + 24, y: c.y } : { x: c.x, y: -24 }; };
  const hud = () => api.setScore("❤️".repeat(Math.max(0, lives)) + "　🛡 " + score + "　連擊 " + combo);

  function spawn() {
    const dir = DIRS[Math.floor(Math.random() * 3)], el = document.createElement("div"), s = from(dir);
    el.className = "rock"; el.dataset.dir = dir; el.textContent = "🪨"; el.style.cssText = "pointer-events:none;left:" + s.x + "px;top:" + s.y + "px";
    api.area.appendChild(el);
    rocks.push({ el, dir, born: t, T: 1.5 - (0.5 * spawned) / (N - 1), s, p: 0 }); // 岩塊越來越快：1.5 秒 → 1.0 秒
    spawned++;
  }
  function settle() { // 有人結束一顆岩塊後：看是不是全部結束
    fin++; hud();
    if (lives <= 0) api.finish({ tier: Training.tier(score, 12, 18) }, "撐不住了…", 1000);
    else if (fin >= N) api.finish({ tier: Training.tier(score, 12, 18) }, "守住了！得 " + score + " 分", 1000);
  }
  function block(dir) {
    if (lock > 0 || api.over()) return;
    const hit = rocks.filter((r) => r.dir === dir && r.p >= 0.6).sort((a, b) => b.p - a.p)[0]; // 這個方向最靠近的岩塊（要進入最後 40% 才擋得到）
    if (!hit) { combo = 0; lock = 0.4; hud(); UI.floatNum(api.area, "擋空了", ""); return; } // 亂按：連擊歸零並短暫無法操作
    rocks.splice(rocks.indexOf(hit), 1); hit.el.remove();
    const perfect = hit.p >= 0.85;
    score += perfect ? 2 : 1; combo++;
    if (combo === 5 || combo === 10) { score++; UI.floatNum(api.area, "連擊 " + combo + "！+1", "crit"); }
    else UI.floatNum(api.area, perfect ? "完美！" : "擋住", perfect ? "crit" : "note");
    settle();
  }
  api.ready("岩塊會從上、左、右飛來！在快撞到靈獸時，點對應方向的盾牌。共 10 顆，有 3 條命。亂按會失去連擊。", () => {
    api.controls.innerHTML = '<div class="guard-btns">' + DIRS.map((d) => '<button class="btn" data-dir="' + d + '">🛡️' + ARROW[d] + "</button>").join("") + "</div>";
    const btns = api.controls.querySelectorAll("[data-dir]");
    api.on(api.controls, "pointerdown", (e) => { const b = e.target.closest("[data-dir]"); if (b) block(b.dataset.dir); });
    hud();
    api.loop((dt) => {
      t += dt; lock = Math.max(0, lock - dt);
      btns.forEach((b) => b.classList.toggle("disabled", lock > 0));
      if (spawned < N && t >= nextAt) { spawn(); nextAt = t + 1.0 - (0.15 * spawned) / (N - 1); }
      const c = center();
      for (let i = rocks.length - 1; i >= 0; i--) {
        const r = rocks[i]; r.p = (t - r.born) / r.T;
        r.el.style.left = r.s.x + (c.x - r.s.x) * Math.min(1, r.p) + "px"; r.el.style.top = r.s.y + (c.y - r.s.y) * Math.min(1, r.p) + "px";
        if (r.p >= 1) { // 撞到了
          rocks.splice(i, 1); r.el.remove(); lives--; combo = 0;
          UI.floatNum(api.area, "撞到！", ""); api.area.classList.add("flash"); api.after(() => api.area.classList.remove("flash"), 300);
          settle(); if (api.over()) return;
        }
      }
    });
  });
};