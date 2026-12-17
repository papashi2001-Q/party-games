/* ===== firebase-config.js =====
 * 把 Firebase 控制台給你的 firebaseConfig 貼在下面「貼上區」。
 * 沒填或保留預設值時，Net 模組會自動進入「僅單人模式」，
 * 單人遊玩與電子雞完全不受影響。
 */

// ▼▼▼ 貼上區開始（取代整個 firebaseConfig 物件） ▼▼▼
const firebaseConfig = {
  apiKey: "AIzaSyCUbYTkojMgWkrs8h4gSyJ9SrZa5p4CId0",
  authDomain: "multiplayer-retro-mini-games.firebaseapp.com",
  databaseURL: "https://multiplayer-retro-mini-games-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "multiplayer-retro-mini-games",
  storageBucket: "multiplayer-retro-mini-games.firebasestorage.app",
  messagingSenderId: "451363161935",
  appId: "1:451363161935:web:208fb864d41119eac0673a"
};
// ▲▲▲ 貼上區結束 ▲▲▲

// 判斷是否已填寫（不要修改）
window.FIREBASE_CONFIG = firebaseConfig;
window.FIREBASE_READY =
  !!firebaseConfig.apiKey &&
  !firebaseConfig.apiKey.startsWith("YOUR_") &&
  !!firebaseConfig.databaseURL &&
  !firebaseConfig.databaseURL.includes("YOUR_");
