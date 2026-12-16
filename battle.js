/* ===== battle.js (1/4) 種子亂數 / 戰鬥初始化 / 能力計算 / 傷害公式 =====
   載入順序：beasts.js → common.js → battle.js（Node 模擬時只需要 beasts.js → battle.js） */
"use strict";

function hash32(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/* 每回合一組亂數：種子 = hash(房間種子 + 回合數)。同一回合內，亂數的呼叫順序必須固定，所以規則不能隨便調換順序 */
function makeRng(seed, turn) {
  let a = hash32(seed + ":" + turn);
  const next = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: (n) => Math.floor(next() * n), chance: (pct) => next() * 100 < pct, pick: (arr) => arr[Math.floor(next() * arr.length)] };
}

/* 數值：公式與 common.js 的 calcStats 相同，這裡獨立寫一份，讓引擎能脫離瀏覽器在 Node 跑模擬 */
function btStats(id, stage, trained) {
  const base = BEAST_MAP[id].base, m = STAGE_MUL[stage], cap = TRAIN_CAP[stage], t = trained || {};
  return { hp: Math.round(base.hp * m), atk: Math.round(base.atk * m) + Math.min(t.atk || 0, cap),
    def: Math.round(base.def * m) + Math.min(t.def || 0, cap), spd: Math.round(base.spd * m) + Math.min(t.spd || 0, cap) };
}

/* 一名參戰者：全是純資料（可 JSON 複製）。snap 是 parseSnapshot 驗證過的快照；stage 是「校正後階段」 */
function makeFighter(seat, snap, stage, nick) {
  const s = btStats(snap.id, stage, snap.trained);
  return { seat, id: snap.id, nick: nick || "", stage, maxHp: s.hp, hp: s.hp, base: { atk: s.atk, def: s.def, spd: s.spd },
    skills: snap.skills.slice(0, SKILL_SLOTS[stage] || 0), // 階段校正：只能用技能欄的前 N 格
    cd: {}, mods: [], shields: [], burn: 0, tough: 0, stun: false, silence: false, guard: 0, vuln: null, reflect: null };
}
/* 開戰：雙方階段取較低者；seed 用房間的 meta.seed */
function newBattle(snapA, snapB, seed, nickA, nickB) {
  const stage = Math.min(snapA.stage, snapB.stage);
  return { seed, turn: 1, stage, over: false, winner: "", reason: "",
    a: makeFighter("a", snapA, stage, nickA), b: makeFighter("b", snapB, stage, nickB) };
}
const cloneBattle = (B) => JSON.parse(JSON.stringify(B));
const foeOf = (B, f) => (f.seat === "a" ? B.b : B.a);
const hpPct = (f) => (f.hp / f.maxHp) * 100;

/* 能力增減：同一個 src（技能）+ 同一項能力算同一種效果，達到疊加層數上限就只刷新時間；總增減限制在 ±40% */
const modPct = (f, stat) => Math.max(-BATTLE.buffCap, Math.min(BATTLE.buffCap, f.mods.reduce((s, m) => s + (m.stat === stat ? m.pct : 0), 0)));
const eff = (f, stat) => Math.max(1, Math.round(f.base[stat] * (1 + modPct(f, stat) / 100))); // 實際生效的攻/防/速
function addMod(f, stat, pct, turns, src, stack) {
  const same = f.mods.filter((m) => m.src === src && m.stat === stat);
  if (same.length >= (stack || 1)) { same.forEach((m) => { m.turns = Math.max(m.turns, turns); }); return false; }
  f.mods.push({ stat, pct, turns, src });
  return true;
}
/* 護盾：總量上限為最大 HP 的 40%，超出的部分不再加 */
const shieldTotal = (f) => f.shields.reduce((s, x) => s + x.amt, 0);
function addShield(f, amt, turns) {
  const room = Math.floor((f.maxHp * BATTLE.shieldCap) / 100) - shieldTotal(f), add = Math.max(0, Math.min(amt, room));
  if (add > 0) f.shields.push({ amt: add, turns });
  return add;
}

/* 閃避率（%）：5% + 40% × (對方速 − 我方速) ÷ (雙方速總和)，限制在 0～30% */
function dodgeRate(att, tgt) {
  const d = eff(tgt, "spd"), a = eff(att, "spd");
  return Math.max(0, Math.min(BATTLE.dodgeMax, BATTLE.dodgeBase + (BATTLE.dodgeSwing * (d - a)) / (d + a)));
}

/* 傷害（護盾、減傷、易傷等在第 2 批的 hurt() 處理）
   傷害 = 攻 × 威力% × 100 ÷ (100 + 防) × (0.92～1.08 浮動)，再判定暴擊
   o: { pierce 無視防禦%, sure 無視全部防禦, critAdd 暴擊率加成, critMult 暴擊倍率, mult 額外倍率 } */
function rollDamage(att, tgt, pow, o, rng) {
  o = o || {};
  const def = o.sure ? 0 : eff(tgt, "def") * (1 - (o.pierce || 0) / 100);
  let dmg = (eff(att, "atk") * pow) / 100 * 100 / (100 + def);
  dmg *= 1 + (rng.int(BATTLE.variance * 2 + 1) - BATTLE.variance) / 100; // 先抽浮動，再抽暴擊（順序固定）
    dmg *= (o.mult || 1) * BATTLE.dmgMul; // dmgMul：全場傷害倍率，用來控制一場戰鬥的長度
  const crit = rng.chance(BATTLE.critRate + (o.critAdd || 0));
  if (crit) dmg *= o.critMult || BATTLE.critMult;
  return { dmg: Math.max(1, Math.floor(dmg)), crit };
}
/* ===== battle.js (2/4) 事件記錄 / 傷害結算 / 單一技能結算 ===== */
const STAT_TXT = { atk: "攻擊", def: "防禦", spd: "速度" };
const note = (ev, f, t, st) => ev.push({ k: "note", s: f.seat, t, st });

/* 取得動作：ATK 普攻、DEF 防禦、其餘走 resolveSkill（owner 自己裝備才有本命加乘） */
function getAction(id, beastId) {
  if (id === "ATK") return Object.assign({ hits: 1, acc: 100, prio: 0 }, ACT_ATTACK);
  if (id === "DEF") return Object.assign({ hits: 1, acc: 100 }, ACT_DEFEND);
  return resolveSkill(id, beastId);
}
function healF(f, amt, ev) {
  const n = Math.max(0, Math.min(f.maxHp - f.hp, amt));
  if (n > 0) { f.hp += n; ev.push({ k: "heal", s: f.seat, n }); }
  return n;
}
function selfHurt(f, amt, ev) { // 自損不會把自己打死，最少留 1 HP
  const n = Math.max(0, Math.min(f.hp - 1, amt));
  if (n > 0) { f.hp -= n; ev.push({ k: "dmg", s: f.seat, n, abs: 0, self: true }); }
}
function cleanse(f, ev) { // 解除負面：負向能力、灼燒、封印、易傷（不含已生效的暈眩與韌性）
  f.mods = f.mods.filter((m) => m.pct >= 0); f.burn = 0; f.silence = false; f.vuln = null;
  note(ev, f, "淨化✨");
}

/* 承受傷害。o.raw = 灼燒、天氣加劇：無視護盾與減傷；o.sure = 必中技：無視護盾與減傷，但仍會吃易傷
   o.src = 攻擊者（有反傷護罩時才會反彈）。回傳 { loss 實際扣血, absorbed 護盾吸收 } */
function hurt(B, tgt, amt, o, ev) {
  o = o || {};
  let a = amt;
  if (!o.raw && !o.sure && tgt.guard) a *= 1 - tgt.guard / 100;
  if (!o.raw && tgt.vuln) a *= 1 + tgt.vuln.pct / 100;
  a = Math.max(1, Math.floor(a));
  let absorbed = 0;
  if (!o.raw && !o.sure) {
    for (const sh of tgt.shields) { const t = Math.min(sh.amt, a - absorbed); if (t <= 0) break; sh.amt -= t; absorbed += t; }
    tgt.shields = tgt.shields.filter((s) => s.amt > 0);
  }
  const loss = Math.min(tgt.hp, a - absorbed);
  tgt.hp -= loss;
  ev.push({ k: "dmg", s: tgt.seat, n: loss, abs: absorbed, crit: !!o.crit, raw: !!o.raw });
  if (o.src && !o.raw && tgt.reflect) { // 反傷：反彈的傷害無視護盾，不會再被反彈
    const back = Math.min(o.src.hp, Math.floor((a * tgt.reflect.pct) / 100));
    if (back > 0) { o.src.hp -= back; ev.push({ k: "dmg", s: o.src.seat, n: back, abs: 0, refl: true }); }
  }
  return { loss, absorbed };
}

/* 控制（暈眩／封印）：被控制後獲得韌性，期間免疫新的控制。效果在「對方下一次要行動時」生效 */
function control(tgt, kind, chance, rng, ev) {
  if (tgt.tough > 0) { note(ev, tgt, "韌性！"); return false; }
  if (!rng.chance(chance === undefined ? 100 : chance)) { note(ev, tgt, "抵抗"); return false; }
  if (kind === "stun") tgt.stun = true; else tgt.silence = true;
  tgt.tough = BATTLE.toughTurns + 1;
  note(ev, tgt, kind === "stun" ? "暈眩💫" : "封印🔒", kind);
  return true;
}

/* 執行效果清單。cx = { landed 有命中, total 已造成的扣血, sure }；src 用來區分「同一個技能的同一種增減益」 */
function runFx(B, att, tgt, src, list, cx, rng, ev) {
  const H = () => cx.landed && tgt.hp > 0; // 對敵人的效果：至少命中一次、且對方還活著
  const roll = (x) => x.chance === undefined || x.chance >= 100 || rng.chance(x.chance);
  for (const x of list) {
    switch (x.t) {
      case "stun": case "silence":
        if (H() && control(tgt, x.t, x.chance, rng, ev) && x.bonusDmg && tgt.hp > 0) { // 暈眩成功再追加一擊
          const r = rollDamage(att, tgt, x.bonusDmg, {}, rng);
          cx.total += hurt(B, tgt, r.dmg, { src: att, crit: r.crit }, ev).loss;
        }
        break;
      case "debuff": if (H() && roll(x) && addMod(tgt, x.stat, x.pct, x.turns, src, x.stack)) note(ev, tgt, STAT_TXT[x.stat] + "↓"); break;
      case "buff": if (addMod(att, x.stat, x.pct, x.turns, src, x.stack)) note(ev, att, STAT_TXT[x.stat] + "↑"); break;
      case "burn": if (!x.perHit && H() && roll(x)) { tgt.burn = BATTLE.burnTurns; note(ev, tgt, "灼燒🔥"); } break;
      case "heal": healF(att, Math.floor((att.maxHp * x.pct) / 100), ev); break;
      case "drain": if (cx.total > 0) healF(att, Math.floor((cx.total * x.pct) / 100), ev); break;
      case "cleanse": cleanse(att, ev); break;
      case "guard": att.guard = Math.max(att.guard, x.pct); note(ev, att, "減傷🛡"); break;
      case "shield": { const n = addShield(att, Math.floor((att.maxHp * x.pct) / 100), x.turns); if (n > 0) ev.push({ k: "shield", s: att.seat, n }); break; }
      case "reflect": att.reflect = { pct: x.pct, turns: x.turns }; note(ev, att, "反傷護罩"); break;
      case "vuln": if (H()) { tgt.vuln = { pct: x.pct, turns: x.turns + 1 }; note(ev, tgt, "易傷↓"); } break; // +1：這回合結束時會先扣 1
      case "hpDmg": if (H()) cx.total += hurt(B, tgt, Math.floor((att.maxHp * x.pct) / 100), { src: att, sure: cx.sure }, ev).loss; break;
      case "randFx": if (roll(x)) { const r = rng.pick(RAND_FX); note(ev, r.side === "self" ? att : tgt, r.name); runFx(B, att, tgt, src + "~", r.fx, { landed: true, total: 0 }, rng, ev); } break;
      default: break; // sure / crit / pierce / berserk / randPow / dice / steal / selfDmg 在 doSkill 處理
    }
  }
}

/* 施放一個動作：直接修改 B（呼叫前先 cloneBattle），並把演出事件放進 ev。
   亂數抽取順序固定：命中 → 倍率 → 逐段（閃避、傷害浮動、暴擊、灼燒）→ 效果清單（依 fx 順序） */
function doSkill(B, att, sk, rng, ev) {
  const tgt = foeOf(B, att), fx = sk.fx || [], has = (t) => fx.find((x) => x.t === t);
  ev.push({ k: "use", s: att.seat, id: sk.id, name: sk.name, own: !!sk.bonus, nat: sk.tier === "native" });
  if (sk.acc < 100 && !rng.chance(sk.acc)) { note(ev, tgt, "落空"); return; }
  let pow = sk.pow, mult = 1, elseBuff = null;
  const sure = !!has("sure"), cx = { landed: false, total: 0, sure };
  const rp = has("randPow"), dc = has("dice"), st = has("steal"), sd = has("selfDmg"), bz = has("berserk"), ce = has("crit"), pr = has("pierce");
  if (rp) pow = rp.min + rng.int(rp.max - rp.min + 1);
  if (dc) { const roll = rng.int(6), r = dc.table[roll]; note(ev, att, "🎲" + (roll + 1)); if (r.selfMax) selfHurt(att, Math.floor((att.maxHp * r.selfMax) / 100), ev); else pow = r.pow; }
  if (st) { // 偷取對方一個增益；對方沒有增益就改成造成傷害並替自己加增益
    const i = tgt.mods.findIndex((m) => m.pct > 0);
    if (i >= 0) { const m = tgt.mods.splice(i, 1)[0]; addMod(att, m.stat, m.pct, m.turns, m.src, 1); note(ev, att, "偷取" + STAT_TXT[m.stat]); }
    else { pow = st.elsePow; elseBuff = st.elseBuff; }
  }
  if (bz && hpPct(att) < bz.below) { mult *= bz.mult; note(ev, att, "狂戰爆發！"); }
  if (sd) selfHurt(att, Math.floor(((sd.of === "cur" ? att.hp : att.maxHp) * sd.pct) / 100), ev);
  if (pow > 0) { // 逐段攻擊：每段各自判定閃避
    const bp = fx.find((x) => x.t === "burn" && x.perHit);
    for (let i = 0; i < (sk.hits || 1) && tgt.hp > 0 && att.hp > 0; i++) {
      if (!sure && rng.chance(dodgeRate(att, tgt))) { note(ev, tgt, "閃避"); continue; }
      const r = rollDamage(att, tgt, pow, { pierce: pr && pr.pct, sure, critAdd: ce && ce.add, critMult: ce && ce.mult, mult }, rng);
      cx.total += hurt(B, tgt, r.dmg, { src: att, sure, crit: r.crit }, ev).loss; cx.landed = true;
      if (bp && tgt.hp > 0 && rng.chance(bp.chance)) { tgt.burn = BATTLE.burnTurns; note(ev, tgt, "灼燒🔥"); }
    }
  } else cx.landed = true; // 純輔助／控制技不判定閃避
  runFx(B, att, tgt, sk.id, fx, cx, rng, ev);
  if (elseBuff && addMod(att, elseBuff.stat, elseBuff.pct, elseBuff.turns, sk.id, 1)) note(ev, att, STAT_TXT[elseBuff.stat] + "↑");
}
/* ===== battle.js (3/4) 一回合：出招驗證 / 行動順序 / 回合結束 / 勝負 ===== */
const BASIC_IDS = ["ATK", "DEF"];
const onCd = (f, id) => (f.cd[id] || 0) > 0;
const isLegal = (f, id) => BASIC_IDS.includes(id) || (f.skills.includes(id) && !onCd(f, id));
const autoMove = (f) => (hpPct(f) > 40 ? "ATK" : "DEF"); // 逾時或出招不合法時的代打：血多普攻，血少防禦

/* 給畫面用：這名參戰者目前可選的招式（普攻、防禦、技能格）；cd 是還要幾回合才能再用 */
function legalMoves(f) {
  const list = [{ id: "ATK", name: "普攻", cd: 0, ok: true }, { id: "DEF", name: "防禦", cd: 0, ok: true }];
  f.skills.forEach((id) => list.push({ id, name: SKILLS[id].name, cd: f.cd[id] || 0, ok: !onCd(f, id), skill: SKILLS[id] }));
  return list;
}

/* 回合結束：灼燒 → 天氣加劇 → 各種狀態倒數、護盾過期、減傷清除、冷卻 -1 */
function endTurn(B, ev) {
  for (const f of [B.a, B.b]) if (f.hp > 0 && f.burn > 0) {
    f.burn--; hurt(B, f, Math.max(1, Math.floor((f.maxHp * BATTLE.burnPct) / 100)), { raw: true }, ev);
  }
  if (B.turn >= BATTLE.suddenFrom) { // 天氣加劇：雙方每回合都損失最大 HP 的一小部分，避免拖太久
    ev.push({ k: "weather" });
    for (const f of [B.a, B.b]) if (f.hp > 0) hurt(B, f, Math.max(1, Math.floor((f.maxHp * BATTLE.suddenPct) / 100)), { raw: true }, ev);
  }
  for (const f of [B.a, B.b]) {
    f.mods.forEach((m) => { m.turns--; }); f.mods = f.mods.filter((m) => m.turns > 0);
    f.shields.forEach((s) => { s.turns--; }); f.shields = f.shields.filter((s) => s.turns > 0 && s.amt > 0);
    f.tough = Math.max(0, f.tough - 1); f.guard = 0;
    if (f.vuln && --f.vuln.turns <= 0) f.vuln = null;
    if (f.reflect && --f.reflect.turns <= 0) f.reflect = null;
    for (const k in f.cd) if (--f.cd[k] <= 0) delete f.cd[k];
  }
}

/* 勝負判定：任一方 HP 歸零；雙方同時歸零算平手；滿 25 回合比剩餘 HP 百分比 */
function settle(B, ev) {
  const a = B.a.hp <= 0, b = B.b.hp <= 0;
  if (a || b) { B.over = true; B.winner = a && b ? "" : a ? "b" : "a"; B.reason = a && b ? "draw" : "ko"; }
  else if (B.turn >= BATTLE.maxTurns) {
    const pa = hpPct(B.a), pb = hpPct(B.b);
    B.over = true; B.winner = pa === pb ? "" : pa > pb ? "a" : "b"; B.reason = pa === pb ? "draw" : "timeup";
  }
  if (!B.over) { B.turn++; return; }
  [B.a, B.b].forEach((f) => { if (f.hp <= 0) ev.push({ k: "down", s: f.seat }); });
  ev.push({ k: "end", winner: B.winner, reason: B.reason });
}

/* 打一回合：吃上一個狀態與雙方出招，回傳 { B: 新狀態, ev: 演出事件 }，不會改動傳入的 B0。
   雙方手機用同樣的 B0、同樣的出招，結果必然相同。不合法的出招（冷卻中、沒學過）會被代打取代 */
function playTurn(B0, moveA, moveB) {
  const B = cloneBattle(B0), ev = [{ k: "turn", n: B.turn }];
  if (B.over) return { B, ev };
  const rng = makeRng(B.seed, B.turn), flip = rng.next() < 0.5; // 這個亂數固定先抽，只用來決定「同優先、同速度」誰先
  const mv = { a: isLegal(B.a, moveA) ? moveA : autoMove(B.a), b: isLegal(B.b, moveB) ? moveB : autoMove(B.b) };
  const acts = [B.a, B.b].map((f) => ({ f, sk: getAction(mv[f.seat], f.id), spd: eff(f, "spd") }));
  acts.sort((x, y) => (y.sk.prio || 0) - (x.sk.prio || 0) || y.spd - x.spd || ((x.f.seat === "a") === flip ? -1 : 1));
  for (const { f, sk } of acts) {
    if (B.a.hp <= 0 || B.b.hp <= 0) break; // 有人倒下，後面的動作不執行
    if (f.stun) { f.stun = false; ev.push({ k: "skip", s: f.seat, t: "暈眩中，無法行動" }); continue; }
    let act = sk;
    if (f.silence) { // 封印：下一次行動不能用技能（防禦不受影響）
      f.silence = false;
      if (!BASIC_IDS.includes(sk.id)) { act = getAction("ATK", f.id); note(ev, f, "被封印，只能普攻"); }
    }
    if (!BASIC_IDS.includes(act.id)) f.cd[act.id] = act.cd + 1; // +1：這回合結束時會先扣 1，所以冷卻 N 就是之後 N 回合不能用
    doSkill(B, f, act, rng, ev);
  }
  if (B.a.hp > 0 && B.b.hp > 0) endTurn(B, ev);
  settle(B, ev);
  return { B, ev };
}
/* ===== battle.js (4/4) 事件說明 / 示範 AI / 平衡模擬器 ===== */
/* 事件說明：playTurn 回傳的 ev 是一串事件，擂台頁照順序播放即可（s = 座位 "a" 或 "b"）
   { k:"turn", n }                      第 n 回合開始
   { k:"use", s, id, name, own, nat }   出招（own = 本命加乘、nat = 本命技，可觸發全螢幕演出）
   { k:"dmg", s, n, abs, crit, refl, self, raw }  s 受到傷害：n 扣血、abs 護盾吸收；refl 反傷、self 自損、raw 灼燒或天氣
   { k:"heal"|"shield", s, n }          回血／獲得護盾
   { k:"note", s, t, st }               跳字（閃避、暈眩💫、攻擊↓…）
   { k:"skip", s, t }                   該座位被暈眩，這次不能行動
   { k:"weather" }                      天氣加劇
   { k:"down", s } / { k:"end", winner, reason }   倒下、戰鬥結束（winner 為 "a"、"b" 或 ""＝平手）*/

/* 示範 AI：給每個招式打分數，選最高的。只用於平衡模擬，也可以拿來做「練習賽／離線對手」 */
function aiMove(B, seat) {
  const f = B[seat], foe = foeOf(B, f), low = hpPct(f) < 40;
  let best = { id: autoMove(f), s: low ? 60 : 100 };
  for (const m of legalMoves(f)) {
    if (!m.ok || !m.skill) continue; // 普攻與防禦已是預設選項，只替技能打分數
    const sk = resolveSkill(m.id, f.id); let s = sk.pow * sk.hits;
    for (const x of sk.fx) switch (x.t) {
      case "randPow": s = (x.min + x.max) / 2; break;
      case "dice": s = 118; break;
      case "steal": s = foe.mods.some((q) => q.pct > 0) ? 90 : 80; break;
      case "stun": s += foe.tough > 0 || foe.stun ? 0 : x.chance * 1.2 + (x.bonusDmg ? (x.chance * x.bonusDmg) / 100 : 0); break;
      case "silence": s += foe.tough > 0 || foe.silence ? 0 : x.chance * 0.4; break; // 封印只讓對方少一點技能加成，價值遠低於暈眩
      case "heal": s += low ? x.pct * 6 : x.pct * 1.5; break;
      case "shield": s += low ? x.pct * 5 : x.pct * 2; break;
      case "drain": s += x.pct * 0.6; break;
      case "guard": s += low ? 90 : 20; break;
      case "debuff": s += Math.abs(x.pct) * 1.2; break;
      case "buff": s += x.pct; break;
      case "burn": s += foe.burn > 0 ? 0 : 30; break;
      case "crit": s += x.add; break;
      case "sure": s += 40; break;
      case "berserk": s += hpPct(f) < x.below ? 150 : 0; break;
      case "hpDmg": s += x.pct * 8; break;
      case "selfDmg": s -= 15; break;
      case "reflect": s += 40; break;
      case "vuln": s += x.pct; break;
      case "randFx": s += x.chance * 0.3; break;
      case "cleanse": s += f.burn || f.mods.some((q) => q.pct < 0) ? 40 : 0; break;
      default: break;
    }
    if (s > best.s) best = { id: m.id, s };
  }
  return best.id;
}

/* 平衡模擬：12 隻兩兩互打（含鏡像），統計每隻神獸勝率與每個技能「裝備時」的勝率（平手算 0.5）
   mode: "native" = 每隻帶自己的本命技 + 隨機初階；"basic" = 只帶隨機初階；"any" = 28 個技能隨機（量測技能強度） */
function simulateBalance(o) {
  o = Object.assign({ games: 100, stage: 4, train: 20, mode: "native", seed: 1 }, o);
  const rng = makeRng("sim" + o.seed, 0), allSk = Object.keys(SKILLS), basics = allSk.filter((k) => SKILLS[k].tier === "basic");
  const beast = {}, skill = {}; let turns = 0, n = 0;
  const tally = (t, k, sc) => { const r = t[k] || (t[k] = { w: 0, g: 0 }); r.w += sc; r.g++; };
  const build = (bid) => {
    const out = o.mode === "native" ? [BEAST_MAP[bid].native] : [], pool = o.mode === "any" ? allSk : basics;
    while (out.length < SKILL_SLOTS[o.stage]) { const c = pool[rng.int(pool.length)]; if (!out.includes(c)) out.push(c); }
    return out;
  };
  const tr = { atk: o.train, def: o.train, spd: o.train };
  for (const A of BEASTS) for (const Bt of BEASTS) for (let g = 0; g < o.games; g++) {
    const sa = { id: A.id, stage: o.stage, trained: tr, skills: build(A.id) }, sb = { id: Bt.id, stage: o.stage, trained: tr, skills: build(Bt.id) };
    let B = newBattle(sa, sb, rng.int(1e9), "a", "b"), t = 0;
    while (!B.over && t < 40) { B = playTurn(B, aiMove(B, "a"), aiMove(B, "b")).B; t++; }
    const sc = B.winner === "a" ? 1 : B.winner === "b" ? 0 : 0.5; turns += t; n++;
    tally(beast, A.id, sc); tally(beast, Bt.id, 1 - sc);
    const key = (s, bid) => (SKILLS[s].tier === "native" && SKILLS[s].owner === bid ? s + "★" : s); // ★ = 自己的本命加乘
    sa.skills.forEach((s) => tally(skill, key(s, A.id), sc)); sb.skills.forEach((s) => tally(skill, key(s, Bt.id), 1 - sc));
  }
  const rows = (t, nm) => Object.keys(t).map((k) => ({ id: k, name: nm(k), win: +((t[k].w / t[k].g) * 100).toFixed(1), games: t[k].g })).sort((a, b) => b.win - a.win);
  return { avgTurns: +(turns / n).toFixed(1), games: n,
    beast: rows(beast, (k) => BEAST_MAP[k].name), skill: rows(skill, (k) => SKILLS[k.replace("★", "")].name + (k.endsWith("★") ? "★" : "")) };
}
function printBalance(r) { // 在 Console 看結果：printBalance(simulateBalance({ games: 50 }))
  console.log("場數 " + r.games + "，平均 " + r.avgTurns + " 回合");
  console.log("【神獸勝率】\n" + r.beast.map((x) => x.name + " " + x.win + "%").join("\n"));
  console.log("【技能裝備時勝率】\n" + r.skill.map((x) => x.id + " " + x.name + " " + x.win + "%").join("\n"));
}