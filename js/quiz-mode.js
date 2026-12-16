/**
 * Chế độ Luyện tập & Kiểm tra chẩn đoán Xác suất 10 tích hợp lib/qbank.js (docx-katex-edu-game)
 * Hỗ trợ: Nhập đề Word (.docx MathType/OMML/hình ảnh), Tải đề mẫu .docx/.csv, Cả lớp / Chia đội, Phím tắt GV
 */
(function (global) {
  "use strict";

  const DEFAULT_PROBABILITY_BANK = `PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn

Câu 1. Gieo đồng thời hai con xúc xắc cân đối. Biến cố nào sau đây dễ xảy ra hơn?
A. Tổng số chấm xuất hiện bằng 6.
*B. Tổng số chấm xuất hiện bằng 7.
C. Tổng bằng 6 và tổng bằng 7 có khả năng xuất hiện như nhau.
D. Không thể so sánh vì mỗi lần gieo là ngẫu nhiên.
Lời giải: Không gian mẫu gồm $n(\\Omega) = 6 \\times 6 = 36$ cặp $(i;j)$ đồng khả năng. Tổng bằng 6 có $5$ cặp nên $P(\\text{tổng }6)=\\dfrac{5}{36}$; tổng bằng 7 có $6$ cặp nên $P(\\text{tổng }7)=\\dfrac{6}{36}=\\dfrac{1}{6}$. Vậy tổng bằng 7 dễ xảy ra hơn.

Câu 2. Tung đồng thời hai đồng xu cân đối (một đồng Vàng, một đồng Bạc). Xác suất để xuất hiện một mặt sấp và một mặt ngửa bằng
A. $\\dfrac{1}{3}$.
*B. $\\dfrac{1}{2}$.
C. $\\dfrac{1}{4}$.
D. $\\dfrac{2}{3}$.
Lời giải: Không gian mẫu đồng khả năng là $\\Omega = \\{SS; SN; NS; NN\\}$, có $n(\\Omega) = 4$. Biến cố “một sấp một ngửa” gồm $2$ kết quả $SN, NS$ nên $P = \\dfrac{2}{4} = \\dfrac{1}{2}$.

Câu 3. Tung một đồng xu cân đối liên tiếp 6 lần. So sánh khả năng xuất hiện của hai dãy kết quả $SSSSSS$ và $SNNSNS$:
A. Dãy $SNNSNS$ dễ xuất hiện hơn vì trông ngẫu nhiên hơn.
B. Dãy $SSSSSS$ dễ xuất hiện hơn vì lặp lại một mặt.
*C. Hai dãy có xác suất xuất hiện bằng nhau và cùng bằng $\\dfrac{1}{64}$.
D. Dãy $SNNSNS$ có xác suất gấp 2 lần dãy $SSSSSS$.
Lời giải: Mỗi dãy kết quả độ dài 6 là một phần tử trong không gian mẫu gồm $2^6 = 64$ kết quả đồng khả năng, nên cả hai dãy đều có xác suất $\\dfrac{1}{64}$.

Câu 4. Một hộp đựng 3 bi đỏ và 2 bi xanh giống hệt nhau về kích thước. Rút lần lượt 2 bi không hoàn lại. Khi chưa biết màu bi thứ nhất, xác suất để “bi thứ hai màu đỏ” so với xác suất “bi thứ nhất màu đỏ” là
A. Nhỏ hơn vì hộp đã bị lấy bớt bi.
B. Lớn hơn vì số bi còn lại ít hơn.
*C. Bằng nhau và cùng bằng $\\dfrac{3}{5}$.
D. Phụ thuộc vào người rút đầu tiên.
Lời giải: Xét không gian mẫu có thứ tự gồm $n(\\Omega) = 5 \\times 4 = 20$ cặp đồng khả năng. Có $3 \\times 4 = 12$ cặp bi thứ nhất đỏ và $4 \\times 3 = 12$ cặp bi thứ hai đỏ, nên cả hai biến cố đều có xác suất $\\dfrac{12}{20} = \\dfrac{3}{5}$.

Câu 5. Bạn An tung một đồng xu 10 lần thấy xuất hiện 7 lần mặt ngửa rồi kết luận đồng xu đó không cân đối. Nhận xét nào đúng?
A. An kết luận đúng vì đồng xu cân đối phải ra đúng 5 lần ngửa.
*B. Chưa đủ căn cứ kết luận vì với 10 lần thử, tần suất có thể dao động khá xa $\\dfrac{1}{2}$.
C. An kết luận đúng vì $70\\%$ chênh quá $10\\%$ so với $50\\%$.
D. Cần tung đúng 12 lần là kết luận chắc chắn được.
Lời giải: Khi số lần thử nhỏ ($n=10$), tần suất thực nghiệm dao động mạnh quanh xác suất lý thuyết; cần thực hiện số phép thử lớn hơn nhiều mới nhận định được xu hướng ổn định.

PHẦN II. Câu trắc nghiệm đúng sai

Câu 6. Một hộp đựng 5 bi đỏ và 3 bi xanh kích thước giống nhau. Chọn ngẫu nhiên đồng thời 2 bi từ hộp.
*a) Số phần tử của không gian mẫu là $n(\\Omega) = C_8^2 = 28$.
b) Vì chỉ có 3 khả năng kết quả là {2 đỏ; 2 xanh; 1 đỏ và 1 xanh} nên xác suất rút được 1 đỏ và 1 xanh bằng $\\dfrac{1}{3}$.
*c) Xác suất rút được 2 bi khác màu bằng $\\dfrac{15}{28}$.
*d) Xác suất rút được ít nhất 1 bi đỏ bằng $\\dfrac{25}{28}$.
Lời giải:
a) Đúng. Chọn đồng thời 2 bi trong 8 bi nên $n(\\Omega) = C_8^2 = 28$.
b) Sai. Ba khả năng nêu trên không đồng khả năng vì số cách tạo thành khác nhau.
c) Đúng. Số cách chọn 1 bi đỏ và 1 bi xanh là $5 \\times 3 = 15$, nên $P = \\dfrac{15}{28}$.
d) Đúng. Dùng biến cố đối “cả 2 bi màu xanh”: $P = 1 - \\dfrac{C_3^2}{28} = 1 - \\dfrac{3}{28} = \\dfrac{25}{28}$.

Câu 7. Gieo đồng thời ba con xúc xắc cân đối (bài toán Galilei).
*a) Số phần tử của không gian mẫu có thứ tự là $n(\\Omega) = 6^3 = 216$.
b) Vì tổng 9 và tổng 10 đều có 6 cách phân tích thành tổng ba số từ 1 đến 6 nên hai tổng có xác suất bằng nhau.
*c) Biến cố “tổng số chấm bằng 9” có $25$ kết quả thuận lợi.
*d) Xác suất để tổng số chấm bằng 10 bằng $\\dfrac{1}{8}$.
Lời giải:
a) Đúng. Mỗi xúc xắc có 6 khả năng nên $n(\\Omega) = 6^3 = 216$.
b) Sai. Số hoán vị của các bộ ba số không giống nhau (bộ $3+3+3$ chỉ có 1 kết quả, bộ $1+3+6$ có 6 kết quả).
c) Đúng. Các bộ của tổng 9 cho $6+6+3+3+6+1 = 25$ kết quả có thứ tự.
d) Đúng. Tổng 10 có $27$ kết quả có thứ tự nên $P = \\dfrac{27}{216} = \\dfrac{1}{8}$.

PHẦN III. Câu trắc nghiệm trả lời ngắn

Câu 8. Gieo đồng thời hai con xúc xắc cân đối. Tính xác suất để tổng số chấm xuất hiện chia hết cho 5 (làm tròn đến hàng phần trăm).
Đáp án: 0,19
Lời giải: Tổng chia hết cho 5 gồm tổng bằng 5 (4 cặp) và tổng bằng 10 (3 cặp), tổng cộng $7$ cặp. Suy ra $P = \\dfrac{7}{36} \\approx 0{,}194 \\approx 0{,}19$.

Câu 9. Một hộp có 4 thẻ đỏ và 3 thẻ vàng. Rút ngẫu nhiên đồng thời 3 thẻ. Tính xác suất rút được đúng 2 thẻ đỏ (làm tròn đến hàng phần trăm).
Đáp án: 0,51
Lời giải: $P = \\dfrac{C_4^2 \\cdot C_3^1}{C_7^3} = \\dfrac{6 \\times 3}{35} = \\dfrac{18}{35} \\approx 0{,}514 \\approx 0{,}51$.

Câu 10. Lớp 10A1 Trường PTDTNT THCS và THPT An Giang 1 có 36 học sinh. Giả sử một năm có 365 ngày và các ngày sinh đồng khả năng. Xác suất để có ít nhất hai học sinh trong lớp trùng ngày sinh là bao nhiêu (làm tròn đến hàng phần trăm)?
Đáp án: 0,83
Lời giải: Dùng biến cố đối: $P = 1 - \\dfrac{A_{365}^{36}}{365^{36}} = 1 - \\prod_{k=0}^{35}\\dfrac{365-k}{365} \\approx 0{,}832 \\approx 0{,}83$.`;

  const DEFAULT_SETTINGS = {
    mode: "class", // class | team
    teamCount: 3,
    stealTurn: true,
    timeLimit: 0, // 0 = không giới hạn
    shuffleQ: false,
    shuffleA: false
  };

  let settings = { ...DEFAULT_SETTINGS };
  let rounds = [];
  let currentIdx = 0;
  let answered = false;
  let scoreClass = { correct: 0, total: 0 };
  let teams = [];
  let activeTeam = 0;
  let stealPending = false;
  let qTimer = null;
  let qRemain = 0;
  let shortRevealed = false;

  function initQuiz() {
    if (!global.QB) return;
    global.QB.setDefaultText(DEFAULT_PROBABILITY_BANK);
    settings = global.QB.getSettings("ptn-xs10-quiz", DEFAULT_SETTINGS);
    rebuildRounds();
  }

  function rebuildRounds() {
    if (!global.QB) return;
    const parsed = global.QB.parse(global.QB.getText());
    rounds = global.QB.buildRounds(parsed.questions, {
      shuffleQ: !!settings.shuffleQ,
      shuffleA: !!settings.shuffleA
    });
    currentIdx = 0;
    answered = false;
    shortRevealed = false;
    stealPending = false;
    scoreClass = { correct: 0, total: 0 };
    const nTeams = Math.max(2, Math.min(4, Number(settings.teamCount) || 3));
    teams = Array.from({ length: nTeams }, (_, i) => ({ name: `Đội ${i + 1}`, score: 0 }));
    activeTeam = 0;
    stopQTimer();
  }

  function stopQTimer() {
    if (qTimer) {
      clearInterval(qTimer);
      qTimer = null;
    }
  }

  function startQTimer() {
    stopQTimer();
    const limit = Number(settings.timeLimit) || 0;
    const el = document.getElementById("quizTimerBadge");
    if (!limit || limit <= 0) {
      if (el) el.textContent = "∞ Không giới hạn";
      return;
    }
    qRemain = limit;
    if (el) el.textContent = `⏱ ${qRemain}s`;
    qTimer = setInterval(() => {
      qRemain--;
      const badge = document.getElementById("quizTimerBadge");
      if (badge) badge.textContent = `⏱ ${Math.max(0, qRemain)}s`;
      if (qRemain <= 0) {
        stopQTimer();
        if (!answered && global.QB && global.QB.audio) {
          global.QB.audio.tone(240, 0.25, "sawtooth", 0.08);
        }
      }
    }, 1000);
  }

  async function renderQuiz(mountEl) {
    if (!mountEl || !global.QB) return;
    await global.QB.imagesReady;

    const totalR = rounds.length;
    if (totalR === 0) {
      mountEl.innerHTML = `
        <div class="card">
          <h2 class="card-title">📝 Ngân hàng câu hỏi đang trống</h2>
          <p class="card-sub">Bấm nút <b>✎ Soạn đề / Nhập .docx</b> để tải đề Word hoặc khôi phục bộ câu hỏi mẫu Xác suất 10.</p>
          <div style="display:flex;gap:10px;margin-top:12px;">
            <button class="btn btn-primary" id="btnOpenQEditorEmpty">✎ Soạn đề / Nhập .docx</button>
            <button class="btn" id="btnResetSampleEmpty">↺ Khôi phục đề mẫu Xác suất 10</button>
          </div>
        </div>
      `;
      mountEl.querySelector("#btnOpenQEditorEmpty").onclick = openEditorModal;
      mountEl.querySelector("#btnResetSampleEmpty").onclick = () => {
        global.QB.saveText(DEFAULT_PROBABILITY_BANK);
        rebuildRounds();
        renderQuiz(mountEl);
      };
      return;
    }

    if (currentIdx >= totalR) {
      stopQTimer();
      const summary =
        settings.mode === "team"
          ? teams.map((t) => `<div class="kpi"><div class="kpi-lbl">${t.name}</div><div class="kpi-val">${t.score} điểm</div></div>`).join("")
          : `<div class="kpi"><div class="kpi-lbl">Kết quả lớp 10A1</div><div class="kpi-val">${scoreClass.correct} / ${scoreClass.total} câu đúng</div></div>`;
      mountEl.innerHTML = `
        <div class="card" style="text-align:center;">
          <h2 class="card-title">🏁 Hoàn thành bộ ${totalR} lượt luyện tập Xác suất 10</h2>
          <div class="kpi-grid" style="margin-top:14px;">${summary}</div>
          <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:14px;">
            <button class="btn btn-primary" id="btnRestartQuiz">↺ Chơi lại từ đầu</button>
            <button class="btn btn-amber" id="btnEditQuizEnd">✎ Soạn đề / Nhập file Word (.docx)</button>
          </div>
        </div>
      `;
      mountEl.querySelector("#btnRestartQuiz").onclick = () => {
        rebuildRounds();
        renderQuiz(mountEl);
      };
      mountEl.querySelector("#btnEditQuizEnd").onclick = openEditorModal;
      return;
    }

    const r = rounds[currentIdx];
    const isLong = (r.q || "").length > 150 || (r.q || "").includes("[[img:");
    const kindBadge =
      r.kind === "mc"
        ? "Trắc nghiệm 4 lựa chọn"
        : r.kind === "tf"
        ? `Đúng / Sai — ý ${r.letter})`
        : "Trả lời ngắn";

    const teamBar =
      settings.mode === "team"
        ? `<div class="team-strip">${teams
            .map(
              (t, idx) =>
                `<div class="team-card${idx === activeTeam ? " active" : ""}"><b>${t.name}${
                  idx === activeTeam ? (stealPending ? " (Cướp lượt!)" : " (Đang trả lời)") : ""
                }</b><span class="badge badge-blue mono">${t.score} đ</span></div>`
            )
            .join("")}</div>`
        : "";

    let bodyHtml = "";
    if (r.kind === "short") {
      bodyHtml = `
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px;">
          <button class="btn btn-primary" id="btnRevealShort">${shortRevealed ? "✓ Đã hiện đáp án" : "👁️ Xem đáp án chuẩn"}</button>
          ${
            shortRevealed && !answered
              ? `<button class="btn btn-teal" id="btnMarkRight">✓ Học sinh trả lời ĐÚNG (+10đ)</button>
                 <button class="btn btn-rose" id="btnMarkWrong">✗ Chưa đúng (0đ)</button>`
              : ""
          }
        </div>
        ${
          shortRevealed
            ? `<div class="notice notice-ok" id="shortAnsBox" style="margin-top:12px;"><b>Đáp án chuẩn:</b> ${global.QB.rich(r.answer || "")}</div>`
            : ""
        }
      `;
    } else {
      const letters = ["A", "B", "C", "D", "E", "F"];
      bodyHtml = `<div class="answers" id="quizAnswers">${r.opts
        .map((opt, idx) => {
          const lbl = r.kind === "tf" ? (idx === 0 ? "Đ" : "S") : letters[idx] || String(idx + 1);
          return `<button class="ans-btn" data-opt="${idx}"><span class="ans-lbl">${lbl}</span><span class="ans">${global.QB.rich(opt)}</span></button>`;
        })
        .join("")}</div>`;
    }

    mountEl.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <span class="badge badge-amber">${kindBadge}</span>
            <span class="badge badge-blue">Lượt ${currentIdx + 1} / ${totalR}</span>
            <span class="badge badge-teal" id="quizTimerBadge">∞ Không giới hạn</span>
            ${
              settings.mode === "class"
                ? `<span class="badge badge-green" id="quizScoreBadge">Đúng: ${scoreClass.correct}/${scoreClass.total}</span>`
                : ""
            }
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm btn-amber" id="btnOpenQEditor">✎ Soạn đề / Nhập .docx (E)</button>
            <button class="btn btn-sm" id="btnRestartQuizTop">↺ Làm lại</button>
          </div>
        </div>
        ${teamBar}
        <div class="qtext${isLong ? " long" : ""}" id="quizQText"></div>
        ${bodyHtml}
        <div id="quizResultBox" role="status" aria-live="polite" style="margin-top:14px;"></div>
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:14px;">
          <small style="color:var(--muted);">Phím tắt GV: <b>A–D</b> / <b>1–4</b> chọn đáp án · <b>Enter</b> câu tiếp · <b>E</b> mở soạn đề .docx · <b>F</b> toàn màn hình · <b>M</b> tắt tiếng</small>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-sm" id="btnPrevQ" ${currentIdx === 0 ? "disabled" : ""}>← Câu trước</button>
            <button class="btn btn-primary" id="btnNextQ">Câu tiếp theo →</button>
          </div>
        </div>
      </div>
    `;

    const qEl = mountEl.querySelector("#quizQText");
    qEl.innerHTML =
      r.kind === "tf"
        ? global.QB.rich(r.q) + `\n<span class="st-lbl">${r.letter})</span> ` + global.QB.rich(r.stmt)
        : global.QB.rich(r.q);

    global.QB.renderMath(qEl);
    const ansWrap = mountEl.querySelector("#quizAnswers");
    if (ansWrap) global.QB.renderMath(ansWrap);
    const shortBox = mountEl.querySelector("#shortAnsBox");
    if (shortBox) global.QB.renderMath(shortBox);

    // Event bindings
    mountEl.querySelector("#btnOpenQEditor").onclick = openEditorModal;
    mountEl.querySelector("#btnRestartQuizTop").onclick = () => {
      rebuildRounds();
      renderQuiz(mountEl);
    };
    mountEl.querySelector("#btnPrevQ").onclick = () => {
      if (currentIdx > 0) {
        currentIdx--;
        answered = false;
        shortRevealed = false;
        stealPending = false;
        renderQuiz(mountEl);
      }
    };
    mountEl.querySelector("#btnNextQ").onclick = () => nextQuestion(mountEl);

    if (r.kind === "short") {
      const btnRev = mountEl.querySelector("#btnRevealShort");
      if (btnRev) {
        btnRev.onclick = () => {
          shortRevealed = true;
          renderQuiz(mountEl);
        };
      }
      const btnR = mountEl.querySelector("#btnMarkRight");
      const btnW = mountEl.querySelector("#btnMarkWrong");
      if (btnR) btnR.onclick = () => finalizeShort(mountEl, true, r);
      if (btnW) btnW.onclick = () => finalizeShort(mountEl, false, r);
    } else {
      mountEl.querySelectorAll(".ans-btn").forEach((btn) => {
        btn.onclick = () => handleChoice(mountEl, Number(btn.dataset.opt));
      });
    }

    if (!answered) startQTimer();
  }

  function handleChoice(mountEl, chosenIdx) {
    if (answered) return;
    const r = rounds[currentIdx];
    if (!r || r.kind === "short") return;
    const isCorrect = chosenIdx === r.ans;
    const btns = mountEl.querySelectorAll(".ans-btn");

    if (isCorrect) {
      answered = true;
      stopQTimer();
      btns[chosenIdx].classList.add("correct");
      btns.forEach((b) => (b.disabled = true));
      if (settings.mode === "team") {
        teams[activeTeam].score += 10;
        activeTeam = (activeTeam + 1) % teams.length;
        stealPending = false;
      } else {
        scoreClass.correct++;
        scoreClass.total++;
      }
      if (global.QB.audio) global.QB.audio.tone(660, 0.16, "triangle", 0.09);
      showExplanation(mountEl, true, r);
    } else {
      btns[chosenIdx].classList.add("wrong");
      btns[chosenIdx].disabled = true;
      if (settings.mode === "team" && settings.stealTurn && !stealPending && r.kind === "mc") {
        stealPending = true;
        activeTeam = (activeTeam + 1) % teams.length;
        const box = mountEl.querySelector("#quizResultBox");
        if (box) {
          box.innerHTML = `<div class="notice notice-warn">✗ Chưa chính xác! Quyền <b>cướp lượt</b> chuyển sang <b>${teams[activeTeam].name}</b>.</div>`;
        }
        if (global.QB.audio) global.QB.audio.tone(220, 0.18, "sawtooth", 0.08);
        return;
      }
      answered = true;
      stopQTimer();
      if (btns[r.ans]) btns[r.ans].classList.add("correct");
      btns.forEach((b) => (b.disabled = true));
      if (settings.mode === "team") {
        activeTeam = (activeTeam + 1) % teams.length;
        stealPending = false;
      } else {
        scoreClass.total++;
      }
      if (global.QB.audio) global.QB.audio.tone(200, 0.22, "sawtooth", 0.08);
      showExplanation(mountEl, false, r);
    }
  }

  function finalizeShort(mountEl, ok, r) {
    if (answered) return;
    answered = true;
    stopQTimer();
    if (settings.mode === "team") {
      if (ok) teams[activeTeam].score += 10;
      activeTeam = (activeTeam + 1) % teams.length;
    } else {
      if (ok) scoreClass.correct++;
      scoreClass.total++;
    }
    showExplanation(mountEl, ok, r);
  }

  function syncScoreUI(mountEl) {
    const sc = mountEl.querySelector("#quizScoreBadge");
    if (sc) sc.textContent = `Đúng: ${scoreClass.correct}/${scoreClass.total}`;
    const strip = mountEl.querySelector(".team-strip");
    if (strip && settings.mode === "team") {
      strip.innerHTML = teams
        .map(
          (t, idx) =>
            `<div class="team-card${idx === activeTeam ? " active" : ""}"><b>${t.name}${
              idx === activeTeam ? (stealPending ? " (Cướp lượt!)" : " (Đang trả lời)") : ""
            }</b><span class="badge badge-blue mono">${t.score} đ</span></div>`
        )
        .join("");
    }
  }

  function showExplanation(mountEl, ok, r) {
    syncScoreUI(mountEl);
    const box = mountEl.querySelector("#quizResultBox");
    if (!box) return;
    box.innerHTML = `
      <div class="notice ${ok ? "notice-ok" : "notice-warn"}">
        <b>${ok ? "✓ Chính xác!" : "✗ Chưa chính xác."}</b>
        ${r.exp ? `<div style="margin-top:6px;"><b>Giải thích:</b> ${global.QB.rich(r.exp)}</div>` : ""}
      </div>
    `;
    global.QB.renderMath(box);
  }

  function nextQuestion(mountEl) {
    currentIdx++;
    answered = false;
    shortRevealed = false;
    stealPending = false;
    renderQuiz(mountEl);
  }

  function openEditorModal() {
    if (!global.QB) return;
    const settingsHtml = `
      <div style="display:flex;flex-direction:column;gap:10px;font-size:14px;">
        <label><b>Chế độ tổ chức lớp học:</b>
          <select id="setMode" class="select" style="margin-top:4px;">
            <option value="class">Cả lớp cùng luyện tập</option>
            <option value="team">Chia đội thi đua (2–4 đội)</option>
          </select>
        </label>
        <label><b>Số đội (khi chia đội):</b>
          <input id="setTeamCount" type="number" min="2" max="4" class="input" style="margin-top:4px;" />
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input id="setStealTurn" type="checkbox" /> Bật quyền cướp lượt khi đội trước trả lời sai
        </label>
        <label><b>Giới hạn thời gian/câu (giây, 0 = không giới hạn):</b>
          <input id="setTimeLimit" type="number" min="0" max="300" step="5" class="input" style="margin-top:4px;" />
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input id="setShuffleQ" type="checkbox" /> Trộn thứ tự câu hỏi
        </label>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
          <input id="setShuffleA" type="checkbox" /> Trộn thứ tự đáp án A–D
        </label>
      </div>
    `;

    global.QB.openEditor({
      title: "✎ Soạn đề & Nhập file Word (.docx) — Xác suất 10",
      sampleTitle: "ĐỀ MẪU XÁC SUẤT CỔ ĐIỂN LỚP 10 (CHUẨN 2025)",
      sampleNote: "Hỗ trợ đầy đủ PHẦN I (Trắc nghiệm), PHẦN II (Đúng/Sai), PHẦN III (Trả lời ngắn), MathType & OMML.",
      settingsHtml,
      fill(root) {
        root.querySelector("#setMode").value = settings.mode;
        root.querySelector("#setTeamCount").value = settings.teamCount;
        root.querySelector("#setStealTurn").checked = !!settings.stealTurn;
        root.querySelector("#setTimeLimit").value = settings.timeLimit;
        root.querySelector("#setShuffleQ").checked = !!settings.shuffleQ;
        root.querySelector("#setShuffleA").checked = !!settings.shuffleA;
      },
      read(root) {
        return {
          mode: root.querySelector("#setMode").value,
          teamCount: Math.max(2, Math.min(4, Number(root.querySelector("#setTeamCount").value) || 3)),
          stealTurn: root.querySelector("#setStealTurn").checked,
          timeLimit: Math.max(0, Number(root.querySelector("#setTimeLimit").value) || 0),
          shuffleQ: root.querySelector("#setShuffleQ").checked,
          shuffleA: root.querySelector("#setShuffleA").checked
        };
      },
      warnings(parseResult, _s, roundCount) {
        return roundCount < 2 ? ["Nên có ít nhất 2 lượt câu hỏi để trình chiếu trên lớp."] : [];
      },
      reset(root) {
        root.querySelector("#setMode").value = DEFAULT_SETTINGS.mode;
        root.querySelector("#setTeamCount").value = DEFAULT_SETTINGS.teamCount;
        root.querySelector("#setStealTurn").checked = DEFAULT_SETTINGS.stealTurn;
        root.querySelector("#setTimeLimit").value = DEFAULT_SETTINGS.timeLimit;
        root.querySelector("#setShuffleQ").checked = DEFAULT_SETTINGS.shuffleQ;
        root.querySelector("#setShuffleA").checked = DEFAULT_SETTINGS.shuffleA;
      },
      onSave(newSettings) {
        settings = newSettings;
        global.QB.saveSettings("ptn-xs10-quiz", settings);
      },
      onClose(saved) {
        if (saved) {
          rebuildRounds();
          const mountEl = document.getElementById("quizMount");
          if (mountEl) renderQuiz(mountEl);
        }
      }
    });
  }

  function handleQuizKeydown(e, mountEl) {
    if (!global.QB || global.QB.editorOpen()) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const key = e.key.toLowerCase();
    if (key === "e") {
      e.preventDefault();
      openEditorModal();
      return;
    }
    if (key === "enter" || key === " ") {
      if (answered) {
        e.preventDefault();
        nextQuestion(mountEl);
      }
      return;
    }
    const map = { a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3 };
    if (key in map && !answered) {
      const r = rounds[currentIdx];
      if (r && r.kind !== "short" && map[key] < r.opts.length) {
        e.preventDefault();
        handleChoice(mountEl, map[key]);
      }
    }
  }

  global.PROB_QUIZ = {
    initQuiz,
    renderQuiz,
    openEditorModal,
    handleQuizKeydown,
    DEFAULT_PROBABILITY_BANK
  };
})(typeof window !== "undefined" ? window : globalThis);
