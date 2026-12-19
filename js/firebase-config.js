/**
 * Cấu hình Firebase của ứng dụng Phòng Thí Nghiệm Xác Suất 10.
 * Project: ptn-xac-suat-10 (tài khoản hoaithanhmath.hnue@gmail.com)
 * Cấu hình web này là định danh công khai của app, bảo mật nằm ở Firestore Rules.
 */
(function (global) {
  "use strict";

  global.PTN_FIREBASE_CONFIG = {
    apiKey: "AIzaSyBMkvJHXetbu3oYzR39D5EI6mZuxq54Ro4",
    authDomain: "ptn-xac-suat-10.firebaseapp.com",
    projectId: "ptn-xac-suat-10",
    storageBucket: "ptn-xac-suat-10.firebasestorage.app",
    messagingSenderId: "771774865997",
    appId: "1:771774865997:web:90d0cbc8185b97d6d67204"
  };
})(typeof window !== "undefined" ? window : globalThis);
