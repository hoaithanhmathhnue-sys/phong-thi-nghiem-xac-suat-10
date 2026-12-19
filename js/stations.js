/**
 * Định nghĩa toán học, 5 trạm thí nghiệm, công thức xác suất cổ điển và hạt nhân mô phỏng
 * Đồng bộ 100% với SKKN Toán 10 - Trường PTDTNT THCS và THPT An Giang 1 (10A1: 36 HS; 10A3: 35 HS)
 */
(function (global) {
  "use strict";

  function birthdayExactProb(n) {
    if (n <= 1) return 0;
    if (n > 365) return 1;
    let pNoMatch = 1;
    for (let k = 0; k < n; k++) {
      pNoMatch *= (365 - k) / 365;
    }
    return 1 - pNoMatch;
  }

  function formatVN(num, digits) {
    if (num === null || num === undefined || Number.isNaN(num)) return "—";
    return Number(num).toFixed(digits === undefined ? 4 : digits).replace(".", ",");
  }

  function formatPct(num, digits) {
    if (num === null || num === undefined || Number.isNaN(num)) return "—";
    return (Number(num) * 100).toFixed(digits === undefined ? 1 : digits).replace(".", ",") + "%";
  }

  function parseStudentNumber(raw) {
    if (!raw || typeof raw !== "string") return NaN;
    let s = raw.trim().replace(",", ".").replace(/\s+/g, "");
    if (!s) return NaN;
    if (s.endsWith("%")) {
      const v = Number(s.slice(0, -1));
      return Number.isFinite(v) ? v / 100 : NaN;
    }
    if (s.includes("/")) {
      const parts = s.split("/");
      if (parts.length !== 2) return NaN;
      const a = Number(parts[0]);
      const b = Number(parts[1]);
      return Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? a / b : NaN;
    }
    const v = Number(s);
    return Number.isFinite(v) ? v : NaN;
  }

  // Các trạm thí nghiệm chuẩn SKKN
  const STATIONS = {
    s1: {
      id: "s1",
      short: "Trạm 1: 2 Đồng xu",
      title: "Trạm 1 — Tung đồng thời hai đồng xu cân đối",
      lesson: "Tiết 1: Phép thử, không gian mẫu và biến cố",
      objectiveLocked: "Khảo sát phép thử tung đồng thời hai đồng xu cân đối, kiểm chứng trực giác ban đầu về biến cố “một mặt sấp, một mặt ngửa”.",
      objective: "Phát hiện và bác bỏ thiên lệch đồng khả năng (lỗi d’Alembert: nhầm xác suất “một sấp một ngửa” là 1/3 thay vì 1/2).",
      predict: {
        question: "Tung đồng thời hai đồng xu cân đối (một đồng Vàng, một đồng Bạc). Xác suất để xuất hiện đúng “một mặt sấp và một mặt ngửa” bằng bao nhiêu?",
        options: [
          { key: "A", label: "A. $\\dfrac{1}{3}$" },
          { key: "B", label: "B. $\\dfrac{1}{2}$" },
          { key: "C", label: "C. $\\dfrac{1}{4}$" }
        ],
        correctOption: "B",
        reasons: [
          { key: "1", label: "(1) Có 3 khả năng: 2 sấp, 2 ngửa, 1 sấp 1 ngửa nên mỗi khả năng có xác suất $\\frac{1}{3}$.", tag: "Thiên lệch đồng khả năng (Lecoutre, 1992)" },
          { key: "2", label: "(2) Có 4 kết quả đồng khả năng ($SS, SN, NS, NN$), trong đó có 2 kết quả thỏa mãn nên bằng $\\frac{2}{4}=\\frac{1}{2}$.", tag: "Lập luận chuẩn theo không gian mẫu đồng khả năng" },
          { key: "3", label: "(3) Mỗi đồng xu có 2 mặt, ghép lại chỉ có 1 trường hợp vừa sấp vừa ngửa trên 4 khả năng.", tag: "Nhầm biến cố tổ hợp với một kết quả đơn" },
          { key: "4", label: "(4) Lý do khác của nhóm...", tag: "Lý do tự viết của học sinh" }
        ],
        correctReason: "2"
      },
      manual: {
        series: [
          { key: "sn", label: "Số lần ra 1 Sấp 1 Ngửa", color: "#1d4ed8", exact: 0.5 }
        ],
        hint: "Mỗi nhóm trong 9 nhóm lớp 10A1 tung 2 đồng xu khác màu 60 lần, đếm số lần ra đúng 1 Sấp 1 Ngửa rồi nhập vào cột tương ứng."
      },
      sim: {
        sizes: [100, 1000, 10000],
        categories: [
          { key: "SS", label: "SS (2 Sấp)", exact: 0.25, color: "#64748b" },
          { key: "SN", label: "SN (Vàng S, Bạc N)", exact: 0.25, color: "#2563eb" },
          { key: "NS", label: "NS (Vàng N, Bạc S)", exact: 0.25, color: "#0ea5e9" },
          { key: "NN", label: "NN (2 Ngửa)", exact: 0.25, color: "#94a3b8" }
        ],
        tracked: [
          { key: "oneHoneT", label: "Biến cố A: Một sấp, một ngửa (SN hoặc NS)", exact: 0.5, exactTex: "\\frac{2}{4} = \\frac{1}{2} = 0{,}5", color: "#1d4ed8" }
        ],
        runOne: function () {
          const c1 = Math.random() < 0.5 ? "S" : "N";
          const c2 = Math.random() < 0.5 ? "S" : "N";
          const code = c1 + c2;
          return {
            c1, c2, code,
            catKey: code,
            hits: { oneHoneT: c1 !== c2 ? 1 : 0 },
            label: `Đồng Vàng: ${c1 === "S" ? "Sấp" : "Ngửa"} · Đồng Bạc: ${c2 === "S" ? "Sấp" : "Ngửa"} → (${code})`
          };
        }
      },
      theory: {
        promptLabel: "Nhập kết quả tính $P(\\text{một sấp một ngửa})$ của nhóm (vd: 1/2 hoặc 0,5):",
        targetExact: 0.5,
        summaryTex: "$$\\Omega = \\{SS;\\, SN;\\, NS;\\, NN\\},\\quad n(\\Omega) = 4.$$ $$A = \\{SN;\\, NS\\} \\Rightarrow P(A) = \\frac{n(A)}{n(\\Omega)} = \\frac{2}{4} = \\frac{1}{2} = 0{,}5.$$",
        note: "Nếu viết không gian mẫu là {2 sấp; 2 ngửa; 1 sấp 1 ngửa} thì ba kết quả KHÔNG đồng khả năng vì “1 sấp 1 ngửa” thực chất gồm hai kết quả phân biệt SN và NS."
      }
    },

    s2: {
      id: "s2",
      short: "Trạm 2: 2 Xúc xắc",
      title: "Trạm 2 — Gieo hai con xúc xắc cân đối (Khảo sát tổng 2 đến 12)",
      lesson: "Tiết 2: Định nghĩa cổ điển của xác suất (Kế hoạch bài dạy minh họa Phụ lục 1)",
      objectiveLocked: "Khảo sát tổng số chấm từ 2 đến 12 khi gieo hai con xúc xắc Đỏ – Xanh; so sánh khả năng xuất hiện của tổng 6 và tổng 7.",
      objective: "So sánh tổng 6 ($5/36$) và tổng 7 ($6/36=1/6$); kiểm chứng điều kiện đồng khả năng qua bảng $6\\times 6$ cặp $(i;j)$.",
      predict: {
        question: "Gieo đồng thời hai con xúc xắc cân đối (một con Đỏ, một con Xanh). Tổng số chấm bằng 6 hay bằng 7 dễ xuất hiện hơn?",
        options: [
          { key: "A", label: "A. Tổng bằng 6 dễ xuất hiện hơn" },
          { key: "B", label: "B. Tổng bằng 7 dễ xuất hiện hơn" },
          { key: "C", label: "C. Khả năng xuất hiện như nhau" }
        ],
        correctOption: "B",
        reasons: [
          { key: "1", label: "(1) Mỗi tổng từ 2 đến 12 chỉ là một kết quả nên khả năng xuất hiện như nhau.", tag: "Thiên lệch đồng khả năng (Lecoutre, 1992)" },
          { key: "2", label: "(2) Tổng 7 có 6 cặp $(i;j)$ tạo thành, nhiều hơn tổng 6 chỉ có 5 cặp.", tag: "Lập luận chuẩn theo bảng $6\\times 6$ đồng khả năng" },
          { key: "3", label: "(3) Tổng nhỏ hơn thường dễ ra hơn.", tag: "Trực giác cảm tính chưa dựa vào không gian mẫu" },
          { key: "4", label: "(4) Lý do khác của nhóm...", tag: "Lý do tự viết của học sinh" }
        ],
        correctReason: "2"
      },
      manual: {
        series: [
          { key: "sum7", label: "Số lần Tổng = 7", color: "#1d4ed8", exact: 6 / 36 },
          { key: "sum6", label: "Số lần Tổng = 6", color: "#be123c", exact: 5 / 36 }
        ],
        hint: "Mỗi nhóm gieo 2 xúc xắc khác màu 60 lần (9 nhóm lớp 10A1 = 540 lần), ghi số lần ra Tổng 7 và Tổng 6 để quan sát hai đường tần suất cộng dồn tách dần nhau."
      },
      sim: {
        sizes: [100, 1000, 10000],
        categories: Array.from({ length: 11 }, (_, idx) => {
          const sum = idx + 2;
          const ways = 6 - Math.abs(sum - 7);
          return {
            key: String(sum),
            label: String(sum),
            exact: ways / 36,
            color: sum === 7 ? "#1d4ed8" : sum === 6 ? "#be123c" : "#64748b"
          };
        }),
        tracked: [
          { key: "sum7", label: "Biến cố Tổng = 7", exact: 6 / 36, exactTex: "\\frac{6}{36} = \\frac{1}{6} \\approx 0{,}1667", color: "#1d4ed8" },
          { key: "sum6", label: "Biến cố Tổng = 6", exact: 5 / 36, exactTex: "\\frac{5}{36} \\approx 0{,}1389", color: "#be123c" }
        ],
        runOne: function () {
          const d1 = 1 + Math.floor(Math.random() * 6);
          const d2 = 1 + Math.floor(Math.random() * 6);
          const s = d1 + d2;
          return {
            d1, d2, sum: s,
            catKey: String(s),
            hits: { sum7: s === 7 ? 1 : 0, sum6: s === 6 ? 1 : 0 },
            label: `Xúc xắc Đỏ: ${d1} · Xúc xắc Xanh: ${d2} → Tổng = ${s}`
          };
        }
      },
      theory: {
        promptLabel: "Nhập kết quả tính $P(\\text{tổng } 7)$ của nhóm (vd: 6/36 hoặc 1/6):",
        targetExact: 6 / 36,
        summaryTex: "$$\\Omega = \\{(i; j) : i, j \\in \\{1;2;3;4;5;6\\}\\},\\quad n(\\Omega) = 36.$$ $$P(\\text{tổng } 7) = \\frac{6}{36} = \\frac{1}{6} \\approx 0{,}1667 > P(\\text{tổng } 6) = \\frac{5}{36} \\approx 0{,}1389.$$",
        note: "Cặp (1; 5) và (5; 1) là hai kết quả khác nhau khi phân biệt hai xúc xắc Đỏ và Xanh; riêng cặp (3; 3) của tổng 6 chỉ có 1 cách xuất hiện nên tổng 6 có 5 cặp còn tổng 7 có 6 cặp."
      }
    },

    s3: {
      id: "s3",
      short: "Trạm 3: 3 Xúc xắc (Galilei)",
      title: "Trạm 3 — Gieo ba con xúc xắc: Bài toán Galilei (Tổng 9 vs Tổng 10)",
      lesson: "Tiết 3: Tính xác suất bằng tổ hợp và đếm kết quả có thứ tự",
      objectiveLocked: "Khảo sát bài toán lịch sử Galilei khi gieo ba con xúc xắc: so sánh khả năng xuất hiện của tổng 9 và tổng 10 ở cỡ mẫu lớn.",
      objective: "Phân biệt số cách phân tích không thứ tự (đều 6 cách) với số kết quả có thứ tự đồng khả năng: $25/216$ và $27/216$.",
      predict: {
        question: "Gieo đồng thời ba con xúc xắc cân đối. Cả tổng 9 và tổng 10 đều có đúng 6 cách viết thành tổng ba số từ 1 đến 6. Theo em, biến cố nào dễ xuất hiện hơn?",
        options: [
          { key: "A", label: "A. Tổng 9 dễ xuất hiện hơn" },
          { key: "B", label: "B. Tổng 10 dễ xuất hiện hơn" },
          { key: "C", label: "C. Hai tổng có xác suất bằng nhau" }
        ],
        correctOption: "B",
        reasons: [
          { key: "1", label: "(1) Vì cả tổng 9 và tổng 10 đều có 6 cách phân tích nên xác suất bằng nhau.", tag: "Thiên lệch đồng khả năng trên tập bộ không thứ tự (Lecoutre, 1992)" },
          { key: "2", label: "(2) Đếm có thứ tự trên 216 kết quả: tổng 10 có 27 kết quả, còn tổng 9 chỉ có 25 kết quả.", tag: "Lập luận chuẩn theo hoán vị kết quả có thứ tự" },
          { key: "3", label: "(3) Tổng 9 nhỏ hơn nên dễ ra hơn.", tag: "Trực giác cảm tính không qua đếm không gian mẫu" },
          { key: "4", label: "(4) Lý do khác của nhóm...", tag: "Lý do tự viết của học sinh" }
        ],
        correctReason: "2"
      },
      manual: {
        series: [
          { key: "sum10", label: "Số lần Tổng = 10", color: "#1d4ed8", exact: 27 / 216 },
          { key: "sum9", label: "Số lần Tổng = 9", color: "#be123c", exact: 25 / 216 }
        ],
        hint: "Gieo tay 540 lần rất khó tách rạch ròi chênh lệch nhỏ 0,0093 giữa 27/216 và 25/216 — đây là động cơ thực tế để chuyển sang mô phỏng 10 000 đến 50 000 / 90 000 lần ở Bước 3."
      },
      sim: {
        sizes: [100, 1000, 10000, 50000, 90000],
        categories: Array.from({ length: 16 }, (_, idx) => {
          const sum = idx + 3;
          let ways = 0;
          for (let a = 1; a <= 6; a++) {
            for (let b = 1; b <= 6; b++) {
              const c = sum - a - b;
              if (c >= 1 && c <= 6) ways++;
            }
          }
          return {
            key: String(sum),
            label: String(sum),
            exact: ways / 216,
            color: sum === 10 ? "#1d4ed8" : sum === 9 ? "#be123c" : "#64748b"
          };
        }),
        tracked: [
          { key: "sum10", label: "Biến cố Tổng = 10", exact: 27 / 216, exactTex: "\\frac{27}{216} = \\frac{1}{8} = 0{,}1250", color: "#1d4ed8" },
          { key: "sum9", label: "Biến cố Tổng = 9", exact: 25 / 216, exactTex: "\\frac{25}{216} \\approx 0{,}1157", color: "#be123c" }
        ],
        runOne: function () {
          const d1 = 1 + Math.floor(Math.random() * 6);
          const d2 = 1 + Math.floor(Math.random() * 6);
          const d3 = 1 + Math.floor(Math.random() * 6);
          const s = d1 + d2 + d3;
          return {
            d1, d2, d3, sum: s,
            catKey: String(s),
            hits: { sum10: s === 10 ? 1 : 0, sum9: s === 9 ? 1 : 0 },
            label: `Đỏ: ${d1} · Xanh: ${d2} · Vàng: ${d3} → Tổng = ${s}`
          };
        }
      },
      theory: {
        promptLabel: "Nhập kết quả tính $P(\\text{tổng } 10)$ của nhóm (vd: 27/216 hoặc 1/8):",
        targetExact: 27 / 216,
        summaryTex: "$$n(\\Omega) = 6^3 = 216.\\quad P(\\text{tổng } 9) = \\frac{25}{216} \\approx 0{,}1157,\\quad P(\\text{tổng } 10) = \\frac{27}{216} = \\frac{1}{8} = 0{,}1250.$$",
        note: "Hiệu xác suất chỉ là 2/216 ≈ 0,0093 nên gieo bằng tay rất khó phát hiện; dùng chế độ 50 000 lần hoặc Gộp 9 nhóm (90 000 lần) giúp học sinh thấy đường Tổng 10 nằm ổn định phía trên đường Tổng 9."
      }
    },

    s4: {
      id: "s4",
      short: "Trạm 4: Rút 2 bi",
      title: "Trạm 4 — Rút 2 bi không hoàn lại (Hộp 3 bi Đỏ, 2 bi Xanh)",
      lesson: "Tiết 3: Tổ hợp & Khảo sát ảnh hưởng của thứ tự rút (2 chế độ 4A & 4B)",
      objectiveLocked: "Khảo sát phép thử rút 2 bi không hoàn lại từ hộp 3 Đỏ – 2 Xanh ở hai chế độ: rút đồng thời (4A) và rút lần lượt (4B).",
      objective: "Chế độ 4A: Tính $P(\\text{2 bi đỏ}) = \\frac{C_3^2}{C_5^2} = \\frac{3}{10}$. Chế độ 4B: So sánh $P(\\text{bi 2 đỏ}) = P(\\text{bi 1 đỏ}) = \\frac{12}{20} = \\frac{3}{5}$ (khớp Câu 4 Phụ lục 2).",
      predict: {
        question: "Hộp có 3 bi đỏ và 2 bi xanh. Rút lần lượt 2 bi không hoàn lại. Khi chưa biết màu bi thứ nhất, so sánh xác suất “bi thứ hai màu đỏ” với xác suất “bi thứ nhất màu đỏ”:",
        options: [
          { key: "A", label: "A. Lớn hơn" },
          { key: "B", label: "B. Nhỏ hơn" },
          { key: "C", label: "C. Bằng nhau" }
        ],
        correctOption: "C",
        reasons: [
          { key: "1", label: "(1) Nhỏ hơn vì bi thứ nhất đã lấy bớt đi một bi đỏ trong hộp.", tag: "Ngộ nhận về thứ tự rút khi chưa biết điều kiện (Konold / tư duy nhân quả)" },
          { key: "2", label: "(2) Trên không gian mẫu có thứ tự gồm $5\\times 4 = 20$ cặp đồng khả năng, cả hai biến cố đều có 12 cặp thuận lợi nên đều bằng $\\frac{3}{5}$.", tag: "Lập luận chuẩn Toán 10 trên không gian mẫu có thứ tự" },
          { key: "3", label: "(3) Lớn hơn vì số bi trong hộp ít đi nên dễ bốc trúng bi đỏ hơn.", tag: "Suy luận cảm tính sai về tỉ số" },
          { key: "4", label: "(4) Lý do khác của nhóm...", tag: "Lý do tự viết của học sinh" }
        ],
        correctReason: "2"
      },
      manual: {
        series: [
          { key: "b1Red", label: "Số lần Bi 1 Đỏ", color: "#be123c", exact: 0.6 },
          { key: "b2Red", label: "Số lần Bi 2 Đỏ", color: "#1d4ed8", exact: 0.6 },
          { key: "bothRed", label: "Số lần Cả 2 Đỏ", color: "#0f766e", exact: 0.3 }
        ],
        hint: "Rút lần lượt 2 bi không hoàn lại từ hộp 3 Đỏ – 2 Xanh (rồi bỏ lại hộp sau mỗi lượt thử), ghi nhận cả ba biến cố: Bi 1 Đỏ, Bi 2 Đỏ và Cả 2 Đỏ."
      },
      sim: {
        sizes: [100, 1000, 10000],
        categories: [
          { key: "DD", label: "Đỏ – Đỏ (ĐĐ)", exact: 6 / 20, color: "#0f766e" },
          { key: "DX", label: "Đỏ – Xanh (ĐX)", exact: 6 / 20, color: "#be123c" },
          { key: "XD", label: "Xanh – Đỏ (XĐ)", exact: 6 / 20, color: "#1d4ed8" },
          { key: "XX", label: "Xanh – Xanh (XX)", exact: 2 / 20, color: "#64748b" }
        ],
        tracked: [
          { key: "b2Red", label: "Bi 2 màu Đỏ (ĐĐ hoặc XĐ)", exact: 0.6, exactTex: "\\frac{12}{20} = \\frac{3}{5} = 0{,}6", color: "#1d4ed8" },
          { key: "b1Red", label: "Bi 1 màu Đỏ (ĐĐ hoặc ĐX)", exact: 0.6, exactTex: "\\frac{12}{20} = \\frac{3}{5} = 0{,}6", color: "#be123c" },
          { key: "bothRed", label: "Cả 2 bi Đỏ (ĐĐ)", exact: 0.3, exactTex: "\\frac{C_3^2}{C_5^2} = \\frac{6}{20} = \\frac{3}{10} = 0{,}3", color: "#0f766e" }
        ],
        runOne: function () {
          const bag = ["Đ1", "Đ2", "Đ3", "X1", "X2"];
          const i1 = Math.floor(Math.random() * 5);
          const pick1 = bag.splice(i1, 1)[0];
          const i2 = Math.floor(Math.random() * 4);
          const pick2 = bag.splice(i2, 1)[0];
          const r1 = pick1.startsWith("Đ");
          const r2 = pick2.startsWith("Đ");
          const code = (r1 ? "D" : "X") + (r2 ? "D" : "X");
          return {
            pick1, pick2, r1, r2, code,
            catKey: code,
            hits: { b1Red: r1 ? 1 : 0, b2Red: r2 ? 1 : 0, bothRed: r1 && r2 ? 1 : 0 },
            label: `Lần 1: ${pick1} · Lần 2: ${pick2} → (${r1 ? "Đỏ" : "Xanh"} – ${r2 ? "Đỏ" : "Xanh"})`
          };
        }
      },
      theory: {
        promptLabel: "Nhập kết quả tính $P(\\text{bi 2 đỏ})$ (vd: 3/5) hoặc $P(\\text{2 bi đỏ})$ (vd: 3/10):",
        targetExact: 0.6,
        altTargetExact: 0.3,
        summaryTex: "$$\\text{Chế độ 4A (rút đồng thời): } P(\\text{2 đỏ}) = \\frac{C_3^2}{C_5^2} = \\frac{3}{10} = 0{,}3.$$ $$\\text{Chế độ 4B (rút lần lượt): } n(\\Omega)=5\\times 4=20,\\quad P(\\text{bi 1 đỏ}) = P(\\text{bi 2 đỏ}) = \\frac{12}{20} = \\frac{3}{5} = 0{,}6.$$",
        note: "Giải trọn vẹn bằng không gian mẫu có thứ tự gồm 20 cặp đồng khả năng của Toán 10, không cần dùng công thức xác suất toàn phần ở lớp 12."
      }
    },

    s5: {
      id: "s5",
      short: "Trạm 5: Trùng ngày sinh",
      title: "Trạm 5 — Bài toán Trùng ngày sinh (Mặc định lớp 10A1: 36 học sinh)",
      lesson: "Tiết 4: Biến cố đối và luyện tập cuối chương",
      objectiveLocked: "Khảo sát nghịch lý trùng ngày sinh trực tiếp theo sĩ số lớp thực nghiệm 10A1 (36 học sinh) và lớp đối chứng 10A3 (35 học sinh).",
      objective: "Kiểm chứng nghịch lý ngày sinh trực tiếp trên sĩ số lớp 10A1 ($n=36 \\Rightarrow P \\approx 0{,}832$) và lớp 10A3 ($n=35 \\Rightarrow P \\approx 0{,}814$).",
      predict: {
        question: "Trong lớp 10A1 có 36 học sinh (bỏ qua năm nhuận, một năm có 365 ngày). Theo em, xác suất để có ít nhất hai bạn trong lớp trùng ngày sinh nhật khoảng bao nhiêu?",
        options: [
          { key: "A", label: "A. Dưới 20% (vì 36 rất nhỏ so với 365 ngày)" },
          { key: "B", label: "B. Khoảng 40% đến 60%" },
          { key: "C", label: "C. Trên 80% (rất dễ xảy ra trùng ngày sinh)" }
        ],
        correctOption: "C",
        reasons: [
          { key: "1", label: "(1) Vì $\\frac{36}{365} \\approx 10\\%$ nên khả năng trùng ngày sinh rất thấp.", tag: "Nhầm tỉ số cá nhân với số cặp so sánh $C_{36}^2 = 630$ cặp" },
          { key: "2", label: "(2) Lớp 36 bạn tạo ra $C_{36}^2 = 630$ cặp đôi; dùng biến cố đối ta có $P = 1 - \\frac{A_{365}^{36}}{365^{36}} \\approx 83{,}2\\%$.", tag: "Lập luận chuẩn bằng biến cố đối" },
          { key: "3", label: "(3) Phải có ít nhất nửa số ngày trong năm (183 học sinh) thì xác suất mới vượt 50%.", tag: "Suy luận tuyến tính sai về xác suất ghép cặp" },
          { key: "4", label: "(4) Lý do khác của nhóm...", tag: "Lý do tự viết của học sinh" }
        ],
        correctReason: "2"
      },
      manual: {
        series: [
          { key: "match", label: "Số lớp có trùng ngày sinh", color: "#1d4ed8", exact: birthdayExactProb(36) }
        ],
        hint: "Thực hành kiểm tra ngay danh sách ngày sinh thật của lớp 10A1 (36 HS) và lớp 10A3 (35 HS), sau đó gieo mô phỏng nhiều lớp ngẫu nhiên để ghi bảng tần số."
      },
      sim: {
        sizes: [100, 1000, 10000],
        classSize: 36,
        categories: [
          { key: "MATCH", label: "Có ≥ 2 bạn trùng ngày sinh", exact: birthdayExactProb(36), color: "#1d4ed8" },
          { key: "NOMATCH", label: "Tất cả khác ngày sinh", exact: 1 - birthdayExactProb(36), color: "#64748b" }
        ],
        tracked: [
          { key: "match", label: "Biến cố A: Có ít nhất 2 bạn trùng ngày sinh", exact: birthdayExactProb(36), exactTex: "1 - \\frac{A_{365}^{36}}{365^{36}} \\approx 0{,}8322", color: "#1d4ed8" }
        ],
        runOne: function (customN) {
          const n = customN || STATIONS.s5.sim.classSize || 36;
          const counts = new Uint8Array(365);
          const days = [];
          let hasMatch = false;
          const dupDays = new Set();
          for (let i = 0; i < n; i++) {
            const d = Math.floor(Math.random() * 365);
            days.push(d);
            counts[d]++;
            if (counts[d] >= 2) {
              hasMatch = true;
              dupDays.add(d);
            }
          }
          return {
            n, days, counts, hasMatch,
            dupCount: dupDays.size,
            catKey: hasMatch ? "MATCH" : "NOMATCH",
            hits: { match: hasMatch ? 1 : 0 },
            label: hasMatch
              ? `Lớp ${n} HS: CÓ TRÙNG (${dupDays.size} ngày sinh trùng nhau)`
              : `Lớp ${n} HS: KHÔNG TRÙNG (cả ${n} ngày sinh đôi một khác nhau)`
          };
        }
      },
      theory: {
        promptLabel: "Nhập kết quả tính $P(\\text{trùng ngày sinh})$ cho lớp hiện tại (vd: 0,832 hoặc 83,2%):",
        targetExact: birthdayExactProb(36),
        summaryTex: "$$P(A) = 1 - P(\\overline{A}) = 1 - \\frac{A_{365}^{36}}{365^{36}} = 1 - \\prod_{k=0}^{35}\\frac{365-k}{365} \\approx 0{,}8322\\ (83{,}2\\%).$$",
        note: "Lưu ý máy tính cầm tay Casio fx-580VN X: với lớp 36 học sinh, máy vẫn tính trực tiếp được 365^36 (khoảng 1,75·10^92). Từ 40 học sinh trở lên, 365^n vượt 10^100 và máy báo Math ERROR; khi đó cần chuyển sang tích các tỉ số (365−k)/365."
      }
    }
  };

  function updateBirthdayClassSize(n) {
    const size = Math.max(2, Math.min(60, Math.round(Number(n) || 36)));
    const p = birthdayExactProb(size);
    const s5 = STATIONS.s5;
    s5.sim.classSize = size;
    s5.sim.categories[0].exact = p;
    s5.sim.categories[1].exact = 1 - p;
    s5.sim.tracked[0].exact = p;
    const pVnTex = formatVN(p, 4).replace(",", "{,}");
    const pPctTex = formatPct(p, 1).replace(",", "{,}").replace("%", "\\%");
    s5.sim.tracked[0].exactTex = `1 - \\frac{A_{365}^{${size}}}{365^{${size}}} \\approx ${pVnTex}`;
    s5.manual.series[0].exact = p;
    s5.theory.targetExact = p;
    s5.theory.summaryTex = `$$P(A) = 1 - \\frac{A_{365}^{${size}}}{365^{${size}}} = 1 - \\prod_{k=0}^{${size - 1}}\\frac{365-k}{365} \\approx ${pVnTex}\\ (${pPctTex}).$$`;
    return { size, p };
  }

  // Bảng Galilei chi tiết cho Trạm 3
  const GALILEI_PARTITIONS = {
    sum9: [
      { combo: "1 + 2 + 6", perms: 6, note: "3 số đôi một khác nhau ($3! = 6$)" },
      { combo: "1 + 3 + 5", perms: 6, note: "3 số đôi một khác nhau ($3! = 6$)" },
      { combo: "1 + 4 + 4", perms: 3, note: "2 số trùng nhau ($3!/2! = 3$)" },
      { combo: "2 + 2 + 5", perms: 3, note: "2 số trùng nhau ($3!/2! = 3$)" },
      { combo: "2 + 3 + 4", perms: 6, note: "3 số đôi một khác nhau ($3! = 6$)" },
      { combo: "3 + 3 + 3", perms: 1, note: "3 số giống hệt nhau ($1$ cách)" }
    ],
    sum10: [
      { combo: "1 + 3 + 6", perms: 6, note: "3 số đôi một khác nhau ($3! = 6$)" },
      { combo: "1 + 4 + 5", perms: 6, note: "3 số đôi một khác nhau ($3! = 6$)" },
      { combo: "2 + 2 + 6", perms: 3, note: "2 số trùng nhau ($3!/2! = 3$)" },
      { combo: "2 + 3 + 5", perms: 6, note: "3 số đôi một khác nhau ($3! = 6$)" },
      { combo: "2 + 4 + 4", perms: 3, note: "2 số trùng nhau ($3!/2! = 3$)" },
      { combo: "3 + 3 + 4", perms: 3, note: "2 số trùng nhau ($3!/2! = 3$)" }
    ]
  };

  // Thẻ ngộ nhận mẫu khởi tạo ngân hàng
  const DEFAULT_MISCONCEPTION_CARDS = [
    {
      id: "mc-seed-1",
      station: "Trạm 1 & Mở rộng",
      author: "Mẫu khởi tạo (SKKN)",
      wrong: "Tung một đồng xu cân đối 6 lần, dãy SSSSSS khó xuất hiện hơn dãy SNNSNS.",
      refute: "Mỗi dãy độ dài 6 là một kết quả đơn lẻ trong không gian mẫu gồm $2^6 = 64$ kết quả đồng khả năng, nên cả hai dãy đều có xác suất bằng nhau là $\\frac{1}{64}$.",
      fix: "Biến cố ít xảy ra hơn là “6 lần cùng một mặt” ($\\frac{2}{64}$) so với “có cả sấp lẫn ngửa” ($\\frac{62}{64}$), không phải từng dãy cụ thể.",
      checks: [true, true, true, true],
      tag: "Tính đại diện (Kahneman & Tversky, 1972)"
    },
    {
      id: "mc-seed-2",
      station: "Trạm 1",
      author: "Mẫu khởi tạo (SKKN)",
      wrong: "Tung hai đồng xu cân đối chỉ có 3 kết quả {2 sấp; 2 ngửa; 1 sấp 1 ngửa} nên $P(\\text{1 sấp 1 ngửa}) = \\frac{1}{3}$.",
      refute: "Thí nghiệm gộp 9 nhóm (540 lần) và mô phỏng 10 000 lần cho tần suất “1 sấp 1 ngửa” hội tụ sát $0{,}5$, lệch rất xa $\\frac{1}{3} \\approx 0{,}333$.",
      fix: "Phải phân biệt hai đồng xu (Vàng và Bạc): $\\Omega = \\{SS; SN; NS; NN\\}$ gồm 4 kết quả đồng khả năng, nên $P = \\frac{2}{4} = \\frac{1}{2}$.",
      checks: [true, true, true, true],
      tag: "Thiên lệch đồng khả năng (Lecoutre, 1992)"
    },
    {
      id: "mc-seed-3",
      station: "Trạm 5",
      author: "Mẫu khởi tạo (SKKN)",
      wrong: "Lớp 10A1 chỉ có 36 học sinh so với 365 ngày nên xác suất có 2 bạn trùng ngày sinh chỉ khoảng $\\frac{36}{365} \\approx 10\\%$.",
      refute: "Mô phỏng 1 000 lớp 36 học sinh cho hơn 830 lớp có ít nhất 2 bạn trùng ngày sinh, tức trên $83\\%$.",
      fix: "Có $C_{36}^2 = 630$ cặp học sinh có thể trùng nhau; dùng biến cố đối ta tính được $P = 1 - \\frac{A_{365}^{36}}{365^{36}} \\approx 0{,}832$ ($83{,}2\\%$).",
      checks: [true, true, true, true],
      tag: "Suy luận tuyến tính sai trên bài toán ghép cặp"
    }
  ];

  global.PROB_LAB = {
    STATIONS,
    GALILEI_PARTITIONS,
    DEFAULT_MISCONCEPTION_CARDS,
    birthdayExactProb,
    updateBirthdayClassSize,
    formatVN,
    formatPct,
    parseStudentNumber
  };
})(typeof window !== "undefined" ? window : globalThis);
