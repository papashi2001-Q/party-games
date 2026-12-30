const RICHMAN = {
  sizes: { 24: 15, 40: 45 }, roundChoices: [15, 45], longBonus: 1.3, // 格數: 回合數；長局獎勵加成
  money: 1500, longMoney: 3000, /* 起始金跟著回合數：15 回合用 money，45 回合與不限用 longMoney */ utilPrice: 150, util: [6, 15], remote: { 24: 1, 40: 2 }, safeSteps: 4000, redeemRate: 0.55, bail: 50, cardSell: 50, station: [30, 60, 120, 240], stationPrice: 200, salary: 200, market: 100, spa: 50, tax: 80, jailTries: 1, maxLevel: 2, rentRate: 0.55, rentMul: [1, 2.5, 5], upRate: 0.6,
  maxPlayers: 6, turnSec: 30, offlineSec: 8, rejoinMinShare: 0.5, default: "normal", soloOpp: [1, 2, 3], soloDefault: 2,
  // skip：亂放棄機率；reserve：買地後至少留多少錢；remote：遙控骰划算超過多少才用
  levels: { easy: { name: "簡單", skip: 0.5, reserve: 0, remote: 1e9 }, normal: { name: "普通", skip: 0.1, reserve: 350, remote: 1e9 }, hard: { name: "困難", skip: 0, reserve: 200, remote: 220 }, hell: { name: "地獄", skip: 0, reserve: 120, remote: 120 } },
  // coins/exp：單人 [勝, 敗]，每多 1 位電腦勝利獎勵 +10%；多人 [第 1 名, 第 2 名(3 人以上), 其他]
  oppBonus: 0.1,
  solo: { easy: { coins: [16, 5], exp: [18, 6] }, normal: { coins: [26, 6], exp: [28, 8] }, hard: { coins: [38, 8], exp: [40, 10] }, hell: { coins: [50, 10], exp: [52, 14] } },
  multi: { coins: [60, 34, 14], exp: [60, 36, 16] },
};
const RichRules = (() => {
  const C = RICHMAN;
  const P = (name, g, price) => ({ type: "land", name, g, price, icon: "🌸☀️🍁❄️".match(/\p{Extended_Pictographic}\uFE0F?/gu)[g] });
  const T = (type, name, icon) => ({ type, name, icon });
  const chance = T("chance", "機會", "🎁"), fate = T("fate", "命運", "🔮"), tax = T("tax", "島稅", "🧾");
  const S = (name) => ({ type: "land", name, g: 4, station: true, price: C.stationPrice, icon: "⛵" });
  const MAP = [T("start", "起點", "🚩"), P("櫻花坡", 0, 120), P("蜜蜂花田", 0, 140), S("東渡船頭"), P("竹筍林", 0, 160), tax, T("jail", "迷霧森林", "🌲"),
    P("貝殼灣", 1, 180), S("南渡船頭"), P("椰影沙灘", 1, 200), P("螢火溪", 1, 220), chance, T("spa", "溫泉", "♨️"),
    P("楓紅谷", 2, 240), P("稻香村", 2, 260), fate, P("蘑菇森林", 2, 280), S("西渡船頭"), T("gojail", "迷路", "🌀"),
    P("冰晶湖", 3, 300), P("雪松嶺", 3, 320), S("北渡船頭"), P("極光台", 3, 360), T("market", "市集", "🏮")];
  // 40 格：比照經典配置。四角、四邊中央渡船頭、8 組地（2,3,3,3,3,3,3,2）；分組 5～12
  const GNAME = ["春季", "夏季", "秋季", "冬季", "渡船頭", "初春", "暮春", "盛夏", "晚夏", "初秋", "深秋", "初冬", "隆冬", "公用事業"];
  // 公用事業：不能蓋房（沿用 station 旗標），過路費看付款人的骰子點數
  const U = (name, icon) => ({ type: "land", name, g: 13, station: true, util: true, price: C.utilPrice, icon });
  const Q = (name, g, price) => ({ type: "land", name, g, price, icon: "🌸🌸☀️☀️🍁🍁❄️❄️".match(/\p{Extended_Pictographic}\uFE0F?/gu)[g - 5] });
  const LONG = [MAP[0], Q("櫻花坡", 5, 120), fate, Q("蜜蜂花田", 5, 140), tax, S("東渡船頭"), Q("竹筍林", 6, 160), chance, Q("茶香丘", 6, 170), Q("新芽谷", 6, 180),
    T("jail", "迷霧森林", "🌲"), Q("貝殼灣", 7, 200), U("靈泉水車", "💧"), Q("椰影沙灘", 7, 210), Q("珊瑚礁", 7, 220), S("南渡船頭"), Q("螢火溪", 8, 230), fate, Q("西瓜田", 8, 240), Q("荷花池", 8, 250),
    T("spa", "溫泉", "♨️"), Q("楓紅谷", 9, 260), chance, Q("稻香村", 9, 270), Q("柿子坂", 9, 280), S("西渡船頭"), Q("蘑菇森林", 10, 290), Q("月見坡", 10, 300), U("螢火燈坊", "🏮"), Q("栗子林", 10, 310),
    T("gojail", "迷路", "🌀"), Q("冰晶湖", 11, 320), Q("雪松嶺", 11, 330), fate, Q("松燈街", 11, 350), S("北渡船頭"), chance, Q("暖爐村", 12, 380), tax, Q("極光台", 12, 400)];
  const rand = (seed) => { let t = (seed + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const startMoney = (free, rounds) => (!free && rounds === 15 ? C.money : C.longMoney);
  const create = (seed, n, size = 24, free = false, rounds = 0) => ({ seed, n, free, map: size === 40 ? LONG : MAP, rounds: free ? Infinity : C.roundChoices.includes(rounds) ? rounds : C.sizes[size] || C.sizes[24], step: 0, debt: null, turn: seed % n, done: 0, offer: -1, dice: 0, note: "遊戲開始", log: [], out: [], land: {}, moved: null,
    p: Array.from({ length: n }, () => ({ money: startMoney(free, rounds || C.sizes[size]), pos: 0, remote: C.remote[size] || 1, jail: 0, cards: 0, dead: false })) });
  const fullGroup = (s, i, who) => s.map.every((t, k) => t.g !== s.map[i].g || (s.land[k] && s.land[k].who === who));
  const rent = (s, i, dice = s.dice) => { const l = s.land[i], t = s.map[i]; if (t.station) { const same = owned(s, l.who).filter((k) => s.map[k].g === t.g).length; return t.util ? dice * C.util[same - 1] : C.station[same - 1]; } return Math.round(s.map[i].price * C.rentRate * C.rentMul[l.lv] * (fullGroup(s, i, l.who) ? 2 : 1)); };
  const cost = (s, i) => (s.land[i] ? Math.round(s.map[i].price * C.upRate) : s.map[i].price);
  const alive = (s) => s.p.map((x, i) => (x.dead ? -1 : i)).filter((i) => i >= 0);
  // 房子半價拆掉；地皮抵押拿半價（抵押中收不到過路費），贖回要多付一成
  const houseSell = (s, i) => Math.round(s.map[i].price * C.upRate / 2);
  const mortgageValue = (s, i) => Math.round(s.map[i].price / 2);
  const redeemCost = (s, i) => Math.round(s.map[i].price * C.redeemRate);
  const owned = (s, who) => Object.keys(s.land).map(Number).filter((i) => s.land[i].who === who);
  const worth = (s, who) => owned(s, who).reduce((sum, i) => sum + s.map[i].price * (1 + s.land[i].lv * C.upRate) - (s.land[i].mort ? redeemCost(s, i) : 0), s.p[who].money);
  // 最多能籌到多少現金
  const liquid = (s, who) => owned(s, who).reduce((sum, i) => sum + s.land[i].lv * houseSell(s, i) + (s.land[i].mort ? 0 : mortgageValue(s, i)), s.p[who].money + s.p[who].cards * C.cardSell);
  // 不限回合：只剩一人，或房主按結束（動作 12）
  const over = (s) => s.ended || alive(s).length < 2 || s.done >= s.rounds * s.n || s.step >= C.safeSteps;
  // 16+格子：有房子就拆一棟；沒房子就抵押；抵押中就贖回（籌錢時不能贖回）
  function asset(s, i) {
    const l = s.land[i];
    if (!l || l.who !== s.turn || i === s.offer) return null;
    if (l.lv) return { kind: "house", label: "拆房", value: houseSell(s, i) };
    if (!l.mort) return { kind: "mortgage", label: "抵押", value: mortgageValue(s, i) };
    const c = redeemCost(s, i);
    return !s.debt && s.p[s.turn].money >= c ? { kind: "redeem", label: "贖回", value: -c } : null;
  }
  // 動作：0 擲骰、1～6 遙控骰、7 買、8 不要、9 保釋、10 用出獄卡、11 賣出獄卡、16+ 地產
  function legal(s, a) {
    const x = s.p[s.turn];
    if (a >= 16) return !!asset(s, a - 16);
    if (a === 12) return s.free && !s.debt && s.offer < 0;
    if (s.offer >= 0) return a === 7 || a === 8;
    if (a === 11) return x.cards > 0;
    if (s.debt) return false;
    if (x.jail) return a === 0 || (a === 9 && x.money >= C.bail) || (a === 10 && x.cards > 0);
    return a === 0 || (a >= 1 && a <= 6 && x.remote > 0);
  }
  const say = (s, text) => { s.note = text; s.log.push({ who: s.turn, text }); };
  function bankrupt(s, who, to) {
    const x = s.p[who];
    for (const i of owned(s, who)) {
      const l = s.land[i];
      if (to < 0) { delete s.land[i]; continue; }
      s.p[to].money += l.lv * houseSell(s, i); l.lv = 0; l.who = to; // 房子拆掉換現金，地皮（含抵押狀態）歸債主
    }
    if (to >= 0) s.p[to].money += x.money;
    x.money = 0; x.dead = true; s.debt = null; s.out.push(who); say(s, "破產了");
  }
  // 付得起直接付；籌得出就停下來讓本人拆房或抵押；籌不出才破產
  function pay(s, who, amount, to = -1) {
    if (s.p[who].money >= amount) { s.p[who].money -= amount; if (to >= 0) s.p[to].money += amount; }
    else if (liquid(s, who) >= amount) s.debt = { amount, to };
    else bankrupt(s, who, to);
  }
  // 結束這個人的回合；迷霧中的人直接略過（仍算一回合）
  function next(s) {
    s.offer = -1;
    for (let k = 0; k < s.n * 3 && !over(s); k++) {
      s.done++; s.turn = (s.turn + 1) % s.n;
      const x = s.p[s.turn];
      if (x.dead) continue;
      return;
    }
  }
  const jailAt = (s) => s.map.findIndex((t) => t.type === "jail");
  const toJail = (s, x) => { x.pos = jailAt(s); x.jail = 1; say(s, "走進了迷霧森林"); };
  // 籌到夠了就自動付款並換下一位
  function raised(s) {
    const d = s.debt;
    if (d && s.p[s.turn].money >= d.amount) { s.debt = null; pay(s, s.turn, d.amount, d.to); next(s); }
  }
  function apply(s, a) {
    const who = s.turn, x = s.p[who]; s.step++;
    if (a >= 16) {
      const i = a - 16, o = asset(s, i), l = s.land[i];
      x.money += o.value; if (o.kind === "house") l.lv--; else l.mort = o.kind === "mortgage";
      say(s, o.label + " " + s.map[i].name);
      return raised(s);
    }
    if (a === 12) { s.ended = true; return say(s, "房主結束遊戲，開始結算"); }
    if (a === 9) { x.money -= C.bail; x.jail = 0; return say(s, "請人帶路，離開森林"); }
    if (a === 10) { x.cards--; x.jail = 0; return say(s, "用指路燈走出森林"); }
    if (a === 11) { x.cards--; x.money += C.cardSell; say(s, "賣掉指路燈"); return raised(s); }
    if (s.offer >= 0) {
      const i = s.offer;
      if (a === 7) { x.money -= cost(s, i); if (s.land[i]) s.land[i].lv++; else s.land[i] = { who, lv: 0 }; say(s, (s.land[i].lv ? "升級了" : "買下了") + s.map[i].name); const g = s.map[i].g; if (g !== 4 && !s.land[i].lv && fullGroup(s, i, who)) say(s, "湊齊" + GNAME[g] + "！這區過路費加倍"); }
      return next(s);
    }
    const r = rand(s.seed + s.step * 7919);
    s.dice = a || 1 + Math.floor(r * 6);
    if (a) x.remote--;
    if (x.jail) {
      if (s.dice === 6) { x.jail = 0; say(s, "擲出 6，走出森林"); }
      else {
        say(s, "擲出 " + s.dice + "，還在迷霧裡");
        if (++x.jail > C.jailTries) { x.jail = 0; say(s, "付帶路費離開森林"); pay(s, who, C.bail); }
        if (!s.debt) next(s);
        return;
      }
    }
    if (x.pos + s.dice >= s.map.length) x.money += C.salary;
    x.pos = (x.pos + s.dice) % s.map.length;
    const i = x.pos, t = s.map[i];
    s.moved = { who, to: i }; // 畫面走路用
    say(s, (a ? "用遙控骰走 " : "擲出 ") + s.dice + "，到" + t.name);
    if (t.type === "land") {
      const l = s.land[i];
      if (l && l.who !== who && l.mort) say(s, "這塊地抵押中，免付過路費");
      else if (l && l.who !== who) { const fee = rent(s, i); say(s, "要付過路費 " + fee); pay(s, who, fee, l.who); }
      else if ((!l || (!t.station && !l.mort && l.lv < C.maxLevel)) && x.money >= cost(s, i)) { s.offer = i; return; }
    } else if (t.type === "chance" || t.type === "fate") {
      const list = t.type === "chance" ? [["撿到寶箱", 150], ["幫村民送貨", 100], ["拿到遙控骰", 0], ["撿到指路燈", 0, "card"], ["中了摸彩", 220], ["請大家吃點心", -60]] : [["靈獸打翻攤子", -120], ["豐收分紅", 160], ["屋頂漏水", -90], ["幫忙找回走失的靈獸", 100], ["撿到錢包", 80]];
      const [text, v, extra] = list[Math.floor(rand(s.seed ^ (s.step * 104729)) * list.length)];
      say(s, text + (v ? (v > 0 ? " +" : " ") + v : ""));
      if (v > 0) x.money += v; else if (v < 0) pay(s, who, -v); else if (extra === "card") x.cards++; else if (extra === "jail") toJail(s, x); else x.remote++;
    } else if (t.type === "tax") pay(s, who, C.tax);
    else if (t.type === "gojail") toJail(s, x);
    else if (t.type === "market" || t.type === "spa") { x.money += C[t.type]; say(s, t.name + "獎勵 +" + C[t.type]); }
    if (!s.debt) next(s);
  }
  const ranking = (s) => alive(s).sort((a, b) => worth(s, b) - worth(s, a)).concat(s.out.slice().reverse());
  function ai(s, lv) {
    const L = C.levels[lv], who = s.turn, x = s.p[who];
    const acts = owned(s, who).map((i) => ({ i, o: asset(s, i) })).filter((m) => m.o);
    if (s.debt && !acts.length) return 11;
    if (s.debt) return 16 + acts.sort((a, b) => (a.o.kind === "house") - (b.o.kind === "house") || a.o.value - b.o.value)[0].i;
    const back = acts.find((m) => m.o.kind === "redeem" && x.money + m.o.value >= L.reserve + 200);
    if (back && s.offer < 0) return 16 + back.i;
    if (x.jail && s.offer < 0 && !s.debt) return x.cards ? 10 : lv !== "easy" && x.money >= C.bail + L.reserve ? 9 : 0;
    if (s.offer >= 0) return Math.random() < L.skip || x.money - cost(s, s.offer) < L.reserve ? 8 : 7;
    if (!x.remote || L.remote > 1e8) return 0;
    const value = (d) => {
      const i = (x.pos + d) % s.map.length, t = s.map[i], l = s.land[i];
      let v = x.pos + d >= s.map.length ? C.salary : 0;
      if (t.type === "land") {
        if (l && l.who !== who) v -= l.mort ? 0 : rent(s, i, d);
        else if (x.money - cost(s, i) >= L.reserve && (!l || l.lv < C.maxLevel)) v += t.price * (l ? 0.9 : 0.6) * (s.map.every((u, k) => u.g !== t.g || k === i || (s.land[k] && s.land[k].who === who)) ? 2.5 : 1);
      } else v += { spa: C.spa, market: C.market, tax: -C.tax, gojail: -60, chance: 80 }[t.type] || 0;
      return v;
    };
    const all = [1, 2, 3, 4, 5, 6].map(value), best = Math.max(...all);
    return best - all.reduce((a, b) => a + b) / 6 > L.remote ? all.indexOf(best) + 1 : 0;
  }
  const abc = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-";
  return { startMoney, GNAME, fullGroup, create, apply, legal, over, asset, liquid, owned, alive, rent, cost, worth, ranking, ai, enc: (n) => abc[n >> 6] + abc[n & 63], act: (k) => abc[k], dec: (t) => abc.indexOf(t[0]) * 64 + abc.indexOf(t[1]), decAct: (c) => abc.indexOf(c) };
})();
