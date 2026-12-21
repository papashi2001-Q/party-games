/* 天平砝碼搶分賽：參數 + 純規則（不碰畫面與存檔，之後多人模式可直接共用） */
"use strict";
/* ===== 平衡參數：實測後改這裡 ===== */
const SCALES = {
  prizes: [1, 2, 3, 4, 5, 6],          // 每回合的靈果分數（開局洗牌），數量 = 回合數
  weights: [1, 2, 3, 4, 5, 6, 7],      // 雙方手上的砝碼，每個只能用一次，數量要 ≥ 回合數
  default: "normal",
  levels: {                            // noise = 電腦亂出的機率
    easy:   { name: "簡單", noise: 1,    bonus: 0, reward: { win: 8,  draw: 5, lose: 3 } },
    normal: { name: "普通", noise: 0.35, bonus: 0, reward: { win: 14, draw: 8, lose: 4 } },
    hard:   { name: "困難", noise: 0.15, bonus: 1, reward: { win: 20, draw: 10, lose: 5 } },
    hell:   { name: "地獄", noise: 0.03, bonus: 1, reward: { win: 28, draw: 14, lose: 6 } }
  },
  exp: { win: 12, draw: 7, lose: 4 },
  winItem: { feed: 1 }                 // 獲勝多給的靈果飼料
};

const ScalesRules = {
  create(seed) { // 多人傳房間的 seed，兩邊洗出相同順序
    let x = (seed >>> 0) || 1;
    const rnd = seed === undefined ? Math.random : () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
    const p = SCALES.prizes.slice();
    for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
    return { prizes: p, round: 0, carry: 0, hands: [SCALES.weights.slice(), SCALES.weights.slice()], score: [0, 0], last: null, hist: [] };
  },
  over: (s) => s.round >= s.prizes.length,
  pot: (s) => s.carry + (s.prizes[s.round] || 0),
  play(s, a, b) { // 回傳新狀態；不合法就回傳原狀態
    if (ScalesRules.over(s) || !s.hands[0].includes(a) || !s.hands[1].includes(b)) return s;
    const pot = ScalesRules.pot(s), win = a === b ? -1 : a > b ? 0 : 1;
    const score = s.score.slice(); if (win >= 0) score[win] += pot;
    return { prizes: s.prizes, round: s.round + 1, carry: win < 0 ? pot : 0, score,
      hands: [s.hands[0].filter((w) => w !== a), s.hands[1].filter((w) => w !== b)], last: { a, b, win, pot },
      hist: (s.hist || []).concat([{ n: s.round, a, b, win, pot }]) }; // hist：每回合的紀錄（畫面的回合紀錄用）
  },
  aiPick(s, level) { // 只看公開資訊與自己的砝碼，不偷看玩家這回合出什麼
    const L = SCALES.levels[level], hand = s.hands[1];
    if (Math.random() < L.noise) return hand[Math.floor(Math.random() * hand.length)];
    const target = ScalesRules.pot(s) + L.bonus;
    return hand.reduce((best, w) => (Math.abs(w - target) < Math.abs(best - target) ? w : best), hand[0]);
  }
};
