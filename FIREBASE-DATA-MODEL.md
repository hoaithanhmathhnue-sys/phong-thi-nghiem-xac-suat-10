# Đặc tả Mô hình Dữ liệu & Phân quyền Firestore — Phòng Thí Nghiệm Xác Suất 10

Tài liệu này mô tả cấu trúc dữ liệu Cloud Firestore, cơ chế chống trùng bản ghi, phân quyền 3 vai trò và chế độ dự phòng ngoại tuyến (Offline/Demo) của ứng dụng **Phòng Thí Nghiệm Xác Suất 10** (Chu trình DGMĐ).

---

## 1. Ba vai trò và cơ chế xác thực

| Vai trò | Xác thực Firebase | Cách vào phòng | Quyền dữ liệu |
|---|---|---|---|
| **Giáo viên chủ phòng (`teacher`)** | Google Sign-In hoặc Email/Password (`sign_in_provider != 'anonymous'`) | Tạo phòng mới hoặc chọn phòng mình đã tạo | Tạo/sửa/xóa phòng mình tạo; đóng/mở nhận bài; bật/tắt chia sẻ tổng hợp lớp; xem realtime mọi tổ & tổng hợp cả lớp; nạp dữ liệu tổ vào Bước 2; xuất CSV tổng hợp; xóa bản ghi nháp/thử nghiệm. (Dự phòng `coTeacherUids` cho đồng giảng). |
| **Tổ giáo viên dự giờ (`observer`)** | Anonymous Auth ngầm (hoặc tài khoản GV đã đăng nhập) | Nhập **Mã dự giờ (`observerCode`)** hoặc mở link `?observe=XXXXXX` | **Chỉ đọc (Read-only)**: xem realtime kết quả từng tổ và bảng tổng hợp cả lớp theo từng trạm, lọc theo trạm/tổ, xuất CSV tham khảo. **Cấm tuyệt đối** tạo/sửa/xóa bài tổ học sinh và sửa cấu hình phòng. |
| **Tổ học sinh (`group`)** | Anonymous Auth ngầm — **không cần tài khoản, không mật khẩu, không thu dữ liệu cá nhân (PII)** | Nhập **Mã phòng (`roomCode`) + Tên tổ/nhóm** hoặc mở link `?room=XXXXXX` | Làm đủ 5 trạm (khóa ẩn giá trị lý thuyết mặc định); gửi/cập nhật duy nhất bài của tổ mình (`submitterUid == request.auth.uid`); xem kết quả của tổ mình và bảng tổng hợp chung của lớp (khi `shareClassSummary == true`). **Cấm** sửa/xóa bài tổ khác, **cấm** xóa bản ghi, **cấm** xem mã dự giờ/quản trị phòng. |

---

## 2. Cấu trúc Collections & Documents

### 2.1. Collection `rooms/{roomId}`
- **Document ID:** `rm_<roomcode_lowercase>_<4chars>` (chỉ chữ thường, số, gạch dưới, dài 6–64 ký tự).
- **Trường dữ liệu:**
  - `roomId`: `string` (required, 6..64, `== roomId`, bất biến)
  - `roomCode`: `string` (required, 6..8, khớp `^[A-Z0-9]{6,8}$`, bất biến — mã cho tổ học sinh)
  - `className`: `string` (required, 1..60, VD: `"10A1"`)
  - `roomTitle`: `string` (required, 1..120, VD: `"Tiết 2: Khảo sát Trạm 1–5"`)
  - `schoolName`: `string` (required, 0..120)
  - `teacherId`: `string` (required, 1..128, `== request.auth.uid` khi tạo, bất biến)
  - `teacherName`: `string` (required, 1..80)
  - `coTeacherUids`: `list<string>` (required, `<= 10` phần tử, mặc định `[]`)
  - `groups`: `list<string>` (required, 1..24 phần tử, mặc định `["Tổ 1", ..., "Tổ 9"]`)
  - `allowCustomGroup`: `bool` (required)
  - `active`: `bool` (required)
  - `acceptSubmissions`: `bool` (required)
  - `shareClassSummary`: `bool` (required)
  - `theoryLockPolicy`: `string` (required, `"default-locked" | "teacher-unlocked"`)
  - `defaultManualTrials`: `int` (required, `10..200`)
  - `createdAt`: `timestamp` (required, bất biến)
  - `updatedAt`: `timestamp` (required)

### 2.1b. Subcollection riêng tư của Giáo viên `rooms/{roomId}/private/teacherMeta`
- **Mục đích bảo mật:** Tách riêng `observerCode` khỏi tài liệu `rooms/{roomId}` để tổ học sinh khi đọc thông tin phòng tuyệt đối **không** nhìn thấy mã dự giờ của tổ giáo viên.
- **Quyền:** Chỉ Giáo viên chủ phòng (`teacherId == request.auth.uid` hoặc `uid in coTeacherUids`) được đọc/ghi.
- **Trường dữ liệu:** `roomId` (`== path roomId`, bất biến), `teacherId` (`== room.teacherId`, bất biến), `observerCode` (`^[A-Z0-9]{6,8}$`), `updatedAt` (`timestamp`).

### 2.2. Collection `roomCodes/{code}` (Tra cứu mã cho Tổ học sinh)
- **Quyền:** Chỉ cho `get` khi đã xác thực (cấm `list` để không lộ danh sách phòng khác). Chỉ GV chủ phòng được tạo/cập nhật/xóa.
- **Trường dữ liệu:**
  - `code`: `string` (`== path code`, `^[A-Z0-9]{6,8}$`, bất biến)
  - `roomId`: `string` (6..64, bất biến)
  - `className`: `string` (1..60)
  - `roomTitle`: `string` (1..120)
  - `teacherId`: `string` (1..128, bất biến)
  - `active`: `bool`
  - `updatedAt`: `timestamp`

### 2.3. Collection `observerCodes/{code}` (Tra cứu mã dự giờ chỉ đọc cho Tổ giáo viên)
- **Quyền:** Chỉ cho `get` khi đã xác thực (cấm `list`). Chỉ GV chủ phòng được tạo/cập nhật/xóa.
- **Trường dữ liệu:** Tương tự `roomCodes/{code}` (`code`, `roomId`, `className`, `roomTitle`, `teacherId`, `active`, `updatedAt`).

### 2.4. Subcollection `rooms/{roomId}/members/{uid}` (Xác thực tư cách trong phòng)
- **Mục đích:** Chứng minh client đã biết đúng `roomCode` (cho vai `group`) hoặc đúng `observerCode` (cho vai `observer`) của đúng phòng `roomId`, từ đó `firestore.rules` khóa chặt quyền đọc/ghi trong `submissions`.
- **Trường dữ liệu:**
  - `uid`: `string` (required, `== path uid == request.auth.uid`, bất biến)
  - `roomId`: `string` (required, `== path roomId`, bất biến)
  - `role`: `string` (required, `"group" | "observer"`, bất biến — không cho tự nâng lên `teacher` hay đổi từ `group` sang `observer`)
  - `accessCode`: `string` (required, 6..8, `^[A-Z0-9]{6,8}$` — với `group` phải khớp `roomCodes/{accessCode}.roomId == roomId` và `== room.roomCode`; với `observer` phải khớp `observerCodes/{accessCode}.roomId == roomId` và `active == true`, kiểm trực tiếp phía server Firestore Rules)
  - `groupKey`: `string` (required, 0..40 — với `group` khớp `^[a-z0-9-]{1,40}$`; với `observer` là `""`)
  - `groupName`: `string` (required, 1..60)
  - `joinedAt`: `timestamp` (required, bất biến)
  - `updatedAt`: `timestamp` (required)

### 2.5. Subcollection `rooms/{roomId}/submissions/{submissionId}` (Kết quả theo tổ — chống trùng)
- **Document ID xác định (Idempotent Upsert):** `submissionId = "${stationId}__${groupKey}"` (ví dụ: `s1__to-1`, `s2__nhom-4`, `s4__to-2`).
  - Mỗi tổ chỉ có **duy nhất 1 bản ghi cho mỗi trạm** trong một phòng.
  - Khi tổ chỉnh sửa và gửi lại, ứng dụng cập nhật đúng document đó, tăng `revision = old.revision + 1`, cập nhật `updatedAt`, giữ nguyên `createdAt`, `submitterUid`, `roomId`, `stationId`, `groupKey`.
- **Trường dữ liệu (Zero-PII — không lưu họ tên, email, SĐT học sinh):**
  - `submissionId`: `string` (required, `== path submissionId == stationId + "__" + groupKey`, bất biến)
  - `roomId`: `string` (required, `== path roomId`, bất biến)
  - `className`: `string` (required, 1..60)
  - `stationId`: `string` (required, `"s1" | "s2" | "s3" | "s4" | "s5"`, bất biến)
  - `stationShort`: `string` (required, 1..60)
  - `groupKey`: `string` (required, `^[a-z0-9-]{1,40}$`, bất biến)
  - `groupName`: `string` (required, 1..60)
  - `submitterUid`: `string` (required, `== request.auth.uid`, bất biến)
  - `revision`: `int` (required, `1..200`; `== 1` khi tạo mới, `== resource.data.revision + 1` khi cập nhật)
  - `prediction`: `map` với đúng 4 khóa `{ option, reason, customReason, locked }`:
    - `option`: `"" | "A" | "B" | "C"`
    - `reason`: `"" | "1" | "2" | "3" | "4"`
    - `customReason`: `string` (0..400)
    - `locked`: `bool`
  - `manual`: `map` với đúng 4 khóa `{ trials, observed, freqs, isDemo }`:
    - `trials`: `int` (`0..5000`)
    - `observed`: `map` (`<= 5` khóa biến cố, giá trị số `>= 0`)
    - `freqs`: `map` (`<= 5` khóa biến cố, giá trị số `0..1`)
    - `isDemo`: `bool`
  - `simulation`: `map` với đúng 6 khóa `{ total, hits, freqs, snapshots, mode4, classSize }`:
    - `total`: `int` (`0..500000`)
    - `hits`: `map` (`<= 5` khóa)
    - `freqs`: `map` (`<= 5` khóa)
    - `snapshots`: `map` (`<= 6` mốc: `100`, `1000`, `10000`, `50000`)
    - `mode4`: `"" | "4A" | "4B"`
    - `classSize`: `int` (`0..60`)
  - `reflection`: `map` với đúng 5 khóa `{ layer1, layer2, layer3, studentCalcInput, theoryUnlocked }`:
    - `layer1`: `string` (0..1000)
    - `layer2`: `string` (0..1000)
    - `layer3`: `string` (0..1000)
    - `studentCalcInput`: `string` (0..60)
    - `theoryUnlocked`: `bool`
  - `clientUpdatedIso`: `string` (required, 0..40)
  - `createdAt`: `timestamp` (required, bất biến)
  - `updatedAt`: `timestamp` (required)

---

## 3. Truy vấn Firestore & Tối ưu Index

Toàn bộ truy vấn được thiết kế để **không yêu cầu Composite Index** trên gói Firebase Spark miễn phí:
1. Danh sách phòng của GV: `where("teacherId", "==", uid)` trên `rooms` (sắp xếp theo `updatedAt` ở phía trình duyệt).
2. Tra cứu mã phòng / mã dự giờ: `getDoc(doc(db, "roomCodes", code))` và `getDoc(doc(db, "observerCodes", code))`.
3. Lắng nghe realtime kết quả lớp: `onSnapshot(collection(db, "rooms", roomId, "submissions"))` (mỗi phòng tối đa ~45 bản ghi = 9 tổ × 5 trạm, lọc theo trạm và tổ ngay trên trình duyệt, độ trễ 0 ms).
4. Trường hợp GV tắt `shareClassSummary`: tổ học sinh chỉ lắng nghe `where("submitterUid", "==", uid)` trên `rooms/{roomId}/submissions` (truy vấn 1 trường, không cần composite index).

---

## 4. Chế độ Offline / Demo & Hàng đợi đồng bộ

- Khi `window.PTN_FIREBASE_CONFIG` là `null` và trình duyệt chưa lưu cấu hình Firebase trong `localStorage`: ứng dụng tự chạy **Chế độ Offline / Demo cục bộ (`LocalDemoAdapter`)**, không nạp SDK từ Internet, không báo lỗi mạng.
- Chế độ Demo cục bộ sử dụng `localStorage` + `BroadcastChannel` để mô phỏng phòng học nhiều tab (1 tab Giáo viên + nhiều tab Tổ học sinh + tab Tổ giáo viên dự giờ) ngay trên một máy tính, luôn hiển thị rõ nhãn trạng thái **Chưa đồng bộ Firebase (Chế độ Offline/Demo)**.
- Khi đã cấu hình Firebase thật nhưng mất mạng đột xuất trong tiết học: kết quả tổ gửi được lưu vào hàng đợi `localStorage` (`ptn-xac-suat-10.pending-queue.v1`), báo rõ số bản ghi chờ đồng bộ và tự động gửi bù khi có mạng trở lại.
