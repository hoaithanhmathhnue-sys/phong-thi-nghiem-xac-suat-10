# Phòng Thí Nghiệm Xác Suất 10 (Chu trình DGMĐ)

Ứng dụng web học tập tương tác trực quan phục vụ Sáng kiến kinh nghiệm: **“Thiết kế và tổ chức ‘Phòng thí nghiệm xác suất’ theo chu trình Dự đoán - Gieo thật - Mô phỏng - Đối chiếu trong dạy học xác suất lớp 10”** tại **Trường PTDTNT THCS và THPT An Giang 1** (Lớp thực nghiệm **10A1 – 36 HS**, Lớp đối chứng **10A3 – 35 HS**).

## 1. Tính năng cốt lõi đồng bộ với SKKN

- **Chạy 100% trên trình duyệt (Client-side Offline):** Mở trực tiếp tệp `index.html` trên máy tính phòng học/mạng LAN không cần Internet, không cần đăng nhập và không thu thập thông tin cá nhân học sinh.
- **Đầy đủ 5 trạm thí nghiệm chuẩn chương Xác suất cổ điển lớp 10:**
  1. **Trạm 1:** Tung hai đồng xu cân đối (`SS, SN, NS, NN`) — bác bỏ thiên lệch đồng khả năng $\frac{1}{3}$ vs $\frac{1}{2}$.
  2. **Trạm 2:** Gieo hai xúc xắc Đỏ – Xanh — khảo sát tổng 2 đến 12, bảng không gian mẫu $6 \times 6$, so sánh tổng 6 ($\frac{5}{36}$) và tổng 7 ($\frac{6}{36} = \frac{1}{6}$).
  3. **Trạm 3:** Gieo ba xúc xắc — Bài toán Galilei (tổng 9 = $\frac{25}{216}$ vs tổng 10 = $\frac{27}{216} = \frac{1}{8}$), hỗ trợ cỡ mẫu $100 \to 50\,000$ và chế độ gộp 9 nhóm ($90\,000$ lần).
  4. **Trạm 4:** Rút 2 bi không hoàn lại từ hộp 3 đỏ – 2 xanh với 2 chế độ: **4A** (rút đồng thời 2 bi đỏ = $\frac{3}{10}$) và **4B** (rút lần lượt so sánh bi 1 đỏ với bi 2 đỏ = $\frac{12}{20} = \frac{3}{5}$).
  5. **Trạm 5:** Trùng ngày sinh trong lớp học — mặc định sĩ số lớp 10A1 ($n = 36 \Rightarrow P \approx 0,832$), đối chiếu nhanh lớp 10A3 ($n = 35 \Rightarrow P \approx 0,814$), kèm hướng dẫn tránh tràn số `Math ERROR` trên Casio fx-580VN X.
- **Tích hợp đủ 4 bước chu trình DGMĐ trong từng trạm:** Dự đoán 2 tầng (đồng hồ 3 phút + thống kê thẻ màu 36 HS) → Gieo thật & Gộp 9 nhóm (540 hoặc 270 lần, có biểu đồ cộng dồn trực tiếp) → Mô phỏng cỡ lớn (**khóa ẩn giá trị lý thuyết mặc định**, yêu cầu tính tay trước khi mở đối chiếu) → Báo cáo 3 đối chiếu, lưu **Ngân hàng thẻ ngộ nhận**, xuất **CSV** và in **Phiếu sổ thí nghiệm A4**.
- **Tab Luyện tập & Nhập đề Word (`.docx`):** Tích hợp sẵn bộ đề Xác suất 10 chuẩn cấu trúc 2025 (Trắc nghiệm, Đúng/Sai 4 ý, Trả lời ngắn), hỗ trợ nhập file Word có MathType / OMML / ảnh minh họa và hiển thị KaTeX ngoại tuyến.

## 2. Cách chạy ngoại tuyến trên lớp học

Chỉ cần giải nén thư mục `phong-thi-nghiem-xac-suat-10` vào máy tính phòng học (hoặc máy chủ mạng LAN trường nội trú) và bấm đúp tệp `index.html` để mở bằng Chrome / Edge.

## 3. Cách đưa lên GitHub và Deploy lên Vercel (3 phút)

Dự án đã có sẵn `vercel.json`, `.gitignore` (chặn đẩy nhầm tệp đề thi `.docx`/`.xlsx`) và không cần bước build phức tạp.

### Bước 1: Tạo kho chứa GitHub và đẩy mã nguồn
Mở PowerShell tại thư mục `phong-thi-nghiem-xac-suat-10` và chạy:

```powershell
git init
git add .
git commit -m "Khoi tao Web App Phong thi nghiem xac suat 10 (Chu trinh DGMD)"
git branch -M main
git remote add origin https://github.com/<ten-tai-khoan-github>/phong-thi-nghiem-xac-suat-10.git
git push -u origin main
```

### Bước 2: Deploy trực tiếp trên Vercel
1. Truy cập [https://vercel.com](https://vercel.com) và đăng nhập bằng tài khoản GitHub.
2. Bấm **Add New... → Project** → chọn kho `phong-thi-nghiem-xac-suat-10`.
3. Giữ nguyên **Framework Preset: Other** (Build Command để trống, Output Directory để trống).
4. Bấm **Deploy**. Sau ~20 giây, Vercel sẽ cấp đường dẫn công khai dạng `https://phong-thi-nghiem-xac-suat-10.vercel.app` để dán trực tiếp vào SKKN và Phụ lục 5.
