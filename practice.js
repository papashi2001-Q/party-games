/* ===== practice.js (1/3) 擂台單人練習賽：建立電腦對手 / AI 出招（純函式，不碰畫面，可在 Node 測試）=====
   載入順序：beasts.js → common.js → battle.js → practice.js（Node 模擬只需要 beasts.js → battle.js → practice.js）
   難度與獎勵數值全部在 beasts.js 的 PRACTICE，這個檔案不放任何數值 */

const prLevel = (key) => PRACTICE.levels[key] || PRACTICE.levels[PRACTICE.default];

/* 建立電腦對手的快照：階段與你相同；難度決定特訓值、技能格數、有沒有本命技 */
function prBuildFoe(mine, key, foeId, rnd) {
  const lv = prLevel(key), ids = BEASTS.map((b) => b.id);
  const id = ids.includes(foeId) ? foeId : ids[Math.floor(rnd() * ids.length)];
  const stage = mine.stage, t = Math.round(TRAIN_CAP[stage] * lv.train);
  const slots = Math.max(1, (SKILL_SLOTS[stage] || 1) - lv.slotCut);
  const pool = Object.keys(SKILLS).filter((k) => SKILLS[k].tier === "basic"), sk = [];
  if (lv.native) sk.push(BEAST_MAP[id].native);
  while (sk.length < slots) { const c = pool[Math.floor(rnd() * pool.length)]; if (!sk.includes(c)) sk.push(c); }
  return { id, stage, trained: { atk: t, def: t, spd: t }, skills: sk.slice(0, slots) };
}

/* 難度的能力倍率：開局後直接乘在電腦那一方的 HP／攻／防／速上 */
function prApplyMul(f, m) {
  f.maxHp = Math.round(f.maxHp * m); f.hp = f.maxHp;
  ["atk", "def", "spd"].forEach((k) => { f.base[k] = Math.max(1, Math.round(f.base[k] * m)); });
}

/* 預判：對每個我方招式，模擬「對方各種招式」一回合後的血量差，取平均分最高的。
   模擬用的是另一組隨機種子，不會偷看真正這回合的亂數結果；對方的招式權重＝一般 AI 會選的招式比較重 */
function prLook(B, seat, sims, rnd) {
  const foeSeat = seat === "a" ? "b" : "a", mine = legalMoves(B[seat]).filter((m) => m.ok), theirs = legalMoves(B[foeSeat]).filter((m) => m.ok);
  if (!mine.length || !theirs.length) return null;
  const guess = aiMove(B, foeSeat);
  const score = (R) => hpPct(R[seat]) - hpPct(R[foeSeat]) + (R.over ? (R.winner === seat ? 100 : R.winner === "" ? 0 : -100) : 0);
  let best = null;
  for (const m of mine) {
    let tot = 0, wsum = 0;
    for (const t of theirs) {
      const w = t.id === guess ? 3 : 1;
      for (let k = 0; k < sims; k++) {
        const S = Object.assign({}, B, { seed: "pr" + Math.floor(rnd() * 1e9) + ":" + k });
        const R = playTurn(S, seat === "a" ? m.id : t.id, seat === "a" ? t.id : m.id).B;
        tot += score(R) * w; wsum += w;
      }
    }
    if (!best || tot / wsum > best.s) best = { id: m.id, s: tot / wsum };
  }
  return best ? best.id : null;
}

/* 電腦這回合的出招：暈眩直接普攻 → 預判（地獄）→ 依 brain 機率用打分數 AI → 否則隨機（技能 3、普攻 2、防禦 1，血低於 30% 防禦 3） */
function prChoose(B, seat, lv, rnd) {
  const f = B[seat];
  if (f.stun) return "ATK";
  if (lv.look > 0) { const m = prLook(B, seat, lv.look, rnd); if (m) return m; }
  if (rnd() < lv.brain) return aiMove(B, seat);
  const low = hpPct(f) < 30, bag = [];
  legalMoves(f).filter((m) => m.ok).forEach((m) => {
    const w = m.skill ? 3 : m.id === "ATK" ? 2 : low ? 3 : 1;
    for (let i = 0; i < w; i++) bag.push(m.id);
  });
  return bag[Math.floor(rnd() * bag.length)];
}

/* ===== practice.js (2/3) 單人練習賽：開局 / 連線替身 / 電腦出招 =====
   arena.html 的 init() 偵測到網址有 solo=1 就呼叫 startPractice()。
   做法：不改動 arena.html 的回合流程，只把 Net.pickMove / Net.commitTurn 換成「寫進本機 duel 物件」的版本，
   所以出招、定案、演出、倒數逾時、重播全部沿用原本的程式 */
let PRACTICE_ON = false, prKey = "normal", prFoePref = "", prTok = 0;

function startPractice() {
  const qs = new URLSearchParams(location.search);
  PRACTICE_ON = true;
  prKey = PRACTICE.levels[qs.get("ai")] ? qs.get("ai") : PRACTICE.default;
  prFoePref = qs.get("foe") || "";
  Object.assign(Net, { pickMove: prPick, commitTurn: prCommit }); // 這個頁面只有練習賽，不會連線，直接替換
  document.querySelector("h1").textContent = "⚔️ 神獸擂台・練習賽";
  $("#btnAgain").onclick = () => prNewMatch();
  $("#btnLobby").onclick = () => { location.href = "index.html"; };
  $("#btnExit").onclick = async () => {
    if (started && !over && !(await UI.confirmBox("離開練習賽", "戰鬥還沒結束，離開不會有獎勵，也沒有任何損失。確定要離開嗎？"))) return;
    location.href = "index.html";
  };
  refreshAgain = () => { const b = $("#btnAgain"); b.textContent = "🔁 再練一場"; b.classList.remove("disabled"); }; // 蓋掉連線版的「等房主」
  prNewMatch();
}

/* 開一場新的：用目前前台靈獸當我方，重新抽電腦對手 */
function prNewMatch() {
  ++prTok; ++matchTok; stopTurnTimers();
  const mine = parseSnapshot(Beasts.snapshot(Store.get().activeId));
  if (!mine) return toLobby("你的靈獸還不能出戰（要幼年期以上，並學會至少 1 個技能）", 2500);
  const lv = prLevel(prKey), foe = prBuildFoe(mine, prKey, prFoePref, Math.random);
  ctx = { round: Date.now(), seed: Math.floor(Math.random() * 2147483647), t0: Date.now(), settled: false };
  seat = "a"; started = true; over = false; selected = null; locked = false; lastApplied = 0; offlineSince = 0;
  duel = { ua: myUid(), ub: "cpu" };
  B = newBattle(mine, foe, ctx.seed, Store.get().profile.nick, lv.emoji + "電腦");
  prApplyMul(B.b, lv.statMul);
  $("#resultBox").classList.add("hidden"); resetField();
  $("#roomTag").textContent = lv.emoji + " 練習・" + lv.name; $("#roomTag").classList.remove("hidden");
  $("#stageNote").textContent = "電腦難度「" + lv.name + "」：" + lv.desc;
  $("#stageNote").classList.remove("hidden");
  setInfo("練習賽開始！⚔️");
  renderField(); beginTurn();
}

/* 我出招（寫進 pa）→ 電腦「思考」一下再出招（寫進 pb）。電腦只看目前戰場狀態，不會偷看你選了什麼 */
function prPick(s, turn, move) {
  duel["p" + s] = turn + ":" + move;
  const tok = prTok, fs = s === "a" ? "b" : "a";
  if (!parsePick(duel["p" + fs], turn)) {
    const lo = PRACTICE.thinkMs[0], hi = PRACTICE.thinkMs[1];
    setTimeout(() => {
      if (tok !== prTok || !started || over || !B || B.turn !== turn) return;
      duel["p" + fs] = turn + ":" + prChoose(B, fs, prLevel(prKey), Math.random);
      onDuelUpdate();
    }, lo + Math.random() * (hi - lo));
  }
  setTimeout(() => { if (tok === prTok && started && !over) onDuelUpdate(); }, 0);
  return Promise.resolve();
}

/* 定案：和 Net.commitTurn 同樣的規則（累積字串、同一回合只收一次） */
function prCommit(turn, a, b) {
  const cur = duel.c || "", last = cur ? parseInt(cur.slice(cur.lastIndexOf(";") + 1), 10) : 0;
  if (last >= turn) return Promise.resolve();
  duel.c = (cur ? cur + ";" : "") + turn + ":" + a + "|" + b;
  const tok = prTok;
  setTimeout(() => { if (tok === prTok && started && !over) onDuelUpdate(); }, 0);
  return Promise.resolve();
}

/* ===== practice.js (3/3) 結算 / 獎勵 ===== */
/* arena.html 的 endMatch() 第一行會呼叫這裡（練習賽不寫戰績，不影響擂台勝負紀錄） */
function practiceEnd() {
  if (!ctx || ctx.settled) return;
  ctx.settled = true; over = true; stopTurnTimers();
  const w = B.winner, draw = w === "", win = w === seat, lv = prLevel(prKey);
  const seconds = Math.max(0, Math.round((Date.now() - (ctx.t0 || Date.now())) / 1000));
  let lines;
  if (!PRACTICE.rewardOn) lines = ["練習賽不給獎勵"];
  else {
    const rw = win ? lv.reward.win : draw ? lv.reward.draw : lv.reward.lose;
    const r = grantGameReward({ game: "practice", coins: rw.coins, exp: rw.exp, item: rw.item || {},
      playStats: { steps: B.turn, seconds, result: win ? "win" : "lose", startedAt: ctx.seed, endedAt: ctx.round } }); // 種子與時間當簽章：重新整理不會重複領獎
    lines = rewardLines(r);
  }
  const me = B[seat], foe = B.b;
  $("#resultTitle").textContent = draw ? "🤝 平手" : win ? "🏆 你贏了！" : "💔 你輸了…";
  $("#resultBody").innerHTML = '<p class="center">' + esc(END_TXT[B.reason] || "") + "　共 " + B.turn + " 回合・" + lv.emoji + esc(lv.name) + "</p>" +
    '<ul class="players"><li class="me"><span>你・' + esc(BEAST_MAP[me.id].name) + '</span><span class="score">' + Math.max(0, me.hp) + "/" + me.maxHp + "</span></li>" +
    "<li><span>" + esc(foe.nick) + "・" + esc(BEAST_MAP[foe.id].name) + '</span><span class="score">' + Math.max(0, foe.hp) + "/" + foe.maxHp + "</span></li></ul>" +
    "<h3>🎁 獎勵</h3>" + lines.map((t) => "<p>" + esc(t) + "</p>").join("");
  $("#resultBox").classList.remove("hidden"); $("#timerText").textContent = ""; $("#btnConfirm").classList.add("disabled");
  setInfo(draw ? "平手！" : win ? "你贏了！🎉" : "再接再厲！");
  refreshAgain(); $("#resultBox").scrollIntoView({ behavior: "smooth", block: "center" });
}