/**
 * Bộ điều khiển chính — Phòng Thí Nghiệm Xác Suất 10 (Chu trình DGMĐ)
 * Trường PTDTNT THCS và THPT An Giang 1 · Tổ Toán · Lớp 10A1 (36 HS) & 10A3 (35 HS)
 */
(function (global) {
  "use strict";

  const {
    STATIONS,
    DEFAULT_MISCONCEPTION_CARDS,
    updateBirthdayClassSize,
    formatVN,
    formatPct,
    parseStudentNumber
  } = global.PROB_LAB;
  const { renderApparatus, drawBarChart, drawLineChart, renderSampleSpaceHTML } = global.PROB_CHARTS;

  const STORAGE_CARDS_KEY = "ptn-xac-suat-10.cards.v1";

  let activeTab = "s1"; // s1..s5 | quiz | cards
  let activeStep = 1; // 1..4
  let soundOn = true;
  let predTimerId = null;
  let predRemainSec = 180;
  let predTimerRunning = false;

  // Khởi tạo trạng thái riêng cho từng trạm
  const stationState = {};
  Object.keys(STATIONS).forEach((id) => {
    const st = STATIONS[id];
    const manualGroups = Array.from({ length: 9 }, (_, idx) => {
      const vals = {};
      st.manual.series.forEach((s) => (vals[s.key] = ""));
      return { group: idx + 1, vals };
    });
    const voteCounts = {};
    st.predict.options.forEach((o) => (voteCounts[o.key] = 0));

    stationState[id] = {
      predictOpt: "",
      predictReason: "",
      predictCustomReason: "",
      predictLocked: false,
      voteCounts,
      manualPerGroup: 60, // 60 lần/nhóm × 9 = 540 lần (hoặc 30 × 9 = 270)
      manualGroups,
      manualIsDemo: false,
      simTotal: 0,
      simCats: {},
      simHits: {},
      simHistory: [],
      simSnapshots: {}, // {100: {...}, 1000: {...}, 10000: {...}}
      lastTrial: null,
      mode4: "4B", // Trạm 4: 4A hoặc 4B
      theoryUnlocked: false,
      studentCalcInput: "",
      studentCalcCheck: "",
      notebookConfirmed: false,
      report: { layer1: "", layer2: "", layer3: "" }
    };
  });

  // Ngân hàng thẻ ngộ nhận
  let misconceptionCards = loadCards();

  function loadCards() {
    try {
      const raw = localStorage.getItem(STORAGE_CARDS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0) {
          // Thẻ mẫu luôn lấy theo bản mới nhất; thẻ học sinh giữ nguyên
          return arr.map((c) => DEFAULT_MISCONCEPTION_CARDS.find((d) => d.id === c.id) || c);
        }
      }
    } catch (_e) {}
    return DEFAULT_MISCONCEPTION_CARDS.slice();
  }

  function saveCards() {
    try {
      localStorage.setItem(STORAGE_CARDS_KEY, JSON.stringify(misconceptionCards));
    } catch (_e) {}
    updateCardsBadge();
  }

  function updateCardsBadge() {
    const el = document.getElementById("cardsCountBadge");
    if (el) el.textContent = String(misconceptionCards.length);
  }

  function toast(msg) {
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._tid);
    t._tid = setTimeout(() => t.classList.remove("show"), 2800);
  }

  function beep(freq, dur) {
    if (!soundOn) return;
    if (global.QB && global.QB.audio) {
      try {
        global.QB.audio.tone(freq || 520, dur || 0.08, "sine", 0.05);
      } catch (_e) {}
    }
  }

  function renderMathSafe(el) {
    if (!el) return;
    if (global.QB && typeof global.QB.renderMath === "function") {
      global.QB.renderMath(el);
    } else if (typeof global.renderMathInElement === "function") {
      global.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false },
          { left: "\\(", right: "\\)", display: false },
          { left: "\\[", right: "\\]", display: true }
        ],
        throwOnError: false
      });
    }
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function downloadCSV(filename, rows) {
    const csv = rows
      .map((r) =>
        r
          .map((cell) => {
            const s = String(cell === null || cell === undefined ? "" : cell);
            return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(",")
      )
      .join("\r\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Đã xuất tệp ${filename}`);
  }

  // ==================== SIMULATION KERNEL ====================
  function resetSimulation(stationId) {
    const st = stationState[stationId];
    st.simTotal = 0;
    st.simCats = {};
    st.simHits = {};
    st.simHistory = [];
    st.simSnapshots = {};
    st.lastTrial = null;
  }

  function runSimulation(stationId, count, animateSingle) {
    const def = STATIONS[stationId];
    const st = stationState[stationId];
    const nTrials = Math.max(1, Math.floor(count));
    const sampleInterval = nTrials <= 50 ? 1 : Math.max(1, Math.floor(nTrials / 120));

    let last = null;
    for (let i = 1; i <= nTrials; i++) {
      last = def.sim.runOne(stationId === "s5" ? def.sim.classSize : undefined);
      st.simTotal++;
      st.simCats[last.catKey] = (st.simCats[last.catKey] || 0) + 1;
      for (const tr of def.sim.tracked) {
        st.simHits[tr.key] = (st.simHits[tr.key] || 0) + (last.hits[tr.key] || 0);
      }

      const shouldSample =
        st.simTotal <= 20 ||
        i % sampleInterval === 0 ||
        i === nTrials ||
        st.simTotal === 100 ||
        st.simTotal === 1000 ||
        st.simTotal === 10000 ||
        st.simTotal === 50000 ||
        st.simTotal === 90000;

      if (shouldSample) {
        const vals = {};
        for (const tr of def.sim.tracked) {
          vals[tr.key] = (st.simHits[tr.key] || 0) / st.simTotal;
        }
        st.simHistory.push({ n: st.simTotal, values: vals });
      }

      if (st.simTotal === 100 || st.simTotal === 1000 || st.simTotal === 10000 || st.simTotal === 50000) {
        const snap = {};
        for (const tr of def.sim.tracked) {
          snap[tr.key] = (st.simHits[tr.key] || 0) / st.simTotal;
        }
        st.simSnapshots[st.simTotal] = snap;
      }
    }

    // Giới hạn độ dài lịch sử đồ thị để giữ vẽ cực mượt
    if (st.simHistory.length > 260) {
      const step = Math.ceil(st.simHistory.length / 220);
      const compact = [];
      for (let i = 0; i < st.simHistory.length; i += step) compact.push(st.simHistory[i]);
      if (compact[compact.length - 1] !== st.simHistory[st.simHistory.length - 1]) {
        compact.push(st.simHistory[st.simHistory.length - 1]);
      }
      st.simHistory = compact;
    }

    st.lastTrial = last;
    beep(nTrials === 1 ? 620 : 480, 0.07);
    renderMain(animateSingle);
  }

  // Tính tổng gộp 9 nhóm lớp 10A1 ở Bước 2
  function computeManualSummary(stationId) {
    const def = STATIONS[stationId];
    const st = stationState[stationId];
    const perG = st.manualPerGroup;
    const rows = [];
    const cumSums = {};
    def.manual.series.forEach((s) => (cumSums[s.key] = 0));
    let filledGroups = 0;
    let cumN = 0;

    for (const g of st.manualGroups) {
      const hasAny = def.manual.series.some((s) => g.vals[s.key] !== "" && g.vals[s.key] !== null);
      if (hasAny) {
        filledGroups++;
        cumN += perG;
        const values = {};
        for (const s of def.manual.series) {
          const v = Math.max(0, Math.min(perG, Number(g.vals[s.key]) || 0));
          cumSums[s.key] += v;
          values[s.key] = cumSums[s.key] / cumN;
        }
        rows.push({ group: g.group, n: cumN, values, cumSums: { ...cumSums } });
      }
    }
    return {
      filledGroups,
      totalTrials: cumN,
      cumSums,
      history: rows,
      latest: rows.length ? rows[rows.length - 1].values : null
    };
  }

  // ==================== TIMER BƯỚC 1 ====================
  function stopPredTimer() {
    predTimerRunning = false;
    if (predTimerId) {
      clearInterval(predTimerId);
      predTimerId = null;
    }
  }

  function formatMMSS(sec) {
    const s = Math.max(0, sec);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function togglePredTimer() {
    if (predTimerRunning) {
      stopPredTimer();
      renderMain();
      return;
    }
    if (predRemainSec <= 0) predRemainSec = 180;
    predTimerRunning = true;
    predTimerId = setInterval(() => {
      predRemainSec--;
      const box = document.getElementById("predTimerDisplay");
      if (box) {
        box.textContent = `⏱ ${formatMMSS(predRemainSec)}`;
        box.className = "timer-box" + (predRemainSec === 0 ? " expired" : predRemainSec <= 30 ? " warn" : "");
      }
      if (predRemainSec <= 0) {
        stopPredTimer();
        beep(260, 0.28);
        toast("Hết 3 phút dự đoán cá nhân!");
        renderMain();
      }
    }, 1000);
    renderMain();
  }

  // ==================== RENDERING CHÍNH ====================
  function updateNavActive() {
    document.querySelectorAll(".station-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === activeTab);
    });
  }

  function renderMain(animateSingle) {
    if (global.PROB_3D) global.PROB_3D.disposeActive();
    updateNavActive();
    const mount = document.getElementById("appMount");
    if (!mount) return;

    if (activeTab === "quiz") {
      mount.innerHTML = `<div id="quizMount"></div>`;
      global.PROB_QUIZ.renderQuiz(mount.querySelector("#quizMount"));
      return;
    }

    if (activeTab === "cards") {
      renderMisconceptionBank(mount);
      return;
    }

    if (activeTab === "room") {
      if (global.PROB_ROOM_UI) global.PROB_ROOM_UI.renderRoomTab(mount);
      return;
    }

    const def = STATIONS[activeTab];
    const st = stationState[activeTab];
    const manualSum = computeManualSummary(activeTab);

    const step1Done = st.predictLocked;
    const step2Done = manualSum.filledGroups > 0;
    const step3Done = st.simTotal > 0;
    const step4Done = !!(st.report.layer1 || st.report.layer2 || st.report.layer3);

    mount.innerHTML = `
      <div class="card" style="padding:14px 18px;">
        <div class="card-header" style="margin-bottom:0;">
          <div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="badge badge-blue">${def.lesson}</span>
              <span class="badge badge-teal">Lớp thực nghiệm 10A1 · 36 HS (9 nhóm × 4 HS)</span>
              ${st.theoryUnlocked ? `<span class="badge badge-green">🔓 Đã mở lý thuyết</span>` : `<span class="badge badge-amber">🔒 Lý thuyết ẩn mặc định</span>`}
            </div>
            <h1 class="card-title" style="font-size:1.32rem;">${def.title}</h1>
            <p class="card-sub">${st.theoryUnlocked ? def.objective : (def.objectiveLocked || def.objective)}</p>
          </div>
          <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="btnPrintNotebook">🖨️ In sổ thí nghiệm</button>
          </div>
        </div>
      </div>

      <div id="stationRoomBarMount"></div>

      <div class="stepper no-print" role="tablist" aria-label="Chu trình 4 bước DGMĐ">
        <button class="step-tab${activeStep === 1 ? " active" : ""}${step1Done ? " done" : ""}" data-step="1" role="tab" aria-selected="${activeStep === 1}">
          <span class="step-num">${step1Done ? "✓" : "1"}</span>
          <span><span class="step-name">Bước 1: Dự đoán</span><span class="step-desc">Phiếu 2 tầng (3 phút)</span></span>
        </button>
        <button class="step-tab${activeStep === 2 ? " active" : ""}${step2Done ? " done" : ""}" data-step="2" role="tab" aria-selected="${activeStep === 2}">
          <span class="step-num">${step2Done ? "✓" : "2"}</span>
          <span><span class="step-name">Bước 2: Gieo thật</span><span class="step-desc">Gộp 9 nhóm (${st.manualPerGroup * 9} lần)</span></span>
        </button>
        <button class="step-tab${activeStep === 3 ? " active" : ""}${step3Done ? " done" : ""}" data-step="3" role="tab" aria-selected="${activeStep === 3}">
          <span class="step-num">${step3Done ? "✓" : "3"}</span>
          <span><span class="step-name">Bước 3: Mô phỏng</span><span class="step-desc">100 → ${activeTab === "s3" ? "90 000" : "10 000"} lần</span></span>
        </button>
        <button class="step-tab${activeStep === 4 ? " active" : ""}${step4Done ? " done" : ""}" data-step="4" role="tab" aria-selected="${activeStep === 4}">
          <span class="step-num">${step4Done ? "✓" : "4"}</span>
          <span><span class="step-name">Bước 4: Đối chiếu</span><span class="step-desc">Báo cáo 3 tầng & Thẻ ngộ nhận</span></span>
        </button>
      </div>

      <div id="stepMount"></div>
    `;

    mount.querySelectorAll(".step-tab").forEach((b) => {
      b.onclick = () => {
        activeStep = Number(b.dataset.step);
        renderMain();
      };
    });
    mount.querySelector("#btnPrintNotebook").onclick = () => openPrintableNotebook(activeTab);

    if (global.PROB_ROOM_UI) {
      global.PROB_ROOM_UI.renderStationRoomBar(mount.querySelector("#stationRoomBarMount"), activeTab);
    }

    renderMathSafe(mount);

    const stepMount = mount.querySelector("#stepMount");
    if (activeStep === 1) renderStep1(stepMount, def, st);
    else if (activeStep === 2) renderStep2(stepMount, def, st, manualSum);
    else if (activeStep === 3) renderStep3(stepMount, def, st, animateSingle);
    else renderStep4(stepMount, def, st, manualSum);
  }

  // ==================== BƯỚC 1: DỰ ĐOÁN HAI TẦNG ====================
  function renderStep1(el, def, st) {
    const totalVotes = Object.values(st.voteCounts).reduce((a, b) => a + b, 0);
    const voteRows = def.predict.options
      .map((o) => {
        const c = st.voteCounts[o.key] || 0;
        const pct = totalVotes > 0 ? (c / totalVotes) * 100 : 0;
        return `
          <div class="vote-bar-row">
            <b>Phương án ${o.key}</b>
            <input type="number" min="0" max="60" class="input vote-input" data-vkey="${o.key}" value="${c}" aria-label="Số HS lớp 10A1 chọn phương án ${o.key}" />
            <div class="vote-track"><div class="vote-fill" data-vbar="${o.key}" style="width:${pct.toFixed(1)}%"></div></div>
            <span class="mono" data-vpct="${o.key}" style="font-weight:800;">${pct.toFixed(1).replace(".", ",")}%</span>
          </div>
        `;
      })
      .join("");

    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Biện pháp 1: Phiếu “Dự đoán có lý do” (2 tầng)</h2>
              <p class="card-sub">Làm cá nhân trong 3 phút, <b>không chấm điểm đúng sai</b> để bộc lộ trực giác thật.</p>
            </div>
            <div style="display:flex;gap:6px;align-items:center;">
              <span id="predTimerDisplay" class="timer-box${predRemainSec === 0 ? " expired" : predRemainSec <= 30 ? " warn" : ""}">⏱ ${formatMMSS(predRemainSec)}</span>
              <button class="btn btn-sm btn-primary" id="btnTogglePredTimer">${predTimerRunning ? "⏸ Dừng" : "▶ Đếm 3p"}</button>
              <button class="btn btn-sm" id="btnResetPredTimer">↺</button>
            </div>
          </div>

          <div class="notice notice-info" style="margin-top:0;margin-bottom:14px;font-size:1rem;">
            <b>Câu hỏi trạm:</b> ${def.predict.question}
          </div>

          <p style="margin:0 0 8px;font-weight:800;">Tầng 1 — Chọn đáp án dự đoán:</p>
          <div class="option-list" id="tier1List">
            ${def.predict.options
              .map(
                (o) => `
              <label class="opt-radio${st.predictOpt === o.key ? " selected" : ""}">
                <input type="radio" name="predOpt" value="${o.key}" ${st.predictOpt === o.key ? "checked" : ""} ${st.predictLocked ? "disabled" : ""} />
                <span>${o.label}</span>
              </label>`
              )
              .join("")}
          </div>

          <p style="margin:14px 0 8px;font-weight:800;">Tầng 2 — Chọn hoặc viết lý do vì sao em chọn phương án đó:</p>
          <div class="option-list" id="tier2List">
            ${def.predict.reasons
              .map(
                (r) => `
              <label class="opt-radio${st.predictReason === r.key ? " selected" : ""}">
                <input type="radio" name="predReason" value="${r.key}" ${st.predictReason === r.key ? "checked" : ""} ${st.predictLocked ? "disabled" : ""} />
                <span>${r.label}</span>
              </label>`
              )
              .join("")}
          </div>

          ${
            st.predictReason === "4"
              ? `<textarea class="textarea" id="predCustomTxt" style="margin-top:10px;" placeholder="Ghi ngắn gọn lý do riêng của nhóm..." ${
                  st.predictLocked ? "disabled" : ""
                }>${escapeHtml(st.predictCustomReason)}</textarea>`
              : ""
          }

          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px;">
            ${
              !st.predictLocked
                ? `<button class="btn btn-primary" id="btnLockPred">🔒 Chốt dự đoán (không sửa lại)</button>`
                : `<span class="badge badge-green" style="padding:8px 14px;font-size:0.9rem;">✓ Đã chốt dự đoán (${st.predictOpt} – Lý do ${st.predictReason})</span>
                   <button class="btn btn-sm" id="btnUnlockPred">↺ Xóa làm lại cho lớp khác</button>`
            }
            <button class="btn btn-teal" id="btnGoStep2">Sang Bước 2: Gieo thật →</button>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">📊 Bảng tổng hợp thẻ màu cả lớp 10A1 (36 HS)</h2>
          <p class="card-sub" style="margin-bottom:14px;">Giáo viên nhập nhanh số học sinh giơ thẻ màu cho từng phương án (A/B/C) để cả lớp nhìn thấy phân bố dự đoán ban đầu.</p>
          ${voteRows}
          <div id="voteTotalBox" class="notice ${totalVotes === 36 ? "notice-ok" : "notice-warn"}">
            Tổng số phiếu đã nhập: <b class="mono">${totalVotes}</b> / 36 HS lớp 10A1
            ${totalVotes > 0 && totalVotes !== 36 ? " (kiểm tra lại số học sinh giơ thẻ hoặc vắng mặt)." : "."}
          </div>
          <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="btnClearVotes">🗑️ Đặt lại số phiếu lớp</button>
          </div>

          <div class="notice notice-info" style="margin-top:14px;">
            <b>Lưu ý sư phạm (SKKN):</b> Nhãn phân tích ngộ nhận (Lecoutre 1992 · Kahneman & Tversky 1972 · Konold 1989) sẽ <b>chỉ hiển thị ở Bước 4</b> sau khi học sinh đã gieo thật và mô phỏng, để giữ trọn vẹn xung đột nhận thức.
          </div>
        </div>
      </div>
    `;

    renderMathSafe(el);

    el.querySelector("#btnTogglePredTimer").onclick = togglePredTimer;
    el.querySelector("#btnResetPredTimer").onclick = () => {
      stopPredTimer();
      predRemainSec = 180;
      renderMain();
    };

    el.querySelectorAll('input[name="predOpt"]').forEach((inp) => {
      inp.onchange = () => {
        st.predictOpt = inp.value;
        renderMain();
      };
    });
    el.querySelectorAll('input[name="predReason"]').forEach((inp) => {
      inp.onchange = () => {
        st.predictReason = inp.value;
        renderMain();
      };
    });
    const customTxt = el.querySelector("#predCustomTxt");
    if (customTxt) {
      customTxt.oninput = () => (st.predictCustomReason = customTxt.value);
    }

    const btnLock = el.querySelector("#btnLockPred");
    if (btnLock) {
      btnLock.onclick = () => {
        if (!st.predictOpt || !st.predictReason) {
          toast("Vui lòng chọn đủ Tầng 1 (đáp án) và Tầng 2 (lý do)!");
          return;
        }
        st.predictLocked = true;
        beep(640, 0.1);
        toast("Đã chốt dự đoán 2 tầng vào sổ thí nghiệm!");
        renderMain();
      };
    }
    const btnUnlock = el.querySelector("#btnUnlockPred");
    if (btnUnlock) {
      btnUnlock.onclick = () => {
        st.predictLocked = false;
        st.predictOpt = "";
        st.predictReason = "";
        st.predictCustomReason = "";
        renderMain();
      };
    }

    function refreshVoteBarsInPlace() {
      const tot = Object.values(st.voteCounts).reduce((a, b) => a + b, 0);
      def.predict.options.forEach((o) => {
        const c = st.voteCounts[o.key] || 0;
        const pct = tot > 0 ? (c / tot) * 100 : 0;
        const bar = el.querySelector(`[data-vbar="${o.key}"]`);
        const lbl = el.querySelector(`[data-vpct="${o.key}"]`);
        if (bar) bar.style.width = `${pct.toFixed(1)}%`;
        if (lbl) lbl.textContent = `${pct.toFixed(1).replace(".", ",")}%`;
      });
      const box = el.querySelector("#voteTotalBox");
      if (box) {
        box.className = "notice " + (tot === 36 ? "notice-ok" : "notice-warn");
        box.innerHTML = `Tổng số phiếu đã nhập: <b class="mono">${tot}</b> / 36 HS lớp 10A1${
          tot > 0 && tot !== 36 ? " (kiểm tra lại số học sinh giơ thẻ hoặc vắng mặt)." : "."
        }`;
      }
    }

    el.querySelectorAll(".vote-input").forEach((inp) => {
      inp.oninput = () => {
        st.voteCounts[inp.dataset.vkey] = Math.max(0, Math.floor(Number(inp.value) || 0));
        refreshVoteBarsInPlace();
      };
    });
    el.querySelector("#btnClearVotes").onclick = () => {
      Object.keys(st.voteCounts).forEach((k) => (st.voteCounts[k] = 0));
      renderMain();
    };
    el.querySelector("#btnGoStep2").onclick = () => {
      activeStep = 2;
      renderMain();
    };
  }

  // ==================== BƯỚC 2: GIEO THẬT & GỘP 9 NHÓM 10A1 ====================
  function renderStep2(el, def, st, manualSum) {
    const perG = st.manualPerGroup;
    const series = def.manual.series;

    const headCols = series.map((s) => `<th>${s.label}<br/><small>(/${perG})</small></th>`).join("");
    const cumCols = series.map((s) => `<th>Tần suất gộp<br/><small>${s.label.replace("Số lần ", "")}</small></th>`).join("");

    let runningN = 0;
    const runningSums = {};
    series.forEach((s) => (runningSums[s.key] = 0));

    const bodyRows = st.manualGroups
      .map((g, idx) => {
        const hasVal = series.some((s) => g.vals[s.key] !== "" && g.vals[s.key] !== null);
        if (hasVal) {
          runningN += perG;
          series.forEach((s) => (runningSums[s.key] += Math.max(0, Math.min(perG, Number(g.vals[s.key]) || 0))));
        }
        const inputs = series
          .map(
            (s) =>
              `<td><input type="number" min="0" max="${perG}" class="manual-inp" data-g="${idx}" data-key="${s.key}" value="${
                g.vals[s.key] === "" ? "" : g.vals[s.key]
              }" placeholder="0..${perG}" /></td>`
          )
          .join("");
        const cums = series
          .map((s) => `<td class="mono">${hasVal ? formatPct(runningSums[s.key] / runningN, 1) : "—"}</td>`)
          .join("");
        return `<tr><td><b>Nhóm ${g.group}</b></td>${inputs}<td class="mono">${hasVal ? runningN : "—"}</td>${cums}</tr>`;
      })
      .join("");

    el.innerHTML = `
      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Biện pháp 2: Gieo thật & Gộp dữ liệu 9 nhóm lớp 10A1</h2>
              <p class="card-sub">${def.manual.hint}</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-sm${perG === 60 ? " btn-primary" : ""}" id="btnPer60">60 lần/nhóm (540)</button>
              <button class="btn btn-sm${perG === 30 ? " btn-primary" : ""}" id="btnPer30">30 lần/nhóm (270)</button>
            </div>
          </div>

          ${
            st.manualIsDemo
              ? `<div class="notice notice-warn" style="margin-top:0;margin-bottom:10px;">
                  <b>[DỮ LIỆU MẪU DEMO]</b> Số liệu đang hiển thị là dữ liệu sinh ngẫu nhiên để giáo viên chạy thử trước tiết dạy — <b>KHÔNG phải số đo thật của lớp 10A1</b>. Khi dạy thật, bấm “Xóa trống” để nhập kết quả của 9 nhóm.
                </div>`
              : ""
          }

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Nhóm</th>${headCols}<th>Cộng dồn<br/><small>(số lần)</small></th>${cumCols}</tr>
              </thead>
              <tbody>${bodyRows}</tbody>
            </table>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px;">
            <button class="btn btn-sm btn-amber" id="btnGenDemoManual">🎲 Tạo dữ liệu thử [DEMO]</button>
            <button class="btn btn-sm" id="btnClearManual">🗑️ Xóa trống để nhập số thật</button>
            <button class="btn btn-sm" id="btnExportManualCSV" ${manualSum.filledGroups === 0 ? "disabled" : ""}>📥 Xuất CSV 9 nhóm</button>
            <button class="btn btn-sm btn-teal" id="btnGoStep3">Sang Bước 3: Mô phỏng →</button>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">📈 Biểu đồ đường tần suất cộng dồn (9 nhóm lớp 10A1)</h2>
          <p class="card-sub" style="margin-bottom:10px;">Quan sát tần suất biến động ở nhóm 1–2 rồi ổn định dần khi gộp đủ 9 nhóm (${perG * 9} lần). Không phát biểu Luật số lớn vượt cấp lớp 10.</p>
          <div class="kpi-grid">
            <div class="kpi"><div class="kpi-lbl">Số nhóm đã nhập</div><div class="kpi-val">${manualSum.filledGroups} / 9</div><div class="kpi-sub">Tổng ${manualSum.totalTrials} phép thử</div></div>
            ${series
              .map(
                (s) =>
                  `<div class="kpi"><div class="kpi-lbl">${s.label.replace("Số lần ", "")}</div><div class="kpi-val" style="color:${s.color};">${
                    manualSum.latest ? formatPct(manualSum.latest[s.key], 1) : "—"
                  }</div><div class="kpi-sub">${manualSum.totalTrials ? `${manualSum.cumSums[s.key]}/${manualSum.totalTrials}` : "Chưa nhập"}</div></div>`
              )
              .join("")}
          </div>
          <div class="chart-box">
            <div class="chart-title">
              <span>Đường tần suất cộng dồn theo số phép thử gộp</span>
              <span class="badge ${st.theoryUnlocked ? "badge-green" : "badge-amber"}">${
                st.theoryUnlocked ? "Có vạch lý thuyết đứt nét" : "Vạch lý thuyết đang ẩn"
              }</span>
            </div>
            <canvas id="manualLineCanvas" class="chart-canvas"></canvas>
          </div>
        </div>
      </div>
    `;

    drawLineChart(
      el.querySelector("#manualLineCanvas"),
      manualSum.history,
      series,
      st.theoryUnlocked,
      "Số phép thử cộng dồn qua các nhóm lớp 10A1"
    );

    el.querySelector("#btnPer60").onclick = () => {
      st.manualPerGroup = 60;
      renderMain();
    };
    el.querySelector("#btnPer30").onclick = () => {
      st.manualPerGroup = 30;
      renderMain();
    };
    el.querySelectorAll(".manual-inp").forEach((inp) => {
      inp.onchange = () => {
        const gIdx = Number(inp.dataset.g);
        const key = inp.dataset.key;
        st.manualGroups[gIdx].vals[key] = inp.value === "" ? "" : Math.max(0, Math.min(st.manualPerGroup, Math.floor(Number(inp.value) || 0)));
        st.manualIsDemo = false;
        renderMain();
      };
    });

    el.querySelector("#btnGenDemoManual").onclick = () => {
      const per = st.manualPerGroup;
      for (const g of st.manualGroups) {
        const counts = {};
        series.forEach((s) => (counts[s.key] = 0));
        for (let k = 0; k < per; k++) {
          const res = def.sim.runOne(activeTab === "s5" ? def.sim.classSize : undefined);
          if (activeTab === "s1") counts.sn += res.hits.oneHoneT;
          else if (activeTab === "s2") {
            counts.sum7 += res.hits.sum7;
            counts.sum6 += res.hits.sum6;
          } else if (activeTab === "s3") {
            counts.sum10 += res.hits.sum10;
            counts.sum9 += res.hits.sum9;
          } else if (activeTab === "s4") {
            counts.b1Red += res.hits.b1Red;
            counts.b2Red += res.hits.b2Red;
            counts.bothRed += res.hits.bothRed;
          } else if (activeTab === "s5") {
            counts.match += res.hits.match;
          }
        }
        series.forEach((s) => (g.vals[s.key] = counts[s.key]));
      }
      st.manualIsDemo = true;
      toast("Đã tạo dữ liệu thử [DEMO] cho 9 nhóm — nhớ xóa khi nhập số đo thật!");
      renderMain();
    };

    el.querySelector("#btnClearManual").onclick = () => {
      st.manualGroups.forEach((g) => series.forEach((s) => (g.vals[s.key] = "")));
      st.manualIsDemo = false;
      renderMain();
    };

    el.querySelector("#btnExportManualCSV").onclick = () => {
      const header = ["Nhom", "So_lan_nhom", ...series.map((s) => s.label), "Cong_don_so_lan", ...series.map((s) => "Tan_suat_gop_" + s.key)];
      const rows = [header];
      let cN = 0;
      const cS = {};
      series.forEach((s) => (cS[s.key] = 0));
      for (const g of st.manualGroups) {
        const hasV = series.some((s) => g.vals[s.key] !== "");
        if (!hasV) continue;
        cN += perG;
        series.forEach((s) => (cS[s.key] += Number(g.vals[s.key]) || 0));
        rows.push([
          `Nhom ${g.group}`,
          perG,
          ...series.map((s) => Number(g.vals[s.key]) || 0),
          cN,
          ...series.map((s) => (cS[s.key] / cN).toFixed(4))
        ]);
      }
      downloadCSV(`gop_9_nhom_${activeTab}.csv`, rows);
    };

    el.querySelector("#btnGoStep3").onclick = () => {
      activeStep = 3;
      renderMain();
    };
  }

  // ==================== BƯỚC 3: MÔ PHỎNG & KHÓA LÝ THUYẾT ====================
  function renderStep3(el, def, st, animateSingle) {
    const extraStationControls =
      activeTab === "s4"
        ? `
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;">
            <b>Chế độ khảo sát Trạm 4:</b>
            <button class="btn btn-sm${st.mode4 === "4A" ? " btn-teal" : ""}" id="btnMode4A">4A. Rút đồng thời 2 bi${st.theoryUnlocked ? " ($P(\\text{2 đỏ})=\\frac{3}{10}$)" : " (Biến cố cả 2 bi đỏ)"}</button>
            <button class="btn btn-sm${st.mode4 === "4B" ? " btn-primary" : ""}" id="btnMode4B">4B. Rút lần lượt không hoàn lại (So sánh Bi 1 đỏ & Bi 2 đỏ)</button>
          </div>`
        : activeTab === "s5"
        ? `
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px;background:#f8fafc;padding:10px 14px;border-radius:10px;border:1px solid var(--border);">
            <b>Sĩ số lớp khảo sát $n$:</b>
            <input type="range" id="bdaySlider" min="2" max="60" value="${def.sim.classSize}" style="width:160px;accent-color:var(--primary);" />
            <span class="badge badge-blue mono" style="font-size:1rem;">n = ${def.sim.classSize} HS</span>
            <button class="btn btn-sm${def.sim.classSize === 36 ? " btn-primary" : ""}" data-preset-n="36">Lớp 10A1 (36 HS)</button>
            <button class="btn btn-sm${def.sim.classSize === 35 ? " btn-primary" : ""}" data-preset-n="35">Lớp 10A3 (35 HS)</button>
            <button class="btn btn-sm${def.sim.classSize === 23 ? " btn-primary" : ""}" data-preset-n="23">Mốc 23 HS</button>
            <button class="btn btn-sm${def.sim.classSize === 40 ? " btn-primary" : ""}" data-preset-n="40">40 HS</button>
          </div>`
        : "";

    const trackedForChart =
      activeTab === "s4"
        ? st.mode4 === "4A"
          ? [def.sim.tracked[2]]
          : [def.sim.tracked[0], def.sim.tracked[1]]
        : def.sim.tracked;

    const sizeBtns = def.sim.sizes
      .map((sz) => {
        const lbl = sz === 90000 ? "+90 000 (Gộp 9 nhóm)" : `+${sz.toLocaleString("vi-VN")} lần`;
        const cls = sz >= 10000 ? "btn-primary" : "";
        return `<button class="btn btn-sm ${cls}" data-run="${sz}">${lbl}</button>`;
      })
      .join("");

    const snapCols = [100, 1000, 10000].concat(activeTab === "s3" ? [50000] : []);
    const kpiCards = trackedForChart
      .map((tr) => {
        const hit = st.simHits[tr.key] || 0;
        const f = st.simTotal > 0 ? hit / st.simTotal : null;
        return `
          <div class="kpi">
            <div class="kpi-lbl">${tr.label}</div>
            <div class="kpi-val" style="color:${tr.color};">${f !== null ? formatPct(f, 2) : "—"}</div>
            <div class="kpi-sub">${st.simTotal > 0 ? `${hit.toLocaleString("vi-VN")} / ${st.simTotal.toLocaleString("vi-VN")} (≈ ${formatVN(f, 4)})` : "Chưa mô phỏng"}</div>
          </div>`;
      })
      .join("");

    const theoryHtml = st.theoryUnlocked
      ? `
        <div class="theory-box">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <b style="color:#0f766e;font-size:1.05rem;">🔓 ĐỐI CHIẾU LÝ THUYẾT CỔ ĐIỂN & KHÔNG GIAN MẪU</b>
            <button class="btn btn-sm" id="btnRelockTheory">🔒 Ẩn lại cho lớp sau</button>
          </div>
          ${st.studentCalcCheck ? `<div class="notice notice-info" style="margin-top:8px;">${st.studentCalcCheck}</div>` : ""}
          <div style="margin-top:8px;">${def.theory.summaryTex}</div>
          <p style="margin:6px 0 0;font-size:0.92rem;color:#1e293b;"><b>Ghi chú chuyên môn:</b> ${def.theory.note}</p>
          ${renderSampleSpaceHTML(activeTab)}
        </div>`
      : `
        <div class="theory-box locked">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <b style="color:#92400e;font-size:1.03rem;">🔒 GIÁ TRỊ LÝ THUYẾT ĐANG ẨN MẶC ĐỊNH (Điểm mới SKKN)</b>
            <span class="badge badge-amber">Tính tay trước khi mở khóa</span>
          </div>
          <p style="margin:6px 0 10px;font-size:0.93rem;">Để tránh bấm mô phỏng mà bỏ qua phép tính, nhóm học sinh viết không gian mẫu và tính xác suất cổ điển vào sổ thí nghiệm rồi nhập thử kết quả để mở khóa đối chiếu.</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
            <label style="flex:1;min-width:240px;">
              <span style="font-size:0.9rem;font-weight:700;">${def.theory.promptLabel}</span>
              <input id="studentCalcInput" class="input mono" style="margin-top:4px;" value="${escapeHtml(st.studentCalcInput)}" placeholder="Nhập phân số hoặc số thập phân, ví dụ 3/8 hoặc 0,375" />
            </label>
          </div>
          <label style="display:flex;align-items:center;gap:8px;margin-top:10px;cursor:pointer;font-weight:700;font-size:0.92rem;">
            <input type="checkbox" id="chkNotebookDone" ${st.notebookConfirmed ? "checked" : ""} style="width:18px;height:18px;accent-color:var(--teal);" />
            Nhóm đã viết xong không gian mẫu và phép tính xác suất cổ điển vào sổ thí nghiệm
          </label>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
            <button class="btn btn-teal" id="btnUnlockTheory">🔓 Mở đối chiếu giá trị lý thuyết</button>
            <button class="btn btn-sm" id="btnQuickUnlockGV" title="Dành cho giáo viên chiếu chốt bài">👨‍🏫 Mở nhanh (GV)</button>
          </div>
        </div>`;

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Biện pháp 3: Mô phỏng cỡ lớn trên Web App</h2>
            <p class="card-sub">Quan sát trực quan phép thử và đường hội tụ tần suất ở 100 · 1 000 · 10 000${activeTab === "s3" ? " · 50 000 · 90 000" : ""} lần thử.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="btnResetSim">↺ Đặt lại mô phỏng</button>
            <button class="btn btn-sm" id="btnExportSimCSV" ${st.simTotal === 0 ? "disabled" : ""}>📥 Xuất CSV mô phỏng</button>
            <button class="btn btn-sm btn-teal" id="btnGoStep4">Sang Bước 4: Ba đối chiếu →</button>
          </div>
        </div>

        ${extraStationControls}

        <div class="sim-stage" id="simStage"></div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center;margin:14px 0;">
          <button class="btn btn-amber" id="btnRun1">▶ Thử 1 lần (Trực quan)</button>
          ${sizeBtns}
        </div>

        <div class="kpi-grid">
          <div class="kpi">
            <div class="kpi-lbl">Tổng số phép thử mô phỏng</div>
            <div class="kpi-val">${st.simTotal.toLocaleString("vi-VN")}</div>
            <div class="kpi-sub">Các mốc đã chạm: ${snapCols.filter((m) => st.simSnapshots[m]).map((m) => m.toLocaleString("vi-VN")).join(", ") || "chưa có"}</div>
          </div>
          ${kpiCards}
        </div>

        <div class="grid-2-eq">
          <div class="chart-box">
            <div class="chart-title">
              <span>Biểu đồ cột phân bố tần suất</span>
              <span class="badge ${st.theoryUnlocked ? "badge-teal" : "badge-amber"}">${st.theoryUnlocked ? "Vạch ngang xanh ngọc = Lý thuyết" : "Ẩn vạch lý thuyết"}</span>
            </div>
            <canvas id="simBarCanvas" class="chart-canvas"></canvas>
          </div>
          <div class="chart-box">
            <div class="chart-title">
              <span>Đường tần suất cộng dồn theo số lần thử</span>
              <span class="badge badge-blue">${trackedForChart.map((t) => t.label.split("(")[0].trim()).join(" · ")}</span>
            </div>
            <canvas id="simLineCanvas" class="chart-canvas"></canvas>
          </div>
        </div>

        <div class="table-wrap" style="margin-top:14px;">
          <table class="data-table">
            <thead>
              <tr>
                <th class="left">Biến cố theo dõi</th>
                ${snapCols.map((m) => `<th>Mốc ${m.toLocaleString("vi-VN")} lần</th>`).join("")}
                <th>Hiện tại (${st.simTotal.toLocaleString("vi-VN")})</th>
                <th>Lý thuyết cổ điển</th>
              </tr>
            </thead>
            <tbody>
              ${trackedForChart
                .map((tr) => {
                  const curVal = st.simTotal > 0 ? (st.simHits[tr.key] || 0) / st.simTotal : null;
                  return `<tr>
                    <td class="left"><b>${tr.label}</b></td>
                    ${snapCols
                      .map((m) => `<td class="mono">${st.simSnapshots[m] ? formatPct(st.simSnapshots[m][tr.key], 2) : "—"}</td>`)
                      .join("")}
                    <td class="mono"><b>${curVal !== null ? formatPct(curVal, 2) : "—"}</b></td>
                    <td class="mono">${st.theoryUnlocked ? `$${tr.exactTex}$ (${formatPct(tr.exact, 2)})` : "🔒 Đang ẩn"}</td>
                  </tr>`;
                })
                .join("")}
            </tbody>
          </table>
        </div>

        ${theoryHtml}
      </div>
    `;

    const stageEl = el.querySelector("#simStage");
    const ok3D = global.PROB_3D && global.PROB_3D.mount3DStage(stageEl, activeTab, st.lastTrial, animateSingle, st);
    if (!ok3D) {
      renderApparatus(stageEl, activeTab, st.lastTrial, animateSingle, st);
    }
    drawBarChart(el.querySelector("#simBarCanvas"), def.sim.categories, st.simCats, st.simTotal, st.theoryUnlocked);
    drawLineChart(
      el.querySelector("#simLineCanvas"),
      st.simHistory,
      trackedForChart,
      st.theoryUnlocked,
      "Số lần mô phỏng tích lũy trên web app"
    );
    renderMathSafe(el);

    // Event bindings
    el.querySelector("#btnRun1").onclick = () => runSimulation(activeTab, 1, true);
    el.querySelectorAll("[data-run]").forEach((btn) => {
      btn.onclick = () => runSimulation(activeTab, Number(btn.dataset.run), false);
    });
    el.querySelector("#btnResetSim").onclick = () => {
      resetSimulation(activeTab);
      renderMain();
    };
    el.querySelector("#btnGoStep4").onclick = () => {
      activeStep = 4;
      renderMain();
    };

    if (activeTab === "s4") {
      el.querySelector("#btnMode4A").onclick = () => {
        st.mode4 = "4A";
        renderMain();
      };
      el.querySelector("#btnMode4B").onclick = () => {
        st.mode4 = "4B";
        renderMain();
      };
    }

    if (activeTab === "s5") {
      const slider = el.querySelector("#bdaySlider");
      slider.onchange = () => {
        updateBirthdayClassSize(Number(slider.value));
        resetSimulation("s5");
        renderMain();
      };
      el.querySelectorAll("[data-preset-n]").forEach((b) => {
        b.onclick = () => {
          updateBirthdayClassSize(Number(b.dataset.presetN));
          resetSimulation("s5");
          renderMain();
        };
      });
    }

    el.querySelector("#btnExportSimCSV").onclick = () => {
      const rows = [["Ket_qua", "So_lan", "Tong_phep_thu", "Tan_suat", "Ly_thuyet_neu_da_mo"]];
      for (const c of def.sim.categories) {
        const cnt = st.simCats[c.key] || 0;
        rows.push([
          c.label,
          cnt,
          st.simTotal,
          st.simTotal ? (cnt / st.simTotal).toFixed(4) : "",
          st.theoryUnlocked ? c.exact.toFixed(4) : "Dang_an"
        ]);
      }
      downloadCSV(`mo_phong_${activeTab}_${st.simTotal}_lan.csv`, rows);
    };

    const btnUnlock = el.querySelector("#btnUnlockTheory");
    if (btnUnlock) {
      const inpCalc = el.querySelector("#studentCalcInput");
      const chkDone = el.querySelector("#chkNotebookDone");
      inpCalc.oninput = () => (st.studentCalcInput = inpCalc.value);
      chkDone.onchange = () => (st.notebookConfirmed = chkDone.checked);

      btnUnlock.onclick = () => {
        if (!st.notebookConfirmed) {
          toast("Hãy đánh dấu xác nhận nhóm đã ghi lời giải vào sổ thí nghiệm trước khi mở khóa!");
          return;
        }
        const parsedVal = parseStudentNumber(st.studentCalcInput);
        if (!Number.isNaN(parsedVal)) {
          const target = def.theory.targetExact;
          const alt = def.theory.altTargetExact;
          const ok = Math.abs(parsedVal - target) <= 0.015 || (alt !== undefined && Math.abs(parsedVal - alt) <= 0.015);
          st.studentCalcCheck = ok
            ? `✓ Kết quả nhóm nhập (${escapeHtml(st.studentCalcInput)} ≈ ${formatVN(parsedVal, 4)}) khớp với xác suất lý thuyết!`
            : `△ Kết quả nhóm nhập (${escapeHtml(st.studentCalcInput)} ≈ ${formatVN(parsedVal, 4)}) còn lệch so với lý thuyết (${formatVN(target, 4)}). Hãy đối chiếu lại không gian mẫu bên dưới.`;
        } else {
          st.studentCalcCheck = "";
        }
        st.theoryUnlocked = true;
        beep(720, 0.12);
        renderMain();
      };
    }

    const btnQuick = el.querySelector("#btnQuickUnlockGV");
    if (btnQuick) {
      btnQuick.onclick = () => {
        st.theoryUnlocked = true;
        st.studentCalcCheck = "";
        renderMain();
      };
    }
    const btnRelock = el.querySelector("#btnRelockTheory");
    if (btnRelock) {
      btnRelock.onclick = () => {
        st.theoryUnlocked = false;
        st.notebookConfirmed = false;
        renderMain();
      };
    }
  }

  function getPrimaryComparison(stationId, def, st) {
    if (stationId === "s4") {
      if (st.mode4 === "4A") {
        return {
          mainTrack: def.sim.tracked[2],
          manualKey: "bothRed",
          modeNote: "Chế độ 4A — Rút đồng thời 2 bi (Biến cố: Cả 2 bi Đỏ)"
        };
      }
      return {
        mainTrack: def.sim.tracked[0],
        manualKey: "b2Red",
        modeNote: "Chế độ 4B — Rút lần lượt không hoàn lại (Biến cố: Bi 2 màu Đỏ)"
      };
    }
    return {
      mainTrack: def.sim.tracked[0],
      manualKey: def.manual.series[0].key,
      modeNote: ""
    };
  }

  // ==================== BƯỚC 4: BA ĐỐI CHIẾU & THẺ NGỘ NHẬN ====================
  function renderStep4(el, def, st, manualSum) {
    const chosenReasonObj = def.predict.reasons.find((r) => r.key === st.predictReason);
    const predCorrect = st.predictOpt === def.predict.correctOption && st.predictReason === def.predict.correctReason;
    const cmp = getPrimaryComparison(activeTab, def, st);
    const mainTrack = cmp.mainTrack;
    const manualKey = cmp.manualKey;
    const manualFreq = manualSum.latest ? manualSum.latest[manualKey] : null;
    const simFreq = st.simTotal > 0 ? (st.simHits[mainTrack.key] || 0) / st.simTotal : null;
    const exact = mainTrack.exact;

    const diffManual = manualFreq !== null && st.theoryUnlocked ? Math.abs(manualFreq - exact) : null;
    const diffSim = simFreq !== null && st.theoryUnlocked ? Math.abs(simFreq - exact) : null;

    const mode4SwitchHtml =
      activeTab === "s4"
        ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px;padding:8px 12px;background:#f8fafc;border:1px solid var(--border);border-radius:10px;">
             <b>Đang đối chiếu:</b> <span class="badge badge-teal">${cmp.modeNote}</span>
             <button class="btn btn-sm${st.mode4 === "4A" ? " btn-teal" : ""}" id="btnStep4Mode4A">Chế độ 4A (Cả 2 bi Đỏ)</button>
             <button class="btn btn-sm${st.mode4 === "4B" ? " btn-primary" : ""}" id="btnStep4Mode4B">Chế độ 4B (Bi 2 màu Đỏ)</button>
           </div>`
        : "";

    el.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Biện pháp 4: Báo cáo ba đối chiếu (Sổ thí nghiệm)</h2>
            <p class="card-sub">Tổng hợp tự động dữ liệu từ Bước 1, Bước 2 và Bước 3 cho biến cố <b>${mainTrack.label}</b> để nhóm học sinh lớp 10A1 phân tích nguyên nhân sai lệch.</p>
          </div>
          <button class="btn btn-primary btn-sm" id="btnPrintStep4">🖨️ In / Xuất phiếu sổ thí nghiệm A4</button>
        </div>

        ${mode4SwitchHtml}

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>1. Dự đoán ban đầu (Bước 1)</th>
                <th>2. Gieo thật gộp 9 nhóm (Bước 2)</th>
                <th>3. Mô phỏng cỡ lớn (Bước 3)</th>
                <th>4. Xác suất lý thuyết cổ điển</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  ${
                    st.predictLocked
                      ? `<b>Phương án ${st.predictOpt} · Lý do (${st.predictReason})</b><br/><span class="badge ${
                          predCorrect ? "badge-green" : "badge-rose"
                        }" style="margin-top:4px;">${predCorrect ? "Khớp cả 2 tầng" : "Có lệch trực giác"}</span>`
                      : "Chưa chốt ở Bước 1"
                  }
                </td>
                <td class="mono">
                  ${
                    manualFreq !== null
                      ? `<b>${formatPct(manualFreq, 2)}</b><br/><small>(${manualSum.totalTrials} lần${st.manualIsDemo ? " - DEMO" : ""})</small>`
                      : "Chưa nhập số liệu"
                  }
                </td>
                <td class="mono">
                  ${simFreq !== null ? `<b>${formatPct(simFreq, 2)}</b><br/><small>(${st.simTotal.toLocaleString("vi-VN")} lần)</small>` : "Chưa chạy mô phỏng"}
                </td>
                <td class="mono">
                  ${
                    st.theoryUnlocked
                      ? `<b>${formatPct(exact, 2)}</b><br/><small>$${mainTrack.exactTex}$</small>`
                      : `<span class="badge badge-amber">🔒 Mở khóa ở Bước 3</span>`
                  }
                </td>
              </tr>
              <tr>
                <td class="left" style="font-size:0.85rem;">${
                  chosenReasonObj ? `<b>Khung nhận diện:</b> ${chosenReasonObj.tag}` : "Chưa có dữ liệu lý do"
                }</td>
                <td class="mono" style="font-size:0.86rem;">Sai lệch $|\\Delta_2|$: <b>${diffManual !== null ? formatPct(diffManual, 2) : "—"}</b></td>
                <td class="mono" style="font-size:0.86rem;">Sai lệch $|\\Delta_3|$: <b>${diffSim !== null ? formatPct(diffSim, 2) : "—"}</b></td>
                <td style="font-size:0.85rem;">${
                  diffManual !== null && diffSim !== null
                    ? diffSim <= diffManual
                      ? "Lượt này mô phỏng lệch ít hơn gieo tay"
                      : "Lượt này mô phỏng lệch nhiều hơn gieo tay. Chạy thêm để xem tiếp"
                    : "Đối chiếu sau khi có đủ số liệu"
                }</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="grid-2-eq" style="margin-top:16px;">
          <div>
            <h3 style="margin:0 0 8px;font-size:1.05rem;">✍️ Hoàn thiện báo cáo ba đối chiếu của nhóm</h3>
            <label style="display:block;margin-bottom:10px;">
              <b>Kiểm tra trực giác:</b> Dự đoán ban đầu của nhóm khớp hay lệch với xác suất tính được? Lý do ban đầu sai ở điểm nào?
              <textarea id="repL1" class="textarea" style="margin-top:4px;" placeholder="Ghi phân tích tầng 1 của nhóm...">${escapeHtml(st.report.layer1)}</textarea>
            </label>
            <label style="display:block;margin-bottom:10px;">
              <b>So sánh dữ liệu gieo thật:</b> Tần suất từ ${manualSum.totalTrials || st.manualPerGroup * 9} lần gieo lớp 10A1 chênh bao nhiêu so với lý thuyết? Mức chênh ấy có bất thường không?
              <textarea id="repL2" class="textarea" style="margin-top:4px;" placeholder="Ghi phân tích tầng 2 của nhóm...">${escapeHtml(st.report.layer2)}</textarea>
            </label>
            <label style="display:block;">
              <b>Đối chiếu mô phỏng cỡ lớn:</b> Khi chạy ${st.simTotal ? st.simTotal.toLocaleString("vi-VN") : "10 000"} lần, sai lệch là bao nhiêu? So với gieo tay, lần nào lệch ít hơn? Vì sao thường như vậy?
              <textarea id="repL3" class="textarea" style="margin-top:4px;" placeholder="Ghi phân tích tầng 3 của nhóm...">${escapeHtml(st.report.layer3)}</textarea>
            </label>
          </div>

          <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:14px;">
            <h3 style="margin:0 0 6px;font-size:1.05rem;">🃏 Tạo “Thẻ ngộ nhận xác suất” lưu vào Ngân hàng lớp</h3>
            <p style="margin:0 0 10px;font-size:0.87rem;color:var(--muted);">Ghi lại lỗi hiểu nhầm thật của học sinh để duyệt theo 4 tiêu chí Phụ lục 4.</p>
            <label style="display:block;margin-bottom:8px;font-size:0.9rem;"><b>Tên nhóm biên soạn (vd: Nhóm 2 - 10A1):</b>
              <input id="mcAuthor" class="input" style="margin-top:3px;" placeholder="Nhóm ... - Lớp 10A1" />
            </label>
            <label style="display:block;margin-bottom:8px;font-size:0.9rem;"><b>1. Phát biểu sai (ngộ nhận):</b>
              <textarea id="mcWrong" class="textarea" style="min-height:56px;margin-top:3px;" placeholder="Viết phát biểu hiểu nhầm mà học sinh thật sự từng nghĩ..."></textarea>
            </label>
            <label style="display:block;margin-bottom:8px;font-size:0.9rem;"><b>2. Phản ví dụ / thí nghiệm bác bỏ:</b>
              <textarea id="mcRefute" class="textarea" style="min-height:56px;margin-top:3px;" placeholder="Dẫn chứng từ dữ liệu gieo thật hoặc mô phỏng..."></textarea>
            </label>
            <label style="display:block;margin-bottom:8px;font-size:0.9rem;"><b>3. Cách sửa đúng (kèm phép tính, hỗ trợ LaTeX $...$):</b>
              <textarea id="mcFix" class="textarea" style="min-height:56px;margin-top:3px;" placeholder="Nêu không gian mẫu đồng khả năng và phép tính kiểm chứng..."></textarea>
            </label>
            <div style="font-size:0.84rem;display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:10px;">
              <label><input type="checkbox" class="mc-chk" /> Lỗi học sinh từng nghĩ</label>
              <label><input type="checkbox" class="mc-chk" /> Có phản ví dụ cụ thể</label>
              <label><input type="checkbox" class="mc-chk" /> Có phép tính kiểm chứng</label>
              <label><input type="checkbox" class="mc-chk" /> Ngắn gọn, dễ hiểu</label>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-teal btn-sm" id="btnSaveMCard">+ Lưu vào Ngân hàng thẻ (${misconceptionCards.length})</button>
              <button class="btn btn-sm" id="btnViewBank">Xem toàn bộ Ngân hàng →</button>
            </div>
          </div>
        </div>
      </div>
    `;

    renderMathSafe(el);

    el.querySelector("#repL1").oninput = (e) => (st.report.layer1 = e.target.value);
    el.querySelector("#repL2").oninput = (e) => (st.report.layer2 = e.target.value);
    el.querySelector("#repL3").oninput = (e) => (st.report.layer3 = e.target.value);
    el.querySelector("#btnPrintStep4").onclick = () => openPrintableNotebook(activeTab);
    const btnS4A = el.querySelector("#btnStep4Mode4A");
    const btnS4B = el.querySelector("#btnStep4Mode4B");
    if (btnS4A) btnS4A.onclick = () => { st.mode4 = "4A"; renderMain(); };
    if (btnS4B) btnS4B.onclick = () => { st.mode4 = "4B"; renderMain(); };

    el.querySelector("#btnSaveMCard").onclick = () => {
      const wrong = el.querySelector("#mcWrong").value.trim();
      const refute = el.querySelector("#mcRefute").value.trim();
      const fix = el.querySelector("#mcFix").value.trim();
      const author = el.querySelector("#mcAuthor").value.trim() || "Nhóm lớp 10A1";
      const checks = Array.from(el.querySelectorAll(".mc-chk")).map((c) => c.checked);
      if (!wrong || !refute || !fix) {
        toast("Vui lòng điền đủ 3 phần: Phát biểu sai, Bác bỏ và Sửa đúng!");
        return;
      }
      misconceptionCards.unshift({
        id: "mc-" + Date.now(),
        station: def.short,
        author,
        wrong,
        refute,
        fix,
        checks,
        tag: chosenReasonObj ? chosenReasonObj.tag : "Thẻ do lớp 10A1 xây dựng"
      });
      saveCards();
      toast("Đã lưu thẻ vào Ngân hàng thẻ ngộ nhận xác suất!");
      renderMain();
    };

    el.querySelector("#btnViewBank").onclick = () => {
      activeTab = "cards";
      renderMain();
    };
  }

  // ==================== NGÂN HÀNG THẺ NGỘ NHẬN ====================
  function renderMisconceptionBank(mount) {
    mount.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🃏 Ngân hàng “Thẻ ngộ nhận xác suất” (${misconceptionCards.length} thẻ)</h2>
            <p class="card-sub">Gồm thẻ mẫu do giáo viên soạn và thẻ do học sinh viết. Nguồn ghi ở góc mỗi thẻ. Thẻ lưu trên trình duyệt của máy này.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-sm" id="btnExportCardsCSV">📥 Xuất CSV ngân hàng thẻ</button>
            <button class="btn btn-sm" id="btnResetDefaultCards">↺ Khôi phục 3 thẻ mẫu SKKN</button>
            <button class="btn btn-sm btn-primary" onclick="window.print()">🖨️ In bộ thẻ A4</button>
          </div>
        </div>
        <div class="mcard-grid">
          ${misconceptionCards
            .map(
              (c, idx) => `
            <div class="mcard">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                <span class="badge badge-blue">${escapeHtml(c.station)}</span>
                <small style="color:var(--muted);">${escapeHtml(c.author)}</small>
              </div>
              <div class="mcard-sec mcard-wrong"><b>✗ Phát biểu sai:</b> ${escapeHtml(c.wrong)}</div>
              <div class="mcard-sec mcard-refute"><b>⚡ Bác bỏ / Thí nghiệm:</b> ${escapeHtml(c.refute)}</div>
              <div class="mcard-sec mcard-fix"><b>✓ Sửa đúng & Phép tính:</b> ${escapeHtml(c.fix)}</div>
              <div style="display:flex;justify-content:space-between;align-items:center;margin-top:auto;padding-top:4px;">
                <small style="color:var(--teal);font-weight:700;">${escapeHtml(c.tag || "")}${String(c.id).startsWith("mc-seed-") ? "" : ` · Đạt ${c.checks ? c.checks.filter(Boolean).length : 0}/4 tiêu chí`}</small>
                ${
                  !String(c.id).startsWith("mc-seed-")
                    ? `<button class="btn btn-sm no-print" data-del-card="${idx}">Xóa</button>`
                    : ""
                }
              </div>
            </div>`
            )
            .join("")}
        </div>
      </div>
    `;
    renderMathSafe(mount);

    mount.querySelectorAll("[data-del-card]").forEach((b) => {
      b.onclick = () => {
        misconceptionCards.splice(Number(b.dataset.delCard), 1);
        saveCards();
        renderMain();
      };
    });
    mount.querySelector("#btnResetDefaultCards").onclick = () => {
      misconceptionCards = DEFAULT_MISCONCEPTION_CARDS.slice();
      saveCards();
      toast("Đã khôi phục 3 thẻ mẫu gốc!");
      renderMain();
    };
    mount.querySelector("#btnExportCardsCSV").onclick = () => {
      const rows = [["Tram", "Nguoi_soan", "Phat_bieu_sai", "Bac_bo", "Sua_dung", "Khung_ngo_nhan"]];
      misconceptionCards.forEach((c) => rows.push([c.station, c.author, c.wrong, c.refute, c.fix, c.tag || ""]));
      downloadCSV("ngan_hang_the_ngo_nhan_xac_suat_10.csv", rows);
    };
  }

  // ==================== IN SỔ THÍ NGHIỆM A4 ====================
  function openPrintableNotebook(stationId) {
    const def = STATIONS[stationId];
    const st = stationState[stationId];
    const mSum = computeManualSummary(stationId);
    const cmp = getPrimaryComparison(stationId, def, st);
    const tr = cmp.mainTrack;
    const simF = st.simTotal > 0 ? formatPct((st.simHits[tr.key] || 0) / st.simTotal, 2) : "Chưa chạy";
    const manF = mSum.latest ? formatPct(mSum.latest[cmp.manualKey], 2) : "Chưa nhập";
    const reasonObj = def.predict.reasons.find((r) => r.key === st.predictReason);
    const reasonText = reasonObj ? reasonObj.label.replace(/\$[^$]*\$/g, (m) => m.slice(1, -1).replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "$1/$2").replace(/\\dfrac\{([^}]+)\}\{([^}]+)\}/g, "$1/$2").replace(/\\times/g, "×").replace(/\\approx/g, "≈").replace(/\{,\}/g, ",").replace(/\\%/g, "%")) : "";
    const simColTitle = st.simTotal > 0 ? `Mô phỏng (${st.simTotal.toLocaleString("vi-VN")} lần)` : "Mô phỏng (chưa chạy)";

    const win = window.open("", "_blank", "width=900,height=720");
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/>
      <title>Sổ thí nghiệm — ${escapeHtml(def.short)}</title>
      <style>
        body{font-family:"Times New Roman",serif;font-size:13pt;line-height:1.45;margin:20mm 20mm 20mm 30mm;color:#000}
        h1,h2{text-align:center;margin:4px 0} h1{font-size:15pt} h2{font-size:13pt;font-weight:normal;font-style:italic}
        h3{font-size:13pt;margin:12px 0 4px} table{width:100%;border-collapse:collapse;margin:8px 0}
        th,td{border:1px solid #000;padding:6px 8px;text-align:left;vertical-align:top} th{text-align:center}
        .box{border:1px solid #000;padding:8px 10px;min-height:48px;margin-bottom:8px;white-space:pre-wrap}
        @media print{.noprint{display:none}}
      </style></head><body>
      <div class="noprint" style="text-align:right;margin-bottom:10px;"><button onclick="window.print()" style="padding:8px 16px;font-size:14px;cursor:pointer;">🖨️ In phiếu A4</button></div>
      <p style="margin:0;text-align:center;"><b>TRƯỜNG PTDTNT THCS VÀ THPT AN GIANG 1 · TỔ TOÁN</b></p>
      <h1>PHIẾU SỔ THÍ NGHIỆM XÁC SUẤT (CHU TRÌNH DGMĐ)</h1>
      <h2>${escapeHtml(def.title)}${cmp.modeNote ? " — " + escapeHtml(cmp.modeNote) : ""}</h2>
      <p><b>Lớp:</b> 10A1 &nbsp;&nbsp;&nbsp; <b>Nhóm:</b> ........... &nbsp;&nbsp;&nbsp; <b>Ngày thực hiện:</b> ....../....../202...</p>
      <h3>1. Bước Dự đoán (2 tầng)</h3>
      <div class="box">Đáp án chọn: <b>${escapeHtml(st.predictOpt || "........")}</b>${reasonText ? " · Lý do: " + escapeHtml(reasonText) : (st.predictReason ? " · Lý do chọn: " + escapeHtml(st.predictReason) : "")}${st.predictCustomReason ? " — " + escapeHtml(st.predictCustomReason) : ""}</div>
      <h3>2 & 3. Bảng tổng hợp số liệu Gieo thật – Mô phỏng – Lý thuyết</h3>
      <table>
        <thead><tr><th>Biến cố chính</th><th>Gieo thật (${mSum.totalTrials || st.manualPerGroup * 9} lần)</th><th>${simColTitle}</th><th>Xác suất lý thuyết</th></tr></thead>
        <tbody><tr><td>${escapeHtml(tr.label)}</td><td style="text-align:center;">${manF}</td><td style="text-align:center;">${simF}</td><td style="text-align:center;">${st.theoryUnlocked ? formatPct(tr.exact, 2) : "HS tự điền"}</td></tr></tbody>
      </table>
      <h3>4. Báo cáo ba đối chiếu</h3>
      <div class="box"><b>Kiểm tra trực giác:</b> ${escapeHtml(st.report.layer1)}</div>
      <div class="box"><b>So sánh dữ liệu gieo thật:</b> ${escapeHtml(st.report.layer2)}</div>
      <div class="box"><b>Đối chiếu mô phỏng cỡ lớn:</b> ${escapeHtml(st.report.layer3)}</div>
    </body></html>`);
    win.document.close();
  }

  // ==================== ĐỒNG BỘ DỮ LIỆU PHÒNG HỌC VÀO TRẠM ====================
  function applyAggregatedRoomData(stationId, agg) {
    const def = STATIONS[stationId];
    const st = stationState[stationId];
    if (!def || !st || !agg) return;

    // 1. Nạp phân bố dự đoán các tổ vào Bước 1
    def.predict.options.forEach((o) => {
      st.voteCounts[o.key] = (agg.prediction && agg.prediction.voteCounts && agg.prediction.voteCounts[o.key]) || 0;
    });

    // 2. Nạp số liệu gieo thật của các tổ vào bảng 9 nhóm Bước 2
    const itemsWithManual = (agg.items || []).filter((s) => s.manual && s.manual.trials > 0);
    if (itemsWithManual.length > 0) {
      const firstTrials = Number(itemsWithManual[0].manual.trials) || 60;
      st.manualPerGroup = firstTrials;
      st.manualGroups.forEach((g) => def.manual.series.forEach((s) => (g.vals[s.key] = "")));
      itemsWithManual.slice(0, 9).forEach((sub, idx) => {
        def.manual.series.forEach((s) => {
          const val = (sub.manual.observed && sub.manual.observed[s.key]) || 0;
          st.manualGroups[idx].vals[s.key] = val;
        });
      });
      st.manualIsDemo = false;
    }

    activeTab = stationId;
    activeStep = 2;
    renderMain();
  }

  global.PROB_APP = {
    getStationState: (id) => stationState[id] || null,
    getActiveTab: () => activeTab,
    switchTab: (tab) => {
      activeTab = tab;
      if (tab.startsWith("s")) activeStep = 1;
      renderMain();
    },
    enterApp,
    rerender: () => renderMain(false),
    toast,
    downloadCSV,
    applyAggregatedRoomData
  };

  // ==================== KHỞI ĐỘNG ỨNG DỤNG ====================
  function enterApp(targetTab) {
    const sp = document.getElementById("splash");
    if (sp) sp.classList.add("hidden");
    if (targetTab) activeTab = targetTab;
    renderMain();
  }

  document.addEventListener("DOMContentLoaded", () => {
    global.PROB_QUIZ.initQuiz();
    updateCardsBadge();

    const splash = document.getElementById("splash");
    if (splash) {
      splash.onclick = () => enterApp("s1");
    }
    const btnEnterLab = document.getElementById("btnEnterLab");
    if (btnEnterLab) {
      btnEnterLab.onclick = (e) => {
        e.stopPropagation();
        enterApp("s1");
      };
    }
    const btnEnterQuiz = document.getElementById("btnEnterQuiz");
    if (btnEnterQuiz) {
      btnEnterQuiz.onclick = (e) => {
        e.stopPropagation();
        enterApp("quiz");
      };
    }
    const btnEnterRoom = document.getElementById("btnEnterRoom");
    if (btnEnterRoom) {
      btnEnterRoom.onclick = (e) => {
        e.stopPropagation();
        enterApp("room");
      };
    }
    const btnRoomStatus = document.getElementById("btnRoomStatus");
    if (btnRoomStatus) {
      btnRoomStatus.onclick = () => {
        enterApp("room");
      };
    }

    document.querySelectorAll(".station-btn").forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        if (activeTab.startsWith("s")) activeStep = 1;
        renderMain();
      };
    });

    const btnBrandSplash = document.getElementById("btnShowSplash");
    if (btnBrandSplash) {
      btnBrandSplash.onclick = () => {
        if (splash) splash.classList.remove("hidden");
      };
    }

    const btnProj = document.getElementById("btnProjector");
    if (btnProj) {
      btnProj.onclick = () => {
        document.body.classList.toggle("projector-mode");
        const on = document.body.classList.contains("projector-mode");
        btnProj.classList.toggle("btn-primary", on);
        toast(on ? "Đã bật Chế độ trình chiếu (chữ lớn, tương phản cao)" : "Đã tắt Chế độ trình chiếu");
        renderMain();
      };
    }

    const btnSound = document.getElementById("btnSound");
    if (btnSound) {
      btnSound.onclick = () => {
        soundOn = !soundOn;
        if (global.QB && global.QB.audio) global.QB.audio.toggle();
        btnSound.textContent = soundOn ? "🔊 Âm thanh" : "🔇 Tắt tiếng";
      };
    }

    const btnFull = document.getElementById("btnFullscreen");
    if (btnFull) {
      btnFull.onclick = () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen && document.documentElement.requestFullscreen();
        } else {
          document.exitFullscreen && document.exitFullscreen();
        }
      };
    }

    document.addEventListener("keydown", (e) => {
      if (global.QB && global.QB.editorOpen()) return;
      const sp = document.getElementById("splash");
      if (sp && !sp.classList.contains("hidden")) {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          enterApp("s1");
        }
        return;
      }

      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key.toLowerCase() === "f") {
        e.preventDefault();
        btnFull && btnFull.click();
        return;
      }
      if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        btnSound && btnSound.click();
        return;
      }
      if (activeTab === "quiz") {
        global.PROB_QUIZ.handleQuizKeydown(e, document.getElementById("quizMount"));
      }
    });

    renderMain();
    if (global.PROB_ROOM_UI && typeof global.PROB_ROOM_UI.initRoomUI === "function") {
      global.PROB_ROOM_UI.initRoomUI();
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (activeTab.startsWith("s") && (activeStep === 2 || activeStep === 3)) {
          renderMain(false);
        }
      });
    }
  });
})(window);
