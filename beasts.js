/* ===== beasts.js (1/3) 12 隻神獸設定 ===== */
"use strict";

/* 欄位說明
   id      兩位數字字串，對應圖檔 pet_{id}_{階段1~4}.png
   emoji   佔位外觀（階段裝飾由 UI 自動加上）；emoji4 是究極完全體專用的佔位
   color   代表色（蛋殼邊框、光暈用）
   aff     擅長系：A 猛攻 / B 防禦續航 / C 干擾控制 / D 博弈混沌（學該系技能書成功率 +5%）
   native  本命技代號，內容在第 2 批
   base    幼年期基礎數值。預算：hp÷5 + atk + def + spd = 48，12 隻總點數相同
   stages  [蛋殼期, 幼年期, 成長期, 究極完全體] 的名稱 */
const BEASTS = [
  { id: "01", name: "黑白無常", emoji: "👻", emoji4: "🖤🤍", color: "#9aa0b8", aff: "C", native: "N01",
    base: { hp: 95, atk: 11, def: 8, spd: 9 }, trait: "雙子默契，愛開玩笑又很可靠",
    stages: ["無常靈蛋", "無常童子", "勾魂使者", "冥府無常大帝（雙使）"] },
  { id: "02", name: "九尾妖狐", emoji: "🦊", color: "#ff9f6b", aff: "C", native: "N02",
    base: { hp: 90, atk: 11, def: 6, spd: 12 }, trait: "愛撒嬌、狡黠，動作快但怕痛",
    stages: ["狐尾靈蛋", "小狐仙", "三尾靈狐", "九尾天狐"] },
  { id: "03", name: "齊天大聖", emoji: "🐵", color: "#e8b44a", aff: "A", native: "N03",
    base: { hp: 100, atk: 11, def: 7, spd: 8 }, trait: "淘氣不服輸，愛挑戰",
    stages: ["石卵", "石猴童", "鬥戰猴王", "齊天大聖"] },
  { id: "04", name: "應龍", emoji: "🐉", color: "#4aa8d8", aff: "B", native: "N04",
    base: { hp: 120, atk: 10, def: 8, spd: 6 }, trait: "穩重愛護同伴，慢熱",
    stages: ["雲紋靈蛋", "雲角幼龍", "翼龍", "雷翼應龍"] },
  { id: "05", name: "酒吞童子", emoji: "👹", color: "#e0605a", aff: "A", native: "N05",
    base: { hp: 120, atk: 12, def: 6, spd: 4 }, trait: "豪爽愛喝酒，血少更猛",
    stages: ["赤紋靈蛋", "小鬼童", "赤鬼武者", "酒吞鬼王"] },
  { id: "06", name: "麒麟", emoji: "🦌", color: "#7ccf6a", aff: "B", native: "N06",
    base: { hp: 115, atk: 10, def: 12, spd: 6 }, trait: "溫柔守護，最治癒",
    stages: ["瑞光靈蛋", "麟仔", "青麟", "聖麒麟"] },
  { id: "07", name: "墮天使路西法", emoji: "👼", color: "#b79bea", aff: "D", native: "N07",
    base: { hp: 90, atk: 12, def: 8, spd: 9 }, trait: "傲嬌，驕傲又孤獨",
    stages: ["白羽靈蛋", "小光羽", "墮羽騎士", "晨星路西法"] },
  { id: "08", name: "地獄三頭犬", emoji: "🐕", color: "#8a6e4f", aff: "D", native: "N08",
    base: { hp: 110, atk: 11, def: 7, spd: 7 }, trait: "三個腦袋三種心情，超黏人",
    stages: ["黑曜靈蛋", "小黑犬", "雙首獵犬", "冥門三首犬"] },
  { id: "09", name: "吸血鬼德古拉", emoji: "🧛", color: "#c0506e", aff: "B", native: "N09",
    base: { hp: 100, atk: 10, def: 9, spd: 9 }, trait: "紳士講究，怕太陽怕蒜",
    stages: ["暮色靈蛋", "小蝠", "血族少爵", "德古拉伯爵"] },
  { id: "10", name: "美杜莎", emoji: "🐍", color: "#5fc9a0", aff: "C", native: "N10",
    base: { hp: 95, atk: 10, def: 10, spd: 10 }, trait: "害羞怕對眼，凝視很強",
    stages: ["蛇紋靈蛋", "小蛇娃", "蛇髮少女", "美杜莎女王"] },
  { id: "11", name: "芬里爾", emoji: "🐺", color: "#8fb4d8", aff: "A", native: "N11",
    base: { hp: 100, atk: 12, def: 7, spd: 7 }, trait: "倔強忠誠，認定主人就不離開",
    stages: ["霜銀靈蛋", "小狼崽", "銀牙狼", "滅世巨狼芬里爾"] },
  { id: "12", name: "克蘇魯眷屬", emoji: "🐙", color: "#4a9a9a", aff: "D", native: "N12",
    base: { hp: 125, atk: 9, def: 7, spd: 7 }, trait: "呆萌好奇，行為難以預測",
    stages: ["深海靈蛋", "小觸團", "深海眷屬", "舊日眷屬"] }
];

/* 查詢用：BEAST_MAP["05"] 取得資料；技能系別的名稱與卷軸圖示 */
const BEAST_MAP = {};
BEASTS.forEach((b) => { BEAST_MAP[b.id] = b; });
const AFF_NAME = { A: "猛攻系", B: "防禦續航系", C: "干擾控制系", D: "博弈混沌系" };
const AFF_ICON = { A: "🟥", B: "🟩", C: "🟪", D: "🟨" }; // 赤紅 / 翡翠 / 紫幽 / 星彩卷軸
/* ===== beasts.js (2/4) 基礎動作 + 16 個初階技能 =====
   技能是「資料」，由 battle.js 讀取後結算。欄位：
   pow 單段威力% / hits 段數（預設 1）/ cd 冷卻回合 / acc 命中%（預設 100）/ prio 1 = 先手
   fx  效果清單，每項 { t: 類型, ...參數 }，類型說明見每批後的對照表 */

/* 普攻與防禦：不佔技能格、無冷卻 */
const ACT_ATTACK = { id: "ATK", name: "肉球拳", pow: 100, cd: 0, fx: [], desc: "100% 傷害，無冷卻" };
const ACT_DEFEND = { id: "DEF", name: "縮毛球", pow: 0, cd: 0, prio: 1, fx: [{ t: "guard", pct: 35 }, { t: "heal", pct: 3 }], desc: "本回合受傷 -35%，回復 3% 最大 HP" };

const SKILLS = {
  /* 猛攻系（赤紅卷軸） */
  A1: { id: "A1", name: "索命鎖鏈", aff: "A", tier: "basic", pow: 140, cd: 2, fx: [], desc: "單體 140% 傷害" },
  A2: { id: "A2", name: "三昧真火", aff: "A", tier: "basic", pow: 100, cd: 3, fx: [{ t: "burn", chance: 100 }], desc: "100% 傷害並灼燒 3 回合（每回合 4% 最大 HP）" },
  A3: { id: "A3", name: "撕咬連擊", aff: "A", tier: "basic", pow: 70, hits: 2, cd: 3, fx: [{ t: "pierce", pct: 20 }], desc: "2 段各 70%，無視 20% 防禦" },
  A4: { id: "A4", name: "破甲重擊", aff: "A", tier: "basic", pow: 130, cd: 3, fx: [{ t: "debuff", stat: "def", pct: -25, turns: 2, chance: 100 }], desc: "130% 傷害，對方防禦 -25%（2 回合）" },

  /* 防禦續航系（翡翠卷軸）：都帶少量傷害，不再是空格 */
  B1: { id: "B1", name: "護體結界", aff: "B", tier: "basic", pow: 20, cd: 3, prio: 1, fx: [{ t: "shield", pct: 20, turns: 2 }], desc: "先手：20% 傷害，並獲得 20% 最大 HP 護盾（2 回合）" },
  B2: { id: "B2", name: "血泉盛宴", aff: "B", tier: "basic", pow: 90, cd: 3, fx: [{ t: "drain", pct: 50 }], desc: "90% 傷害，回復傷害的 50%" },
  B3: { id: "B3", name: "淨靈之光", aff: "B", tier: "basic", pow: 60, cd: 4, fx: [{ t: "heal", pct: 14 }, { t: "cleanse" }], desc: "60% 傷害，回復 14% 最大 HP 並解除負面狀態" },
  B4: { id: "B4", name: "岩甲壁壘", aff: "B", tier: "basic", pow: 30, cd: 3, prio: 1, fx: [{ t: "guard", pct: 60 }, { t: "heal", pct: 5 }], desc: "先手：30% 傷害，本回合受傷 -60%，回復 5% 最大 HP" },

  /* 干擾控制系（紫幽卷軸）：暈眩與封印會觸發 2 回合韌性 */
  C1: { id: "C1", name: "定身凝視", aff: "C", tier: "basic", pow: 80, cd: 4, fx: [{ t: "stun", chance: 55 }], desc: "80% 傷害，55% 機率讓對方暈眩" },
  C2: { id: "C2", name: "鬼火迷魂", aff: "C", tier: "basic", pow: 90, cd: 3, fx: [{ t: "debuff", stat: "atk", pct: -30, turns: 2, chance: 100 }], desc: "90% 傷害，對方攻擊 -30%（2 回合）" },
  C3: { id: "C3", name: "寒霜凍結", aff: "C", tier: "basic", pow: 100, cd: 3, fx: [{ t: "debuff", stat: "spd", pct: -30, turns: 2, chance: 100 }], desc: "100% 傷害，對方速度 -30%（2 回合）" },
  C4: { id: "C4", name: "封印咒", aff: "C", tier: "basic", pow: 90, cd: 4, fx: [{ t: "silence", chance: 100 }], desc: "90% 傷害，對方下一次行動只能普攻" },

  /* 博弈混沌系（星彩卷軸） */
  D1: { id: "D1", name: "千變萬化", aff: "D", tier: "basic", pow: 0, cd: 2, fx: [{ t: "randPow", min: 50, max: 220 }], desc: "傷害倍率在 50%～220% 之間隨機" },
  D2: { id: "D2", name: "混沌骰子", aff: "D", tier: "basic", pow: 0, cd: 3, fx: [{ t: "dice", table: [{ selfMax: 10 }, { pow: 100 }, { pow: 100 }, { pow: 160 }, { pow: 160 }, { pow: 280 }] }], desc: "擲骰：1 自損 10% HP；2-3 為 100%；4-5 為 160%；6 為 280%" },
  D3: { id: "D3", name: "掠奪之手", aff: "D", tier: "basic", pow: 0, cd: 3, fx: [{ t: "steal", elsePow: 140, elseBuff: { stat: "atk", pct: 15, turns: 2 } }], desc: "偷取對方一個增益；沒有增益則 140% 傷害並攻擊 +15%（2 回合）" },
  D4: { id: "D4", name: "孤注一擲", aff: "D", tier: "basic", pow: 240, cd: 4, fx: [{ t: "selfDmg", of: "cur", pct: 20 }], desc: "自損 20% 目前 HP，造成 240% 傷害" }
};

/* 各系技能池（初階技能書抽取用）與其他常數 */
const SKILL_POOL = { A: ["A1", "A2", "A3", "A4"], B: ["B1", "B2", "B3", "B4"], C: ["C1", "C2", "C3", "C4"], D: ["D1", "D2", "D3", "D4"] };
const SKILL_SLOTS = [0, 0, 2, 3, 4]; // 用「階段」當索引：1 蛋殼 0 格、2 幼年 2 格、3 成長 3 格、4 究極 4 格（索引 0 不使用）
/* ===== beasts.js (3/4) 12 個本命技 + 混沌低語隨機效果表 =====
   tier: "native"、owner 是專屬神獸 id。
   任何神獸裝備都有「基礎版」（pow / hits / fx）；
   只有 owner 自己裝備時，n 內的欄位會覆蓋基礎版 = 本命加乘。 */
const NATIVE_SKILLS = {
  N01: { id: "N01", name: "拘魂", owner: "01", tier: "native", pow: 110, cd: 5,
    fx: [{ t: "stun", chance: 25 }], desc: "110% 傷害，25% 暈眩",
    n: { fx: [{ t: "stun", chance: 60, bonusDmg: 60 }], desc: "🌟 暈眩提升至 60%，暈眩成功追加 60% 傷害" } },
  N02: { id: "N02", name: "天狐魅影", owner: "02", tier: "native", pow: 120, cd: 4,
    fx: [{ t: "crit", add: 10, mult: 1.5 }], desc: "120% 傷害，暴擊率 +10%",
    n: { fx: [{ t: "crit", add: 45, mult: 2.0 }], desc: "🌟 暴擊率 +45%，暴擊傷害 ×2.0" } },
  N03: { id: "N03", name: "如意金箍破", owner: "03", tier: "native", pow: 140, cd: 4,
    fx: [], desc: "140% 傷害",
    n: { pow: 150, fx: [{ t: "sure" }], desc: "🌟 150% 傷害，必中並無視防禦、護盾與減傷" } },
  N04: { id: "N04", name: "九霄雷霆怒", owner: "04", tier: "native", pow: 100, cd: 4,
    fx: [{ t: "hpDmg", pct: 6 }], desc: "100% 傷害 + 自身最大 HP 6% 額外傷害",
    n: { fx: [{ t: "hpDmg", pct: 12 }], desc: "🌟 額外傷害提升為自身最大 HP 的 12%" } },
  N05: { id: "N05", name: "鬼王百鬼斬", owner: "05", tier: "native", pow: 150, cd: 4,
    fx: [], desc: "150% 傷害",
    n: { fx: [{ t: "berserk", below: 50, mult: 1.6 }], desc: "🌟 自身 HP 低於 50% 時傷害 ×1.6（240%）" } },
  N06: { id: "N06", name: "祥瑞聖光盾", owner: "06", tier: "native", pow: 0, cd: 5, prio: 1,
    fx: [{ t: "shield", pct: 12, turns: 2 }, { t: "heal", pct: 10 }], desc: "護盾 12% + 回復 10% 最大 HP",
    n: { fx: [{ t: "shield", pct: 18, turns: 2 }, { t: "heal", pct: 14 }, { t: "cleanse" }], desc: "🌟 護盾 18% + 回復 14%，並解除負面狀態" } },
  N07: { id: "N07", name: "晨星墮天罰", owner: "07", tier: "native", pow: 140, cd: 4,
    fx: [], desc: "140% 傷害",
    n: { fx: [{ t: "reflect", pct: 30, turns: 2 }], desc: "🌟 附帶反傷護罩：2 回合內反彈 30% 受到的傷害" } },
  N08: { id: "N08", name: "冥門三首連噬", owner: "08", tier: "native", pow: 50, hits: 3, cd: 4,
    fx: [], desc: "3 段各 50% 傷害",
    n: { fx: [{ t: "burn", chance: 30, perHit: true }], desc: "🌟 每段 30% 機率附加灼燒" } },
  N09: { id: "N09", name: "血族猩紅盛宴", owner: "09", tier: "native", pow: 120, cd: 4,
    fx: [{ t: "drain", pct: 40 }], desc: "120% 傷害，回復傷害的 40%",
    n: { fx: [{ t: "drain", pct: 80 }], desc: "🌟 吸血比例提升至傷害的 80%" } },
  N10: { id: "N10", name: "深淵石化凝視", owner: "10", tier: "native", pow: 100, cd: 5,
    fx: [{ t: "stun", chance: 30 }], desc: "100% 傷害，30% 石化（暈眩）",
    n: { fx: [{ t: "stun", chance: 60 }, { t: "vuln", pct: 40, turns: 1 }], desc: "🌟 石化提升至 60%，且對方下回合受傷 +40%" } },
  N11: { id: "N11", name: "諸神黃昏噬月", owner: "11", tier: "native", pow: 140, cd: 4,
    fx: [], desc: "140% 傷害",
    n: { fx: [{ t: "debuff", stat: "def", pct: -8, turns: 99, stack: 2, chance: 100 }, { t: "buff", stat: "spd", pct: 8, turns: 99, stack: 2 }],
         desc: "🌟 本場永久：對方防禦 -8%、自身速度 +8%（各可疊 2 次）" } },
  N12: { id: "N12", name: "舊日混沌低語", owner: "12", tier: "native", pow: 100, cd: 4,
    fx: [{ t: "randFx", chance: 50 }], desc: "100% 傷害，50% 機率觸發隨機效果",
    n: { pow: 140, fx: [{ t: "randFx", chance: 100 }], desc: "🌟 140% 傷害，必定觸發 1 個隨機效果" } }
};
Object.assign(SKILLS, NATIVE_SKILLS); // 初階 16 + 本命 12 = 28 個，統一用 SKILLS 查詢

/* 混沌低語的 6 種隨機效果：side = self 作用在自己、foe 作用在對手 */
const RAND_FX = [
  { side: "self", name: "攻擊提升", fx: [{ t: "buff", stat: "atk", pct: 20, turns: 2 }] },
  { side: "self", name: "防禦提升", fx: [{ t: "buff", stat: "def", pct: 20, turns: 2 }] },
  { side: "self", name: "回復生機", fx: [{ t: "heal", pct: 10 }] },
  { side: "foe", name: "攻擊下降", fx: [{ t: "debuff", stat: "atk", pct: -20, turns: 2, chance: 100 }] },
  { side: "foe", name: "速度下降", fx: [{ t: "debuff", stat: "spd", pct: -25, turns: 2, chance: 100 }] },
  { side: "foe", name: "陷入灼燒", fx: [{ t: "burn", chance: 100 }] }
];

/* 取得「實際生效」的技能：owner 自己裝備時套用 n（本命加乘），回傳新物件，不改動原資料 */
function resolveSkill(skillId, beastId) {
  const s = SKILLS[skillId];
  if (!s) return null;
  const own = s.tier === "native" && s.owner === beastId && !!s.n;
  return Object.assign({ hits: 1, acc: 100, prio: 0, bonus: own }, s, own ? s.n : {});
}
const NATIVE_POOL = Object.keys(NATIVE_SKILLS); // 高階書抽取池（權重在第 4 批）
/* ===== beasts.js (4/4) 全站數值設定（調平衡只改這裡） ===== */
const STAGE_NAME = ["蛋殼期", "幼年期", "成長期", "究極完全體"]; // 階段 1~4 對應索引 0~3
const STAGE_MUL = { 1: 0, 2: 1.0, 3: 1.6, 4: 2.4 };            // 數值倍率（蛋殼期不能戰鬥）
const TRAIN_CAP = { 1: 0, 2: 4, 3: 10, 4: 20 };                 // 攻/防/速各自的特訓加成上限

/* 進化條件：key 是「目前階段」，達成後進入下一階段；究極完全體沒有下一階段 */
const EVOLVE = {
  1: { stayMs: 30 * 60e3,   exp: 150,  care: 15,  avg: 0,  items: { shard: 1 } },
  2: { stayMs: 12 * 3600e3, exp: 800,  care: 0,   avg: 50, items: { stone: 1 } },
  3: { stayMs: 48 * 3600e3, exp: 3000, care: 120, avg: 0,  items: { stone: 2 } }
};

/* 衰減：只有前台神獸會衰減，離線最多折算 8 小時，不會死亡 */
const PET_DECAY = { hungerEveryMs: 15 * 60e3, hungerAmt: 2, moodEveryMs: 20 * 60e3, moodAmt: 1,
  dirtyEveryMs: 20 * 60e3, dirtyAmt: 2, offlineCapMs: 8 * 3600e3, perGameHunger: 3, lowLine: 20 };

/* 商店（鍵名 = 背包欄位名）。daily = 每日限購；special: "egg" 由程式判斷是否還有沒蒐集到的神獸 */
const SHOP = {
  feed:    { name: "飼料",         emoji: "🍓", price: 10,  desc: "飽食 +20、經驗 +5" },
  brush:   { name: "清潔刷",       emoji: "🧼", price: 15,  desc: "清除髒污、心情 +5" },
  egg:     { name: "神秘靈蛋",     emoji: "🥚", price: 150, desc: "優先孵出還沒蒐集到的神獸", special: "egg" },
  shard:   { name: "進化碎片",     emoji: "💎", price: 80,  desc: "蛋殼期孵化用" },
  stone:   { name: "進化石",       emoji: "🔮", price: 200, desc: "幼年、成長期進化用" },
  bookA:   { name: "猛攻系技能書", emoji: "🟥", price: 50,  desc: "赤紅卷軸：25% 學會猛攻系技能", aff: "A" },
  bookB:   { name: "防續系技能書", emoji: "🟩", price: 50,  desc: "翡翠卷軸：25% 學會防禦續航系技能", aff: "B" },
  bookC:   { name: "干擾系技能書", emoji: "🟪", price: 50,  desc: "紫幽卷軸：25% 學會干擾控制系技能", aff: "C" },
  bookD:   { name: "博弈系技能書", emoji: "🟨", price: 50,  desc: "星彩卷軸：25% 學會博弈混沌系技能", aff: "D" },
  bookUlt: { name: "高階技能書",   emoji: "📖", price: 250, desc: "究極完全體限定：隨機抽 1 個本命技", daily: 2 }
};

/* 技能書機率：成功率 = base + 擅長系 + 心情 + 親密度 + 連敗保底（成功後保底歸零） */
const BOOK = {
  basic: { base: 25, pity: 3, pityMax: 15, aff: 5, mood: 3, moodLine: 80, bond: 2, bondLine: 50, failExp: 8 },
  ult:   { base: 20, pity: 4, pityMax: 32, wNative: 4, wOther: 1 } // 自己的本命技權重 4，其他 11 個各 1
};

/* 特訓：成績 → 數值與經驗。每項每隻每天前 4 次有效；飽食、心情低於 20 沒有收益 */
const TRAIN = { tiers: [{ name: "普通", gain: 1, exp: 6 }, { name: "良好", gain: 2, exp: 10 }, { name: "完美", gain: 3, exp: 15 }],
  dailyEffective: 4, hungerCost: 4, minNeed: 20, patMood: 8, patBond: 2, guessRight: { mood: 8, bond: 3 }, guessWrong: { mood: 2 } };

/* 每日簽到：累積制（漏簽順延，不歸零），7 次一輪；第 7 次附隨機初階書 */
const DAILY = [
  { coins: 20, feed: 2 }, { coins: 25, feed: 2 }, { coins: 30, feed: 3 }, { coins: 35, feed: 2, brush: 1 },
  { coins: 40, feed: 3 }, { coins: 50, feed: 3 }, { coins: 100, feed: 5, randBook: 1 }
];

/* 旅人頭像：圖檔 assets/avatar_01.png ~ avatar_12.png，找不到就顯示 Emoji */
const AVATARS = [
  { id: 1, emoji: "🌸", name: "春櫻旅人" }, { id: 2, emoji: "🍃", name: "新葉旅人" }, { id: 3, emoji: "☀️", name: "晴陽旅人" },
  { id: 4, emoji: "🌻", name: "向日旅人" }, { id: 5, emoji: "🍁", name: "楓紅旅人" }, { id: 6, emoji: "🍄", name: "森菇旅人" },
  { id: 7, emoji: "❄️", name: "雪花旅人" }, { id: 8, emoji: "⛄", name: "雪人旅人" }, { id: 9, emoji: "🌙", name: "月夜旅人" },
  { id: 10, emoji: "⭐", name: "星光旅人" }, { id: 11, emoji: "🌈", name: "彩虹旅人" }, { id: 12, emoji: "☁️", name: "雲海旅人" }
];

/* 遊戲設定：solo / multi 決定能不能單人或多人玩；之後新增遊戲只要加一行 */
const GAMES = {
  richman:     { name: "島主請留步", emoji: "🏝️", page: "richman.html", solo: true, multi: true, min: 2, max: 6 },
  poker99:     { name: "壓線 99 撲克局", emoji: "💯", page: "poker99.html", solo: true, multi: true, min: 2, max: 6 },
  mahjong:     { name: "靈島開胡搓八圈", emoji: "🀄", page: "mahjong.html", solo: true, multi: true, min: 2, max: 4 },
  take6:       { name: "第6倒楣鬼", emoji: "👻", page: "take6.html", solo: true, multi: true, min: 2, max: 10 },
  competition: { name: "失憶森林翻牌樂", emoji: "🧠", page: "competition.html", solo: true, multi: true, min: 2, max: 30 },
  joker:       { name: "調皮鬼牌躲貓貓", emoji: "🃏", page: "joker.html", solo: true, multi: true, min: 2, max: 6 },
  liardice:    { name: "骰來騙去", emoji: "🎲", page: "liardice.html", solo: true, multi: true, min: 2, max: 6 },
  reversi:     { name: "夾心翻翻棋", emoji: "☯️", page: "reversi.html", solo: true, multi: true, min: 2, max: 2 },
  gomoku:      { name: "五連靈石棋", emoji: "🪨", page: "gomoku.html", solo: true, multi: true, min: 2, max: 2 },
  bingo:       { name: "花語連線大賓果", emoji: "🌸", page: "bingo.html", solo: true, multi: true, min: 2, max: 30 },
  arena:       { name: "萌獸互毆嘉年華", emoji: "⚔️", page: "arena.html", solo: true, multi: true, min: 2, max: 2 }, // solo = 單人派對前夜祭（對電腦）
  minesweeper: { name: "別踩！毒菇叢林", emoji: "🍄", page: "minesweeper.html", solo: true, multi: true },
  balance:     { name: "偷放砝碼心機秤", emoji: "⚖️", page: "scales.html", solo: true, multi: true, min: 2, max: 2 },
  seal:        { name: "魔印翻轉大對決", emoji: "🔮", page: "seal.html", solo: true, multi: true, min: 2, max: 8 },
  bulls:       { name: "1A2B 符文破譯", emoji: "🔐", page: "bulls.html", solo: true, multi: true, min: 2, max: 30 },
  ultimate:    { name: "爆爆氣球終極碼", emoji: "🎈", page: "ultimate.html", solo: true, multi: true, min: 2, max: 8 },
  practice:    { name: "派對前夜祭", emoji: "🤖", page: "arena.html" } // 只用來記獎勵，不出現在選單（沒有 solo / multi）
};

/* 防刷分：perGame 可覆寫個別遊戲的門檻（擂台一場本來就只有幾回合，所以步數門檻較低） */
const ANTI_ABUSE = { dailyFeed: 6, /* 遊戲結算每天最多送幾個飼料（簽到、商店不算） */ minSteps: 8, minSeconds: 20, consolation: [1, 3], maxCoinsPerGame: 60,
  dailyCoins: { solo: 180, multi: 300 }, dailyExp: 600, dailyRare: 2, rapidRestartMs: 30e3, rapidFactor: 0.5,
  minContribution: 0.1, rareChance: 0.15, arenaRewardsPerDay: 8, bookDropChance: 0.05,
  perGame: { poker99: { minSteps: 4, minSeconds: 12 }, competition: { minSteps: 6, minSeconds: 12 }, joker: { minSteps: 5, minSeconds: 12 }, bingo: { minSteps: 5, minSeconds: 12 }, arena: { minSteps: 3, minSeconds: 20 }, practice: { minSteps: 3, minSeconds: 20 }, balance: { minSteps: 6, minSeconds: 15 }, seal: { minSteps: 6, minSeconds: 20 }, bulls: { minSteps: 3, minSeconds: 12 }, ultimate: { minSteps: 3, minSeconds: 10 } } };

/* 戰鬥常數（battle.js 讀取）。傷害 = 攻 × 威力% × 100 ÷ (100 + 防) × 浮動 */
const BATTLE = { turnMs: 15000, critRate: 10, critMult: 1.5, variance: 8, dodgeBase: 5, dodgeSwing: 40, dodgeMax: 30,
  burnPct: 4, burnTurns: 3, shieldCap: 40, buffCap: 40, toughTurns: 2, defendRedPct: 35,
  suddenFrom: 16, suddenPct: 4, maxTurns: 25, dmgMul: 1.3 };

/* 擂台單人派對前夜祭（practice.js 讀取）。想調 AI 強度、獎勵，只改這裡
   statMul  對手的 HP／攻／防／速倍率（1 = 與你同階段的標準值）
   train    對手特訓值占該階段上限的比例（0～1）
   native   對手是否帶自己的本命技
   slotCut  技能格比你的階段上限少幾格（最少仍有 1 格）
   brain    每回合有幾成機率照「打分數 AI」出招，其餘隨機亂出（0～1）
   look     預判強度：每組招式模擬幾次後選最佳（0 = 不預判；數字越大越準也越耗效能）
   reward   勝／平／敗各給的金幣與經驗（仍受每日金幣、經驗上限與防刷分限制）*/
const PRACTICE = {
  default: "normal", thinkMs: [350, 1100], rewardOn: true,
  levels: {
    easy:   { name: "簡單", emoji: "🌱", desc: "不帶本命技、技能少，常常亂出招，適合測手感", statMul: 1.0,  train: 1, native: false, slotCut: 2, brain: 0.25, look: 0,
      reward: { win: { coins: 6, exp: 8 },   draw: { coins: 3, exp: 4 },   lose: { coins: 2, exp: 3 } } },
    normal: { name: "普通", emoji: "🌿", desc: "有本命技，但少一個技能格，偶爾失誤", statMul: 0.97, train: 1, native: true,  slotCut: 1, brain: 0.65, look: 0,
      reward: { win: { coins: 10, exp: 12 }, draw: { coins: 5, exp: 6 },   lose: { coins: 3, exp: 4 } } },
    hard:   { name: "困難", emoji: "🔥", desc: "和你同等級、技能齊全，很少失誤", statMul: 1.0,  train: 1, native: true,  slotCut: 0, brain: 0.95, look: 0,
      reward: { win: { coins: 16, exp: 18 }, draw: { coins: 8, exp: 9 },   lose: { coins: 4, exp: 5 } } },
    hell:   { name: "地獄", emoji: "🌋", desc: "能力略高，還會預判你的出招，幾乎不失誤", statMul: 1.05, train: 1, native: true,  slotCut: 0, brain: 1,    look: 2,
      reward: { win: { coins: 24, exp: 26 }, draw: { coins: 12, exp: 13 }, lose: { coins: 5, exp: 6 } } }
  }
};
