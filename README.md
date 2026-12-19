# Phòng Thí Nghiệm Xác Suất 10 (Chu trình DGMĐ — Bản vá sạch chuẩn hồ sơ SKKN)

Ứng dụng web học tập tương tác trực quan chạy **100% ngoại tuyến** phục vụ Sáng kiến kinh nghiệm: **“Thiết kế và tổ chức ‘Phòng thí nghiệm xác suất’ theo chu trình Dự đoán - Gieo thật - Mô phỏng - Đối chiếu trong dạy học xác suất lớp 10”** của tác giả **Nguyễn Minh Trường**, Tổ Toán — **Trường PTDTNT THCS và THPT An Giang 1** (Lớp thực nghiệm **10A1 – 36 HS**, Lớp đối chứng **10A3 – 35 HS**, năm học 2026–2027).

## 1. Tính năng cốt lõi đồng bộ với SKKN

- **Chạy 100% ngoại tuyến trên trình duyệt (Client-side Offline):** Mở trực tiếp tệp `index.html` trên máy tính phòng học hoặc mạng nội bộ trường, không cần Internet, không đăng nhập và không thu thập dữ liệu cá nhân học sinh.
- **Đầy đủ 5 trạm thí nghiệm chuẩn chương Xác suất cổ điển lớp 10:**
  1. **Trạm 1:** Tung hai đồng xu cân đối (`SS, SN, NS, NN`) — bác bỏ thiên lệch đồng khả năng $\frac{1}{3}$ so với $\frac{1}{2}$.
  2. **Trạm 2:** Gieo hai xúc xắc Đỏ – Xanh — khảo sát tổng 2 đến 12, bảng không gian mẫu $6 \times 6$, so sánh tổng 6 ($\frac{5}{36}$) và tổng 7 ($\frac{6}{36} = \frac{1}{6}$).
  3. **Trạm 3:** Gieo ba xúc xắc — Bài toán Galilei (tổng 9 = $\frac{25}{216}$ so với tổng 10 = $\frac{27}{216} = \frac{1}{8}$), hỗ trợ cỡ mẫu $100 \to 50\,000$ và chế độ gộp 9 nhóm ($90\,000$ lần).
  4. **Trạm 4:** Rút 2 bi không hoàn lại từ hộp 3 đỏ – 2 xanh với 2 chế độ: **4A** (rút đồng thời 2 bi đỏ = $\frac{3}{10}$) và **4B** (rút lần lượt so sánh bi 1 đỏ với bi 2 đỏ = $\frac{12}{20} = \frac{3}{5}$).
  5. **Trạm 5:** Trùng ngày sinh trong lớp học — mặc định sĩ số lớp 10A1 ($n = 36 \Rightarrow P \approx 0{,}832$), đối chiếu nhanh lớp 10A3 ($n = 35 \Rightarrow P \approx 0{,}814$), kèm hướng dẫn bấm máy Casio fx-580VN X (tính trực tiếp được đến $n = 39$; từ $n = 40$ thì $365^n$ vượt $10^{100}$ nên dùng tích các tỉ số để tránh `Math ERROR`).
- **Tích hợp đủ 4 bước chu trình DGMĐ trong từng trạm:** Dự đoán 2 tầng (đồng hồ 3 phút + thống kê thẻ màu 36 HS) → Gieo thật & Gộp 9 nhóm (540 hoặc 270 lần, có đồ thị cộng dồn trực tiếp) → Mô phỏng cỡ lớn (**khóa ẩn giá trị lý thuyết mặc định**, yêu cầu tính tay trước khi mở đối chiếu) → Báo cáo 3 đối chiếu, lưu **Ngân hàng thẻ ngộ nhận**, xuất **CSV** (UTF-8 BOM) và in **Phiếu sổ thí nghiệm A4**.
- **Tab Luyện tập & Nhập đề Word (`.docx`):** Tích hợp sẵn bộ đề Xác suất 10 chuẩn cấu trúc 2025 (Trắc nghiệm, Đúng/Sai 4 ý, Trả lời ngắn), hỗ trợ nhập file Word có MathType / OMML / hình ảnh và hiển thị KaTeX ngoại tuyến.

## 2. Cách chạy ngoại tuyến & Phòng học trực tuyến Firebase

- **Chế độ Ngoại tuyến / Demo cục bộ (mặc định):** Mở trực tiếp tệp `index.html` bằng Chrome hoặc Edge — toàn bộ 5 trạm thí nghiệm, chu trình DGMĐ, khóa ẩn lý thuyết và nhập đề `.docx` chạy 100% không cần Internet. Có thể thử nghiệm phòng học nhiều tổ ngay trên cùng trình duyệt bằng chế độ Demo cục bộ (`BroadcastChannel` + `localStorage`).
- **Chế độ Phòng học Firebase Realtime (khi thầy kích hoạt Firebase Project):**
  1. Tạo Firebase Project gói Spark miễn phí, bật Authentication (Google / Email-Password cho Giáo viên + Anonymous cho Tổ học sinh) và tạo Cloud Firestore (Production mode).
  2. Xuất bản bộ quy tắc bảo mật từ tệp `firestore.rules` (xem chi tiết cấu trúc dữ liệu ở `FIREBASE-DATA-MODEL.md`).
  3. Điền `firebaseConfig` của thầy vào `js/firebase-config.js` (dựa trên mẫu `js/firebase-config.example.js`) hoặc dán trực tiếp trong mục **Phòng học & Tổng hợp → Cài đặt Firebase thật**.
  4. **3 vai trò phân quyền rõ ràng:**
     - **Giáo viên chủ phòng:** tạo phòng lấy mã tổ học sinh (`roomCode`) và mã dự giờ riêng (`observerCode`), xem realtime kết quả từng tổ & tổng hợp cả lớp, lọc theo phòng/lớp/trạm, nạp số liệu vào Bước 2, xuất CSV tổng hợp, xóa bản ghi thử nghiệm.
     - **Tổ học sinh:** tham gia bằng `Mã phòng + Tên tổ` (không cần tài khoản, không mật khẩu, không thu PII), gửi/cập nhật kết quả từng trạm không tạo bản trùng (`${stationId}__${groupKey}`), xem bài tổ mình & tổng hợp chung của lớp.
     - **Tổ giáo viên dự giờ:** vào bằng mã/link dự giờ (`?observe=CODE`) ở chế độ **chỉ đọc**, xem realtime toàn bộ bảng tổng hợp lớp nhưng không sửa/xóa được bài tổ học sinh.

## 3. Các lỗi đã khắc phục trong bản vá (17/12/2026)

1. **Sửa Lỗi 1 (Trạm 4 Bước 4 & Phiếu A4):** Đồng bộ đúng biến cố theo chế độ 4A (`Cả 2 bi Đỏ`, $30\%$) và 4B (`Bi 2 màu Đỏ`, $60\%$) giữa Bước 2 gieo thật, Bước 3 mô phỏng và Bước 4 đối chiếu; bổ sung nút chuyển nhanh 4A/4B ngay ở Bước 4 và in đầy đủ nội dung câu lý do tầng 2 trên Phiếu A4.
2. **Sửa Lỗi 2 (`z-index` modal soạn đề `.docx`):** Nâng `.qb-ov` lên `z-index: 200` (cao hơn `.topbar` = `100`), nút đóng `✕` hiển thị trọn vẹn và bấm được bình thường.
3. **Sửa Lỗi 3 (KaTeX Trạm 5 mất ký hiệu `%)`):** Thoát đúng `\%` và dấu phẩy thập phân `{,}` trong `updateBirthdayClassSize` (`js/stations.js`), hiển thị đầy đủ `(83,2%)` trên mọi sĩ số lớp $n$.
4. **Sửa Lỗi 4 (Lộ đáp án ở dòng mô tả đầu trạm):** Bổ sung mô tả `objectiveLocked` không chứa đáp án phân số khi lý thuyết đang ở trạng thái khóa ẩn mặc định.
5. **Sửa Lỗi 5 (Mất con trỏ ở ô nhập phiếu lớp `.vote-input`):** Cập nhật tại chỗ thanh tỉ lệ và tổng số phiếu trên sự kiện `oninput` thay vì dựng lại toàn bộ DOM.
6. **Chuẩn hóa hồ sơ tác giả Nguyễn Minh Trường:** Gỡ bỏ hoàn toàn biểu trưng bên thứ ba và các đường dẫn trực tuyến ngoài trường, thay bằng biểu trưng Tổ Toán — Trường PTDTNT THCS và THPT An Giang 1 (`assets/logo-to-toan.svg`).
