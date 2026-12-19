/**
 * TỆP CẤU HÌNH MẪU FIREBASE (KHÔNG CHỨA KHÓA THẬT)
 * ---------------------------------------------------------------------------
 * Cách kích hoạt Firebase thật cho Phòng Thí Nghiệm Xác Suất 10:
 *   Cách 1 (Không cần sửa mã nguồn):
 *     Mở app → bấm nút "Phòng học / Kết nối" trên thanh trên cùng → chọn
 *     "Cài đặt Firebase" → dán đoạn firebaseConfig từ Firebase Console → Lưu.
 *   Cách 2 (Cấu hình cố định cho cả lớp):
 *     Sao chép nội dung bên dưới vào tệp `js/firebase-config.js` và thay 6 giá
 *     trị bằng thông số Web App của chính dự án Firebase do thầy tạo.
 *
 * Lưu ý bảo mật:
 *   - KHÔNG đưa mật khẩu, Service Account key hay API key dịch vụ khác vào đây.
 *   - Bật Firebase Authentication (Google / Email-Password cho GV + Anonymous
 *     cho tổ học sinh) và xuất bản tệp `firestore.rules` ở Production mode.
 */
(function (global) {
  "use strict";

  global.PTN_FIREBASE_CONFIG_EXAMPLE = {
    apiKey: "THAY_BANG_API_KEY_WEB_APP_CUA_THAY",
    authDomain: "ten-project-cua-thay.firebaseapp.com",
    projectId: "ten-project-cua-thay",
    storageBucket: "ten-project-cua-thay.firebasestorage.app",
    messagingSenderId: "000000000000",
    appId: "1:000000000000:web:0000000000000000000000"
  };
})(typeof window !== "undefined" ? window : globalThis);
