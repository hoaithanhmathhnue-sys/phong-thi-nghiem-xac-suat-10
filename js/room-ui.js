/**
 * Giao diện Phòng học Firebase / Offline-Demo — Phòng Thí Nghiệm Xác Suất 10
 * ---------------------------------------------------------------------------
 * Hỗ trợ 3 vai trò:
 *   1) Giáo viên chủ phòng (teacher): Tạo phòng, lọc phòng/lớp/trạm, xem realtime, nạp Bước 2, xuất CSV, xóa bản ghi test.
 *   2) Tổ giáo viên dự giờ (observer): Chế độ CHỈ ĐỌC qua mã/link observerCode, không sửa/xóa bài tổ HS.
 *   3) Tổ học sinh (group): Tham gia bằng Mã phòng + Tên tổ (không tài khoản/PII), gửi/cập nhật kết quả từng trạm không trùng,
 *      xem kết quả tổ mình + bảng tổng hợp chung của lớp.
 */
(function (global) {
  "use strict";

  const uiState = {
    stationFilter: "s1", // "all" | "s1".."s5"
    groupSearch: "",
    studentSubTab: "mine", // "mine" | "class"
    studentSummaryStation: "s1",
    showTheoryInDashboard: false,
    joinPreviewRoom: null,
    joinCodeInput: "",
    joinSelectedGroup: "",
    joinCustomGroup: "",
    observerCodeInput: "",
    observerLabelInput: "Tổ Toán dự giờ",
    createClassName: "10A1",
    createRoomTitle: "Thực hành Phòng thí nghiệm xác suất 10",
    createTeacherName: "GV Toán 10",
    createGroupsText: "Tổ 1, Tổ 2, Tổ 3, Tổ 4, Tổ 5, Tổ 6, Tổ 7, Tổ 8, Tổ 9",
    createManualTrials: 60,
    createAllowCustomGroup: true,
    createShareSummary: true,
    // Lưu số liệu gieo thật riêng của tổ cho từng trạm để không mất khi sửa/gửi lại
    groupManualDrafts: {}
  };

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    if (global.PROB_APP && typeof global.PROB_APP.toast === "function") {
      global.PROB_APP.toast(msg);
      return;
    }
    const t = document.getElementById("toast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._tid);
    t._tid = setTimeout(() => t.classList.remove("show"), 3000);
  }

  function copyText(text, okMsg) {
    if (!text) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => toast(okMsg || "Đã sao chép!"),
        () => fallbackCopy(text, okMsg)
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      toast(okMsg || "Đã sao chép!");
    } catch (_e) {
      toast("Không tự sao chép được — hãy bôi đen sao chép thủ công.");
    }
    ta.remove();
  }

  function getGroupNumberHint(groupName) {
    const m = String(groupName || "").match(/(\d+)/);
    if (!m) return null;
    const n = Number(m[1]);
    return n >= 1 && n <= 9 ? n : null;
  }

  function getInitialGroupManualDraft(stationId, snap) {
    const { STATIONS } = global.PROB_LAB;
    const def = STATIONS[stationId];
    const existingSub = global.PROB_ROOM.getMyGroupSubmission(stationId);

    // Ưu tiên 1: bản nháp người dùng vừa chỉnh trong modal
    if (uiState.groupManualDrafts[stationId]) {
      return uiState.groupManualDrafts[stationId];
    }

    // Ưu tiên 2: dữ liệu đã gửi trước đó của chính tổ này
    if (existingSub && existingSub.manual && existingSub.manual.trials > 0) {
      const obs = {};
      def.manual.series.forEach((s) => {
        obs[s.key] = existingSub.manual.observed && existingSub.manual.observed[s.key] !== undefined
          ? existingSub.manual.observed[s.key]
          : "";
      });
      return {
        trials: existingSub.manual.trials,
        observed: obs,
        isDemo: !!existingSub.manual.isDemo
      };
    }

    // Ưu tiên 3: dòng tương ứng của tổ trong bảng Bước 2 (nếu đã nhập)
    const appSt = global.PROB_APP ? global.PROB_APP.getStationState(stationId) : null;
    const gNum = snap.session ? getGroupNumberHint(snap.session.groupName) : null;
    if (appSt && gNum && appSt.manualGroups && appSt.manualGroups[gNum - 1]) {
      const row = appSt.manualGroups[gNum - 1];
      const hasAny = def.manual.series.some((s) => row.vals[s.key] !== "" && row.vals[s.key] !== null);
      if (hasAny) {
        const obs = {};
        def.manual.series.forEach((s) => (obs[s.key] = row.vals[s.key]));
        return {
          trials: appSt.manualPerGroup || 60,
          observed: obs,
          isDemo: !!appSt.manualIsDemo
        };
      }
    }

    const defaultTrials = (snap.room && snap.room.defaultManualTrials) || (appSt && appSt.manualPerGroup) || 60;
    const obs = {};
    def.manual.series.forEach((s) => (obs[s.key] = ""));
    return { trials: defaultTrials, observed: obs, isDemo: false };
  }

  // ==================== CẬP NHẬT THANH TRẠNG THÁI TOPBAR ====================
  function updateTopbarBadge(snap) {
    const btn = document.getElementById("btnRoomStatus");
    const tabBadge = document.getElementById("roomTabBadge");
    if (!btn) return;

    const isFirebase = snap.backendMode === "firebase" && snap.firebaseStatus === "connected";
    const modeDot = isFirebase ? "🟢" : "🟠";

    if (snap.isInRoom && snap.session) {
      if (snap.session.role === "teacher") {
        btn.innerHTML = `${modeDot} GV · ${esc(snap.room.className)} · <span class="mono">${esc(snap.room.roomCode)}</span>`;
        btn.className = "btn btn-sm btn-primary";
      } else if (snap.session.role === "observer") {
        btn.innerHTML = `👀 Dự giờ (Chỉ đọc) · ${esc(snap.room.className)}`;
        btn.className = "btn btn-sm btn-teal";
      } else {
        const pend = snap.pendingCount > 0 ? ` · ⏳${snap.pendingCount}` : "";
        btn.innerHTML = `${modeDot} ${esc(snap.session.groupName)} · <span class="mono">${esc(snap.room.roomCode)}</span>${pend}`;
        btn.className = "btn btn-sm btn-teal";
      }
      if (tabBadge) {
        tabBadge.textContent = String(snap.submissions.length);
        tabBadge.style.display = "inline-block";
      }
    } else {
      const lbl = isFirebase
        ? `🟢 Firebase (${esc(snap.firebaseConfig.projectId)})`
        : snap.firebaseStatus === "offline-fallback"
        ? "🟡 Ngoại tuyến (Chưa đồng bộ)"
        : "⚪ Offline/Demo · Phòng học";
      btn.innerHTML = lbl;
      btn.className = "btn btn-sm";
      if (tabBadge) tabBadge.style.display = "none";
    }
  }

  // ==================== DẢI HÀNH ĐỘNG PHÒNG HỌC TRONG TỪNG TRẠM ====================
  function renderStationRoomBar(container, stationId) {
    if (!container) return;
    const snap = global.PROB_ROOM.getSnapshot();
    const { STATIONS } = global.PROB_LAB;
    const def = STATIONS[stationId];

    if (!snap.isInRoom || !snap.session) {
      container.innerHTML = "";
      return;
    }

    const modeBadge = snap.backendMode === "firebase"
      ? `<span class="badge badge-green">🟢 Firebase Realtime</span>`
      : `<span class="badge badge-amber">🟠 Demo cục bộ (Chưa nối Firebase)</span>`;

    if (snap.session.role === "group") {
      const mySub = global.PROB_ROOM.getMyGroupSubmission(stationId);
      const statusHtml = mySub
        ? `<span class="badge badge-green">✓ Đã gửi ${esc(def.short)} (lần #${mySub.revision || 1} · ${global.PROB_ROOM.formatTimeVN(mySub.updatedAt || mySub.clientUpdatedIso)})</span>`
        : `<span class="badge badge-blue">Chưa gửi kết quả ${esc(def.short)}</span>`;
      const pendingHtml = snap.pendingCount > 0
        ? `<span class="badge badge-rose">⏳ ${snap.pendingCount} bản ghi chờ đồng bộ offline</span>`
        : "";
      const lockedRoomHtml = !snap.room.acceptSubmissions
        ? `<span class="badge badge-rose">🔒 GV đã tạm khóa nhận bài</span>`
        : "";

      container.innerHTML = `
        <div class="room-inline-bar no-print">
          <div class="room-inline-info">
            <span class="badge badge-teal">👥 ${esc(snap.session.groupName)} · Lớp ${esc(snap.room.className)} (${esc(snap.room.roomCode)})</span>
            ${modeBadge}
            ${statusHtml}
            ${pendingHtml}
            ${lockedRoomHtml}
          </div>
          <div class="room-inline-actions">
            <button class="btn btn-sm btn-primary" id="btnOpenSubmitStation" ${!snap.room.acceptSubmissions ? "disabled" : ""}>
              📤 ${mySub ? "Cập nhật kết quả tổ" : "Gửi kết quả tổ"} (${esc(def.short)})
            </button>
            <button class="btn btn-sm" id="btnGotoRoomFromStation">📊 Kết quả tổ &amp; Lớp</button>
          </div>
        </div>
      `;

      const btnSub = container.querySelector("#btnOpenSubmitStation");
      if (btnSub) btnSub.onclick = () => openSubmitModal(stationId);
      const btnGo = container.querySelector("#btnGotoRoomFromStation");
      if (btnGo) btnGo.onclick = () => global.PROB_APP && global.PROB_APP.switchTab("room");
      return;
    }

    if (snap.session.role === "teacher" || snap.session.role === "observer") {
      const agg = global.PROB_ROOM.computeClassAggregation(snap.submissions, stationId, snap.room);
      const isObs = snap.session.role === "observer";
      container.innerHTML = `
        <div class="room-inline-bar no-print">
          <div class="room-inline-info">
            <span class="badge ${isObs ? "badge-teal" : "badge-blue"}">
              ${isObs ? "👀 Tổ GV dự giờ (Chỉ đọc)" : "👨‍🏫 Giáo viên chủ phòng"} · Lớp ${esc(snap.room.className)} · Mã tổ: <b class="mono">${esc(snap.room.roomCode)}</b>
            </span>
            ${modeBadge}
            <span class="badge badge-green">Đã nhận ${agg.submittedCount}/${agg.expectedGroups} tổ ở ${esc(def.short)}</span>
          </div>
          <div class="room-inline-actions">
            ${
              !isObs && agg.manual.groupCount > 0
                ? `<button class="btn btn-sm btn-teal" id="btnApplyGroupsStep2">📋 Nạp ${agg.manual.groupCount} tổ vào Bước 2</button>`
                : ""
            }
            <button class="btn btn-sm btn-primary" id="btnGotoRoomFromStation">📊 Mở Dashboard tổng hợp</button>
          </div>
        </div>
      `;
      const btnApply = container.querySelector("#btnApplyGroupsStep2");
      if (btnApply) btnApply.onclick = () => applyRoomDataToStation(stationId);
      const btnGo = container.querySelector("#btnGotoRoomFromStation");
      if (btnGo) {
        btnGo.onclick = () => {
          uiState.stationFilter = stationId;
          global.PROB_APP && global.PROB_APP.switchTab("room");
        };
      }
    }
  }

  function applyRoomDataToStation(stationId) {
    const snap = global.PROB_ROOM.getSnapshot();
    const agg = global.PROB_ROOM.computeClassAggregation(snap.submissions, stationId, snap.room);
    if (!agg || agg.items.length === 0) {
      toast("Chưa có tổ nào gửi kết quả cho trạm này.");
      return;
    }
    if (global.PROB_APP && typeof global.PROB_APP.applyAggregatedRoomData === "function") {
      global.PROB_APP.applyAggregatedRoomData(stationId, agg);
      toast(`Đã nạp số liệu ${agg.submittedCount} tổ từ phòng ${snap.room.className} vào Bước 1 & Bước 2!`);
    }
  }

  // ==================== MODAL PHIẾU GỬI KẾT QUẢ TỔ HỌC SINH ====================
  function closeModal() {
    const old = document.getElementById("roomModalOverlay");
    if (old) old.remove();
  }

  function openSubmitModal(stationId) {
    closeModal();
    const snap = global.PROB_ROOM.getSnapshot();
    if (!snap.isInRoom || !snap.session || snap.session.role !== "group") {
      toast("Chỉ tổ học sinh đã vào phòng mới gửi được kết quả.");
      return;
    }
    if (!snap.room.acceptSubmissions) {
      toast("Giáo viên đang tạm khóa nhận bài ở phòng này.");
      return;
    }

    const { STATIONS, formatPct } = global.PROB_LAB;
    const def = STATIONS[stationId];
    const st = global.PROB_APP.getStationState(stationId);
    const mySub = global.PROB_ROOM.getMyGroupSubmission(stationId);
    const draft = getInitialGroupManualDraft(stationId, snap);

    const seriesInputsHtml = def.manual.series
      .map((s) => {
        const val = draft.observed[s.key] === "" || draft.observed[s.key] === undefined ? "" : draft.observed[s.key];
        const freqTxt = draft.trials > 0 && val !== "" ? formatPct((Number(val) || 0) / draft.trials, 1) : "—";
        return `
          <div class="room-form-row">
            <label for="subObs_${s.key}"><b>${esc(s.label)}</b> <small>(0..${draft.trials})</small></label>
            <div style="display:flex;align-items:center;gap:10px;">
              <input type="number" id="subObs_${s.key}" class="input mono sub-obs-inp" data-okey="${s.key}" min="0" max="5000" value="${esc(val)}" placeholder="Nhập số lần..." style="max-width:140px;" />
              <span class="badge badge-blue mono" id="subFreq_${s.key}">Tần suất: ${freqTxt}</span>
            </div>
          </div>`;
      })
      .join("");

    const simTrackedHtml = def.sim.tracked
      .map((tr) => {
        const h = st.simHits[tr.key] || 0;
        const f = st.simTotal > 0 ? formatPct(h / st.simTotal, 2) : "Chưa chạy";
        return `<li>${esc(tr.label)}: <b class="mono">${h.toLocaleString("vi-VN")}/${st.simTotal.toLocaleString("vi-VN")}</b> (${f})</li>`;
      })
      .join("");

    const overlay = document.createElement("div");
    overlay.id = "roomModalOverlay";
    overlay.className = "room-modal-ov";
    overlay.innerHTML = `
      <div class="room-modal" role="dialog" aria-modal="true" aria-label="Gửi kết quả thí nghiệm của tổ">
        <div class="room-modal-head">
          <div>
            <h2 style="margin:0;font-size:1.18rem;">📤 Phiếu gửi kết quả — ${esc(snap.session.groupName)}</h2>
            <p style="margin:3px 0 0;font-size:0.86rem;color:var(--muted);">
              ${esc(def.title)} · Phòng <b>${esc(snap.room.className)}</b> (<span class="mono">${esc(snap.room.roomCode)}</span>)
              ${mySub ? ` · Đã nộp lần #${mySub.revision || 1} (gửi lại sẽ cập nhật sạch, không tạo bản trùng)` : " · Lần gửi đầu tiên"}
            </p>
          </div>
          <button class="btn btn-sm" id="btnCloseRoomModal" aria-label="Đóng">✕</button>
        </div>

        <div class="room-modal-body">
          <div class="room-sec-box">
            <h3>1. Dự đoán 2 tầng (từ Bước 1)</h3>
            <div class="grid-2-eq">
              <label>
                <b>Tầng 1 — Phương án dự đoán:</b>
                <select id="subPredOpt" class="select" style="margin-top:4px;">
                  <option value="">-- Chưa chọn --</option>
                  ${def.predict.options.map((o) => `<option value="${o.key}" ${st.predictOpt === o.key ? "selected" : ""}>Phương án ${o.key}</option>`).join("")}
                </select>
              </label>
              <label>
                <b>Tầng 2 — Lý do chọn:</b>
                <select id="subPredReason" class="select" style="margin-top:4px;">
                  <option value="">-- Chưa chọn --</option>
                  ${def.predict.reasons.map((r) => `<option value="${r.key}" ${st.predictReason === r.key ? "selected" : ""}>Lý do (${r.key})</option>`).join("")}
                </select>
              </label>
            </div>
            <div style="margin-top:8px;font-size:0.86rem;color:var(--muted);">
              Trạng thái chốt ở Bước 1: <b>${st.predictLocked ? "✓ Đã chốt dự đoán" : "Chưa bấm khóa chốt (vẫn có thể gửi)"}</b>
            </div>
          </div>

          <div class="room-sec-box">
            <h3>2. Kết quả gieo thật của tổ (Bước 2)</h3>
            <div class="room-form-row">
              <label for="subManualTrials"><b>Tổng số lần tổ đã gieo thật:</b></label>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <input type="number" id="subManualTrials" class="input mono" min="0" max="5000" value="${esc(draft.trials)}" style="max-width:120px;" />
                <button type="button" class="btn btn-sm" data-set-trials="30">30 lần</button>
                <button type="button" class="btn btn-sm" data-set-trials="60">60 lần</button>
              </div>
            </div>
            ${seriesInputsHtml}
          </div>

          <div class="room-sec-box">
            <h3>3. Kết quả mô phỏng 3D (tự lấy từ Bước 3)</h3>
            <p style="margin:0 0 6px;font-size:0.9rem;">
              Tổng số lần mô phỏng: <b class="mono">${st.simTotal.toLocaleString("vi-VN")}</b> lần
              ${stationId === "s4" ? ` · Chế độ: <b>${esc(st.mode4)}</b>` : ""}
              ${stationId === "s5" ? ` · Sĩ số lớp khảo sát: <b class="mono">n = ${def.sim.classSize}</b>` : ""}
            </p>
            <ul style="margin:0;padding-left:20px;font-size:0.88rem;">${simTrackedHtml}</ul>
            ${st.simTotal === 0 ? `<div class="notice notice-warn" style="margin-top:8px;">Tổ chưa chạy mô phỏng ở Bước 3 — vẫn có thể gửi trước phần Dự đoán/Gieo thật rồi quay lại cập nhật sau.</div>` : ""}
          </div>

          <div class="room-sec-box">
            <h3>4. Nhận xét đối chiếu (Bước 4) &amp; Tự tính lý thuyết</h3>
            <div style="font-size:0.86rem;margin-bottom:8px;">
              Trạng thái khóa lý thuyết: <b>${st.theoryUnlocked ? "🔓 Đã mở đối chiếu" : "🔒 Đang ẩn mặc định"}</b>
              ${st.studentCalcInput ? ` · Tổ tự tính: <b class="mono">${esc(st.studentCalcInput)}</b>` : ""}
            </div>
            <label style="display:block;margin-bottom:8px;font-size:0.88rem;">
              <b>Đối chiếu 1 (Trực giác ban đầu):</b>
              <textarea id="subRep1" class="textarea" style="min-height:54px;margin-top:3px;" placeholder="Nhận xét ngắn gọn...">${esc(st.report.layer1)}</textarea>
            </label>
            <label style="display:block;margin-bottom:8px;font-size:0.88rem;">
              <b>Đối chiếu 2 (Gieo thật):</b>
              <textarea id="subRep2" class="textarea" style="min-height:54px;margin-top:3px;" placeholder="Nhận xét sai lệch khi gieo thật...">${esc(st.report.layer2)}</textarea>
            </label>
            <label style="display:block;font-size:0.88rem;">
              <b>Đối chiếu 3 (Mô phỏng cỡ lớn):</b>
              <textarea id="subRep3" class="textarea" style="min-height:54px;margin-top:3px;" placeholder="Nhận xét xu hướng hội tụ khi mô phỏng...">${esc(st.report.layer3)}</textarea>
            </label>
          </div>
        </div>

        <div class="room-modal-foot">
          <span style="font-size:0.84rem;color:var(--muted);">
            ${snap.backendMode === "firebase" ? "🟢 Đồng bộ realtime lên Firestore (tự xếp hàng nếu mất mạng)" : "🟠 Lưu vào phòng Demo cục bộ trên trình duyệt này"}
          </span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn" id="btnCancelRoomModal">Hủy</button>
            <button class="btn btn-primary" id="btnConfirmSubmitGroup">✅ ${mySub ? "Cập nhật kết quả tổ" : "Gửi kết quả tổ"}</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const trialsInp = overlay.querySelector("#subManualTrials");
    const refreshFreqs = () => {
      const tr = Math.max(0, Math.min(5000, Math.floor(Number(trialsInp.value) || 0)));
      overlay.querySelectorAll(".sub-obs-inp").forEach((inp) => {
        const k = inp.dataset.okey;
        const badge = overlay.querySelector(`#subFreq_${k}`);
        if (!badge) return;
        if (tr > 0 && inp.value !== "") {
          const v = Math.max(0, Math.min(tr, Math.floor(Number(inp.value) || 0)));
          badge.textContent = "Tần suất: " + formatPct(v / tr, 1);
        } else {
          badge.textContent = "Tần suất: —";
        }
      });
    };

    trialsInp.oninput = refreshFreqs;
    overlay.querySelectorAll(".sub-obs-inp").forEach((inp) => (inp.oninput = refreshFreqs));
    overlay.querySelectorAll("[data-set-trials]").forEach((b) => {
      b.onclick = () => {
        trialsInp.value = b.dataset.setTrials;
        refreshFreqs();
      };
    });

    overlay.querySelector("#btnCloseRoomModal").onclick = closeModal;
    overlay.querySelector("#btnCancelRoomModal").onclick = closeModal;
    overlay.onclick = (e) => {
      if (e.target === overlay) closeModal();
    };

    overlay.querySelector("#btnConfirmSubmitGroup").onclick = async () => {
      const btn = overlay.querySelector("#btnConfirmSubmitGroup");
      const trials = Math.max(0, Math.min(5000, Math.floor(Number(trialsInp.value) || 0)));
      const observed = {};
      let hasObs = false;
      for (const s of def.manual.series) {
        const inp = overlay.querySelector(`#subObs_${s.key}`);
        const raw = inp ? inp.value.trim() : "";
        if (raw !== "") {
          const v = Math.floor(Number(raw));
          if (!Number.isFinite(v) || v < 0 || (trials > 0 && v > trials)) {
            toast(`Số lần quan sát "${s.label}" phải nằm trong khoảng 0 đến ${trials}!`);
            return;
          }
          observed[s.key] = v;
          hasObs = true;
        } else {
          observed[s.key] = 0;
        }
      }

      // Cập nhật ngược lại trạng thái local của trạm
      st.predictOpt = overlay.querySelector("#subPredOpt").value;
      st.predictReason = overlay.querySelector("#subPredReason").value;
      st.report.layer1 = overlay.querySelector("#subRep1").value;
      st.report.layer2 = overlay.querySelector("#subRep2").value;
      st.report.layer3 = overlay.querySelector("#subRep3").value;

      const finalTrials = hasObs ? trials : 0;
      uiState.groupManualDrafts[stationId] = {
        trials: finalTrials || trials,
        observed: Object.fromEntries(def.manual.series.map((s) => [s.key, hasObs ? observed[s.key] : ""])),
        isDemo: false
      };

      // Đồng bộ vào dòng tương ứng của tổ ở Bước 2 nếu tên tổ có số 1..9
      const gNum = getGroupNumberHint(snap.session.groupName);
      if (hasObs && gNum && st.manualGroups && st.manualGroups[gNum - 1]) {
        st.manualPerGroup = trials;
        def.manual.series.forEach((s) => (st.manualGroups[gNum - 1].vals[s.key] = observed[s.key]));
        st.manualIsDemo = false;
      }

      btn.disabled = true;
      btn.textContent = "Đang gửi...";
      try {
        const res = await global.PROB_ROOM.submitStation({
          stationId,
          prediction: {
            option: st.predictOpt,
            reason: st.predictReason,
            customReason: st.predictCustomReason,
            locked: st.predictLocked
          },
          manual: {
            trials: finalTrials,
            observed,
            isDemo: false
          },
          simulation: {
            total: st.simTotal,
            hits: st.simHits,
            snapshots: st.simSnapshots,
            mode4: st.mode4,
            classSize: stationId === "s5" ? def.sim.classSize : 0
          },
          reflection: {
            layer1: st.report.layer1,
            layer2: st.report.layer2,
            layer3: st.report.layer3,
            studentCalcInput: st.studentCalcInput,
            theoryUnlocked: st.theoryUnlocked
          }
        });

        closeModal();
        if (res.queuedOffline) {
          toast(`⏳ Mất mạng: đã lưu kết quả ${snap.session.groupName} vào hàng đợi offline (${res.pendingCount} chờ đồng bộ).`);
        } else {
          const rev = res.saved && res.saved.revision ? res.saved.revision : 1;
          toast(`✅ Đã ${rev > 1 ? "cập nhật" : "gửi"} kết quả ${snap.session.groupName} — ${def.short} (lần #${rev})!`);
        }
        if (global.PROB_APP) global.PROB_APP.rerender();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "✅ Gửi kết quả tổ";
        toast("Lỗi gửi kết quả: " + (err && err.message ? err.message : String(err)));
      }
    };
  }

  // ==================== MODAL CÀI ĐẶT FIREBASE CHO GIÁO VIÊN ====================
  function openFirebaseConfigModal() {
    closeModal();
    const snap = global.PROB_ROOM.getSnapshot();
    const currentText = snap.firebaseConfig ? JSON.stringify(snap.firebaseConfig, null, 2) : "";

    const overlay = document.createElement("div");
    overlay.id = "roomModalOverlay";
    overlay.className = "room-modal-ov";
    overlay.innerHTML = `
      <div class="room-modal" role="dialog" aria-modal="true" aria-label="Cài đặt kết nối Firebase Firestore">
        <div class="room-modal-head">
          <div>
            <h2 style="margin:0;font-size:1.18rem;">🔥 Cài đặt kết nối Firebase Firestore</h2>
            <p style="margin:3px 0 0;font-size:0.86rem;color:var(--muted);">
              Trạng thái hiện tại: <b>${
                snap.backendMode === "firebase"
                  ? `🟢 Đã kết nối Project "${esc(snap.firebaseConfig.projectId)}"`
                  : "🟠 Chế độ Offline / Demo cục bộ (chưa cấu hình Firebase thật)"
              }</b>
            </p>
          </div>
          <button class="btn btn-sm" id="btnCloseFbModal" aria-label="Đóng">✕</button>
        </div>

        <div class="room-modal-body">
          <div class="notice notice-info" style="margin-top:0;">
            <b>Hướng dẫn nhanh cho giáo viên:</b><br/>
            1. Tạo Firebase Project miễn phí (gói Spark) tại Firebase Console, bật <b>Authentication</b> (Google / Email-Password cho GV + <b>Anonymous</b> cho tổ học sinh) và tạo <b>Firestore Database</b> (Production mode).<br/>
            2. Xuất bản tệp <code>firestore.rules</code> đi kèm trong thư mục ứng dụng.<br/>
            3. Copy đoạn <code>const firebaseConfig = { ... };</code> từ <i>Project settings → Web app</i> rồi dán vào ô dưới (hoặc điền vào tệp <code>js/firebase-config.js</code>).
          </div>

          <label style="display:block;margin-top:12px;">
            <b>Dán đoạn cấu hình <code>firebaseConfig</code> (JSON hoặc JS):</b>
            <textarea id="fbConfigInput" class="textarea mono" style="min-height:150px;margin-top:6px;font-size:0.85rem;" placeholder='{
  "apiKey": "AIzaSy...",
  "authDomain": "ten-project.firebaseapp.com",
  "projectId": "ten-project",
  "storageBucket": "ten-project.firebasestorage.app",
  "messagingSenderId": "1234567890",
  "appId": "1:1234567890:web:abcdef..."
}'>${esc(currentText)}</textarea>
          </label>
          <div id="fbConfigMsg" style="margin-top:8px;font-size:0.88rem;"></div>
        </div>

        <div class="room-modal-foot">
          <button class="btn btn-sm" id="btnResetOfflineDemo">↺ Dùng chế độ Offline / Demo</button>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn" id="btnCancelFbModal">Đóng</button>
            <button class="btn btn-primary" id="btnSaveFbConfig">💾 Lưu &amp; Kết nối Firebase</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    overlay.querySelector("#btnCloseFbModal").onclick = closeModal;
    overlay.querySelector("#btnCancelFbModal").onclick = closeModal;
    overlay.onclick = (e) => { if (e.target === overlay) closeModal(); };

    overlay.querySelector("#btnSaveFbConfig").onclick = async () => {
      const raw = overlay.querySelector("#fbConfigInput").value;
      const msgEl = overlay.querySelector("#fbConfigMsg");
      try {
        msgEl.innerHTML = `<span style="color:var(--primary);">Đang kiểm tra và kết nối Firebase...</span>`;
        const next = await global.PROB_ROOM.configureFirebase(raw);
        if (next.firebaseStatus === "connected") {
          toast(`🟢 Đã kết nối Firebase Project "${next.firebaseConfig.projectId}"!`);
          closeModal();
          global.PROB_APP && global.PROB_APP.rerender();
        } else {
          msgEl.innerHTML = `<span style="color:var(--amber);">⚠️ Đã lưu cấu hình nhưng chưa kết nối được (${esc(next.firebaseError || "kiểm tra Internet")}). App tạm giữ chế độ ngoại tuyến.</span>`;
        }
      } catch (err) {
        msgEl.innerHTML = `<span style="color:var(--rose);">✗ ${esc(err && err.message ? err.message : String(err))}</span>`;
      }
    };

    overlay.querySelector("#btnResetOfflineDemo").onclick = async () => {
      await global.PROB_ROOM.resetToOfflineDemo();
      toast("Đã chuyển về chế độ Offline / Demo cục bộ.");
      closeModal();
      global.PROB_APP && global.PROB_APP.rerender();
    };
  }

  // ==================== RENDER TAB PHÒNG HỌC CHÍNH ====================
  function renderRoomTab(mount) {
    const snap = global.PROB_ROOM.getSnapshot();
    updateTopbarBadge(snap);

    if (!snap.isInRoom) {
      renderRoomLobby(mount, snap);
      return;
    }

    if (snap.session.role === "teacher" || snap.session.role === "observer") {
      renderTeacherOrObserverDashboard(mount, snap);
    } else {
      renderStudentRoomView(mount, snap);
    }
  }

  // -------------------- 1. SẢNH VÀO / TẠO PHÒNG (3 VAI TRÒ) --------------------
  function renderRoomLobby(mount, snap) {
    const isFb = snap.backendMode === "firebase" && snap.firebaseStatus === "connected";
    const statusBanner = isFb
      ? `<div class="notice notice-ok" style="margin-top:0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
           <div><b>🟢 Đang kết nối Firebase Firestore</b> · Project: <b class="mono">${esc(snap.firebaseConfig.projectId)}</b> · Dữ liệu lớp học đồng bộ realtime giữa nhiều thiết bị.</div>
           <button class="btn btn-sm" id="btnOpenFbConfig">⚙️ Cấu hình Firebase</button>
         </div>`
      : `<div class="notice notice-warn" style="margin-top:0;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
           <div>
             <b>🟠 Chế độ Offline / Demo cục bộ — Chưa đồng bộ Firebase thật</b>
             ${snap.firebaseError ? `<br/><small>Lý do: ${esc(snap.firebaseError)}</small>` : ""}
             <br/><small>Toàn bộ 5 trạm thí nghiệm vẫn chạy offline 100%. Bạn có thể tạo phòng <b>Demo cục bộ</b> và mở thêm tab trình duyệt để thử nghiệm realtime nhiều tổ ngay trên máy này, hoặc dán <code>firebaseConfig</code> để kết nối Firebase thật.</small>
           </div>
           <button class="btn btn-sm btn-primary" id="btnOpenFbConfig">🔥 Cài đặt Firebase thật</button>
         </div>`;

    const previewRoom = uiState.joinPreviewRoom;
    const groupButtonsHtml = previewRoom
      ? `<div style="margin-top:10px;">
           <div class="notice notice-ok" style="margin:0 0 10px;">
             ✓ Đã tìm thấy phòng: <b>${esc(previewRoom.className)}</b> — ${esc(previewRoom.roomTitle)}
           </div>
           <p style="margin:0 0 6px;font-weight:700;font-size:0.9rem;">Chọn tên tổ của em:</p>
           <div class="group-chip-grid">
             ${(previewRoom.groups || []).map((g) => `<button type="button" class="group-chip${uiState.joinSelectedGroup === g ? " active" : ""}" data-pick-group="${esc(g)}">${esc(g)}</button>`).join("")}
           </div>
           ${
             previewRoom.allowCustomGroup
               ? `<label style="display:block;margin-top:10px;font-size:0.88rem;">
                    Hoặc nhập tên tổ/nhóm khác:
                    <input id="inpCustomGroupName" class="input" style="margin-top:4px;" value="${esc(uiState.joinCustomGroup)}" placeholder="Ví dụ: Tổ 10 hoặc Nhóm A..." maxlength="60" />
                  </label>`
               : ""
           }
         </div>`
      : `<label style="display:block;margin-top:10px;font-size:0.88rem;">
           <b>Tên tổ / nhóm</b> (có thể nhập trực tiếp hoặc bấm “Kiểm tra mã” để chọn sẵn):
           <input id="inpCustomGroupName" class="input" style="margin-top:4px;" value="${esc(uiState.joinCustomGroup || uiState.joinSelectedGroup || "Tổ 1")}" placeholder="Ví dụ: Tổ 1, Tổ 2..." maxlength="60" />
         </label>`;

    const teacherNeedAuth = isFb && (!snap.teacherUser || snap.teacherUser.isAnonymous);
    const teacherSectionHtml = teacherNeedAuth
      ? `
        <div class="notice notice-info" style="margin-top:0;">
          Trên Firebase thật, Giáo viên cần đăng nhập tài khoản Google hoặc Email/Mật khẩu để tạo phòng và giữ toàn quyền quản trị lớp học.
        </div>
        <div style="margin-top:12px;display:flex;flex-direction:column;gap:10px;">
          <button class="btn btn-primary" id="btnSignInGoogle">🔐 Đăng nhập Giáo viên bằng Google</button>
          <div style="border-top:1px solid var(--border);padding-top:10px;">
            <label style="display:block;font-size:0.86rem;margin-bottom:6px;"><b>Hoặc Email giáo viên:</b>
              <input type="email" id="inpTeacherEmail" class="input" placeholder="giaovien@truong.edu.vn" style="margin-top:3px;" />
            </label>
            <label style="display:block;font-size:0.86rem;margin-bottom:8px;"><b>Mật khẩu:</b>
              <input type="password" id="inpTeacherPass" class="input" placeholder="••••••••" style="margin-top:3px;" />
            </label>
            <button class="btn btn-teal" id="btnSignInEmail" style="width:100%;">Đăng nhập Email / Mật khẩu</button>
          </div>
        </div>
      `
      : `
        ${
          isFb && snap.teacherUser
            ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;font-size:0.85rem;">
                 <span class="badge badge-green">✓ GV: ${esc(snap.teacherUser.displayName || snap.teacherUser.email)}</span>
                 <button class="btn btn-sm" id="btnSignOutTeacher">Đăng xuất</button>
               </div>`
            : `<div style="margin-bottom:10px;"><span class="badge badge-amber">Chế độ Demo cục bộ — không cần đăng nhập</span></div>`
        }
        <label style="display:block;font-size:0.87rem;margin-bottom:8px;">
          <b>Tên lớp:</b>
          <input id="inpCreateClass" class="input" value="${esc(uiState.createClassName)}" placeholder="Ví dụ: 10A1" maxlength="60" style="margin-top:3px;" />
        </label>
        <label style="display:block;font-size:0.87rem;margin-bottom:8px;">
          <b>Tên phòng / Tiết học:</b>
          <input id="inpCreateTitle" class="input" value="${esc(uiState.createRoomTitle)}" placeholder="Ví dụ: Tiết 2 — Khảo sát xác suất" maxlength="120" style="margin-top:3px;" />
        </label>
        <label style="display:block;font-size:0.87rem;margin-bottom:8px;">
          <b>Danh sách tổ (ngăn cách bằng dấu phẩy):</b>
          <input id="inpCreateGroups" class="input" value="${esc(uiState.createGroupsText)}" style="margin-top:3px;" />
        </label>
        <div class="grid-2-eq" style="gap:8px;margin-bottom:8px;">
          <label style="font-size:0.85rem;">
            <b>Số lần gieo/tổ mặc định:</b>
            <input type="number" id="inpCreateTrials" class="input mono" min="10" max="200" value="${esc(uiState.createManualTrials)}" style="margin-top:3px;" />
          </label>
          <div style="display:flex;flex-direction:column;justify-content:center;gap:5px;font-size:0.84rem;">
            <label><input type="checkbox" id="chkAllowCustomGroup" ${uiState.createAllowCustomGroup ? "checked" : ""} /> Cho phép nhập tên tổ khác</label>
            <label><input type="checkbox" id="chkShareSummary" ${uiState.createShareSummary ? "checked" : ""} /> Cho tổ HS xem tổng hợp lớp</label>
          </div>
        </div>
        <button class="btn btn-primary" id="btnCreateRoom" style="width:100%;">➕ Tạo phòng học &amp; Lấy mã tham gia</button>

        ${
          snap.teacherRooms && snap.teacherRooms.length > 0
            ? `<div style="margin-top:12px;border-top:1px solid var(--border);padding-top:10px;">
                 <b style="font-size:0.86rem;">Phòng đã tạo (${snap.teacherRooms.length}):</b>
                 <div style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
                   ${snap.teacherRooms
                     .slice(0, 6)
                     .map(
                       (r) => `
                     <button type="button" class="btn btn-sm" data-open-room="${esc(r.roomId)}" style="justify-content:space-between;width:100%;">
                       <span><b>${esc(r.className)}</b> · ${esc(r.roomTitle.slice(0, 28))}</span>
                       <span class="badge badge-blue mono">${esc(r.roomCode)}</span>
                     </button>`
                     )
                     .join("")}
                 </div>
               </div>`
            : ""
        }
      `;

    mount.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h1 class="card-title" style="font-size:1.3rem;">🏫 Phòng học Xác suất trực tuyến &amp; Thu thập kết quả theo tổ</h1>
            <p class="card-sub">Phân quyền rõ ràng cho 3 vai trò: <b>Tổ học sinh</b> (vào bằng mã phòng + tên tổ, không thu PII), <b>Giáo viên chủ phòng</b> (tạo phòng, xem realtime, xuất CSV) và <b>Tổ giáo viên dự giờ</b> (chỉ đọc).</p>
          </div>
        </div>
        ${statusBanner}
      </div>

      <div class="room-role-grid">
        <!-- VAI 1: TỔ HỌC SINH -->
        <div class="card room-role-card">
          <div class="room-role-tag badge-teal">Vai trò 1 · Học sinh theo tổ</div>
          <h2 class="card-title" style="margin-top:8px;">👥 Tham gia phòng bằng Mã phòng</h2>
          <p class="card-sub">Không cần tài khoản, không nhập mật khẩu hay thông tin cá nhân học sinh.</p>
          <div style="display:flex;gap:8px;margin-top:12px;">
            <input id="inpJoinCode" class="input mono" value="${esc(uiState.joinCodeInput)}" placeholder="Mã 6 ký tự (VD: AB12CD)" maxlength="8" style="flex:1;min-width:0;text-transform:uppercase;font-weight:800;letter-spacing:0.06em;" />
            <button type="button" class="btn btn-sm" id="btnCheckRoomCode" style="white-space:nowrap;flex-shrink:0;">Kiểm tra</button>
          </div>
          ${groupButtonsHtml}
          <button class="btn btn-teal" id="btnJoinAsGroup" style="width:100%;margin-top:12px;">🚀 Vào phòng với tư cách Tổ học sinh</button>
        </div>

        <!-- VAI 2: GIÁO VIÊN CHỦ PHÒNG -->
        <div class="card room-role-card">
          <div class="room-role-tag badge-blue">Vai trò 2 · Giáo viên chủ phòng</div>
          <h2 class="card-title" style="margin-top:8px;">👨‍🏫 Tạo phòng &amp; Quản lý lớp học</h2>
          <p class="card-sub" style="margin-bottom:10px;">Tạo mã tham gia cho các tổ, xem tổng hợp realtime và xuất báo cáo CSV.</p>
          ${teacherSectionHtml}
        </div>

        <!-- VAI 3: TỔ GIÁO VIÊN DỰ GIỜ -->
        <div class="card room-role-card">
          <div class="room-role-tag badge-amber">Vai trò 3 · Tổ giáo viên dự giờ</div>
          <h2 class="card-title" style="margin-top:8px;">👀 Xem tổng hợp realtime (Chỉ đọc)</h2>
          <p class="card-sub">Dành cho đồng nghiệp Tổ Toán dự giờ: xem toàn bộ số liệu từng tổ và tổng hợp cả lớp theo thời gian thực, <b>không thể sửa hoặc xóa</b> bài của tổ học sinh.</p>
          <label style="display:block;margin-top:12px;font-size:0.88rem;">
            <b>Mã dự giờ riêng của phòng (do GV đứng lớp cấp):</b>
            <input id="inpObserverCode" class="input mono" value="${esc(uiState.observerCodeInput)}" placeholder="Nhập mã dự giờ 6 ký tự" maxlength="8" style="margin-top:4px;text-transform:uppercase;font-weight:800;letter-spacing:0.08em;" />
          </label>
          <label style="display:block;margin-top:10px;font-size:0.88rem;">
            <b>Tên hiển thị (không bắt buộc):</b>
            <input id="inpObserverLabel" class="input" value="${esc(uiState.observerLabelInput)}" placeholder="Tổ Toán dự giờ" maxlength="60" style="margin-top:4px;" />
          </label>
          <button class="btn btn-amber" id="btnJoinAsObserver" style="width:100%;margin-top:14px;">👀 Vào chế độ Dự giờ (Chỉ đọc)</button>
        </div>
      </div>
    `;

    // Bind events Lobby
    const btnFbCfg = mount.querySelector("#btnOpenFbConfig");
    if (btnFbCfg) btnFbCfg.onclick = openFirebaseConfigModal;

    const inpJoinCode = mount.querySelector("#inpJoinCode");
    if (inpJoinCode) {
      inpJoinCode.oninput = () => {
        uiState.joinCodeInput = global.PROB_ROOM.normalizeCode(inpJoinCode.value);
        inpJoinCode.value = uiState.joinCodeInput;
      };
    }

    const inpCustomGroup = mount.querySelector("#inpCustomGroupName");
    if (inpCustomGroup) {
      inpCustomGroup.oninput = () => {
        uiState.joinCustomGroup = inpCustomGroup.value;
        if (inpCustomGroup.value.trim()) uiState.joinSelectedGroup = "";
      };
    }

    mount.querySelectorAll("[data-pick-group]").forEach((b) => {
      b.onclick = () => {
        uiState.joinSelectedGroup = b.dataset.pickGroup;
        uiState.joinCustomGroup = "";
        renderRoomTab(mount);
      };
    });

    const btnCheck = mount.querySelector("#btnCheckRoomCode");
    if (btnCheck) {
      btnCheck.onclick = async () => {
        const code = global.PROB_ROOM.normalizeCode(inpJoinCode.value);
        uiState.joinCodeInput = code;
        try {
          const room = await global.PROB_ROOM.previewRoomByCode(code, false);
          uiState.joinPreviewRoom = room;
          if (!uiState.joinSelectedGroup && room.groups && room.groups.length) {
            uiState.joinSelectedGroup = room.groups[0];
          }
          toast(`✓ Tìm thấy phòng lớp ${room.className}!`);
          renderRoomTab(mount);
        } catch (err) {
          uiState.joinPreviewRoom = null;
          toast(err && err.message ? err.message : String(err));
          renderRoomTab(mount);
        }
      };
    }

    const btnJoinGroup = mount.querySelector("#btnJoinAsGroup");
    if (btnJoinGroup) {
      btnJoinGroup.onclick = async () => {
        const code = global.PROB_ROOM.normalizeCode(inpJoinCode.value);
        const gName = (uiState.joinCustomGroup || "").trim() || (uiState.joinSelectedGroup || "").trim() || (inpCustomGroup ? inpCustomGroup.value.trim() : "");
        if (!code || code.length < 6) {
          toast("Vui lòng nhập đủ mã phòng 6 ký tự do giáo viên cung cấp.");
          return;
        }
        if (!gName) {
          toast("Vui lòng chọn hoặc nhập tên tổ/nhóm.");
          return;
        }
        btnJoinGroup.disabled = true;
        try {
          const res = await global.PROB_ROOM.joinAsGroup(code, gName);
          uiState.joinPreviewRoom = null;
          toast(`✅ Đã vào phòng lớp ${res.room.className} với tư cách ${res.groupName}!`);
          global.PROB_APP && global.PROB_APP.rerender();
        } catch (err) {
          btnJoinGroup.disabled = false;
          toast(err && err.message ? err.message : String(err));
        }
      };
    }

    // Teacher Auth / Create
    const btnGoogle = mount.querySelector("#btnSignInGoogle");
    if (btnGoogle) {
      btnGoogle.onclick = async () => {
        try {
          await global.PROB_ROOM.signInTeacherGoogle();
          toast("✅ Đăng nhập Giáo viên thành công!");
          renderRoomTab(mount);
        } catch (err) {
          toast("Lỗi đăng nhập Google: " + (err && err.message ? err.message : String(err)));
        }
      };
    }

    const btnEmail = mount.querySelector("#btnSignInEmail");
    if (btnEmail) {
      btnEmail.onclick = async () => {
        const em = (mount.querySelector("#inpTeacherEmail").value || "").trim();
        const pw = mount.querySelector("#inpTeacherPass").value || "";
        if (!em || !pw) { toast("Vui lòng nhập email và mật khẩu giáo viên."); return; }
        try {
          await global.PROB_ROOM.signInTeacherEmail(em, pw);
          toast("✅ Đăng nhập Giáo viên thành công!");
          renderRoomTab(mount);
        } catch (err) {
          toast("Lỗi đăng nhập: " + (err && err.message ? err.message : String(err)));
        }
      };
    }

    const btnSignOut = mount.querySelector("#btnSignOutTeacher");
    if (btnSignOut) {
      btnSignOut.onclick = async () => {
        await global.PROB_ROOM.signOutTeacher();
        toast("Đã đăng xuất tài khoản Giáo viên.");
        renderRoomTab(mount);
      };
    }

    const btnCreate = mount.querySelector("#btnCreateRoom");
    if (btnCreate) {
      btnCreate.onclick = async () => {
        uiState.createClassName = (mount.querySelector("#inpCreateClass").value || "10A1").trim();
        uiState.createRoomTitle = (mount.querySelector("#inpCreateTitle").value || "Phòng thí nghiệm xác suất 10").trim();
        uiState.createGroupsText = mount.querySelector("#inpCreateGroups").value || "";
        uiState.createManualTrials = Number(mount.querySelector("#inpCreateTrials").value) || 60;
        uiState.createAllowCustomGroup = mount.querySelector("#chkAllowCustomGroup").checked;
        uiState.createShareSummary = mount.querySelector("#chkShareSummary").checked;

        const groups = uiState.createGroupsText
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);

        btnCreate.disabled = true;
        try {
          const room = await global.PROB_ROOM.createRoom({
            className: uiState.createClassName,
            roomTitle: uiState.createRoomTitle,
            teacherName: uiState.createTeacherName,
            groups: groups.length ? groups : global.PROB_ROOM.DEFAULT_GROUPS,
            defaultManualTrials: uiState.createManualTrials,
            allowCustomGroup: uiState.createAllowCustomGroup,
            shareClassSummary: uiState.createShareSummary
          });
          toast(`✅ Đã tạo phòng lớp ${room.className} — Mã tổ HS: ${room.roomCode}!`);
          global.PROB_APP && global.PROB_APP.rerender();
        } catch (err) {
          btnCreate.disabled = false;
          toast("Lỗi tạo phòng: " + (err && err.message ? err.message : String(err)));
        }
      };
    }

    mount.querySelectorAll("[data-open-room]").forEach((b) => {
      b.onclick = async () => {
        try {
          await global.PROB_ROOM.selectTeacherRoom(b.dataset.openRoom);
          global.PROB_APP && global.PROB_APP.rerender();
        } catch (err) {
          toast(err && err.message ? err.message : String(err));
        }
      };
    });

    // Observer Join
    const inpObsCode = mount.querySelector("#inpObserverCode");
    if (inpObsCode) {
      inpObsCode.oninput = () => {
        uiState.observerCodeInput = global.PROB_ROOM.normalizeCode(inpObsCode.value);
        inpObsCode.value = uiState.observerCodeInput;
      };
    }
    const inpObsLbl = mount.querySelector("#inpObserverLabel");
    if (inpObsLbl) {
      inpObsLbl.oninput = () => { uiState.observerLabelInput = inpObsLbl.value; };
    }
    const btnJoinObs = mount.querySelector("#btnJoinAsObserver");
    if (btnJoinObs) {
      btnJoinObs.onclick = async () => {
        const code = global.PROB_ROOM.normalizeCode(inpObsCode.value);
        if (!code || code.length < 6) {
          toast("Vui lòng nhập đủ mã dự giờ 6 ký tự do giáo viên đứng lớp cấp.");
          return;
        }
        btnJoinObs.disabled = true;
        try {
          const res = await global.PROB_ROOM.joinAsObserver(code, uiState.observerLabelInput);
          toast(`👀 Đã vào dự giờ (Chỉ đọc) lớp ${res.room.className}!`);
          global.PROB_APP && global.PROB_APP.rerender();
        } catch (err) {
          btnJoinObs.disabled = false;
          toast(err && err.message ? err.message : String(err));
        }
      };
    }
  }

  // -------------------- 2. DASHBOARD GIÁO VIÊN & TỔ GV DỰ GIỜ --------------------
  function renderTeacherOrObserverDashboard(mount, snap) {
    const isTeacher = snap.session.role === "teacher";
    const isObserver = snap.session.role === "observer";
    const room = snap.room;
    const { STATIONS, formatPct } = global.PROB_LAB;

    const stationFilter = uiState.stationFilter || "s1";
    const searchKey = (uiState.groupSearch || "").trim().toLowerCase();

    const filteredSubs = snap.submissions
      .filter((s) => (stationFilter === "all" ? true : s.stationId === stationFilter))
      .filter((s) => (!searchKey ? true : String(s.groupName || "").toLowerCase().includes(searchKey)))
      .slice()
      .sort((a, b) => {
        if (a.stationId !== b.stationId) return a.stationId.localeCompare(b.stationId);
        return String(a.groupName || "").localeCompare(String(b.groupName || ""), "vi", { numeric: true });
      });

    // ---- Danh sách tổ đã vào phòng (chỉ GV chủ phòng) + tiến độ 5 trạm của từng tổ ----
    let membersHtml = "";
    if (isTeacher) {
      const toMs = (t) => {
        if (!t) return 0;
        if (typeof t === "object" && typeof t.seconds === "number") return t.seconds * 1000;
        const d = new Date(t);
        return Number.isNaN(d.getTime()) ? 0 : d.getTime();
      };
      const byKey = new Map();
      (snap.members || [])
        .filter((m) => m.role === "group" && m.groupKey)
        .forEach((m) => {
          const cur = byKey.get(m.groupKey) || { groupKey: m.groupKey, groupName: m.groupName, devices: 0, joinedMs: 0, lastMs: 0 };
          cur.devices++;
          const j = toMs(m.joinedAt);
          if (j && (!cur.joinedMs || j < cur.joinedMs)) cur.joinedMs = j;
          cur.lastMs = Math.max(cur.lastMs, toMs(m.updatedAt), j);
          byKey.set(m.groupKey, cur);
        });
      // Tổ đã có bài nhưng chưa thấy trong members (dữ liệu cũ) vẫn liệt kê
      snap.submissions.forEach((s) => {
        if (!s.groupKey) return;
        const cur = byKey.get(s.groupKey) || { groupKey: s.groupKey, groupName: s.groupName, devices: 0, joinedMs: 0, lastMs: 0 };
        cur.lastMs = Math.max(cur.lastMs, toMs(s.updatedAt) || toMs(s.clientUpdatedIso));
        byKey.set(s.groupKey, cur);
      });
      const observers = (snap.members || []).filter((m) => m.role === "observer");
      const groupsJoined = Array.from(byKey.values()).sort((a, b) =>
        String(a.groupName || "").localeCompare(String(b.groupName || ""), "vi", { numeric: true })
      );
      const rowsJoined = groupsJoined.length
        ? groupsJoined
            .map((g) => {
              const mine = snap.submissions.filter((s) => s.groupKey === g.groupKey);
              const chips = global.PROB_ROOM.VALID_STATIONS.map((sid) => {
                const sub = mine.find((s) => s.stationId === sid);
                return sub
                  ? `<span class="badge badge-green" title="${esc(STATIONS[sid].short)} — v${sub.revision || 1}">${sid.toUpperCase()} ✓</span>`
                  : `<span class="badge" style="opacity:.55;" title="${esc(STATIONS[sid].short)} — chưa gửi">${sid.toUpperCase()}</span>`;
              }).join(" ");
              return `
                <tr>
                  <td class="left"><b>${esc(g.groupName)}</b>${g.devices > 1 ? ` <small style="color:var(--muted);">(${g.devices} máy)</small>` : ""}</td>
                  <td class="mono">${g.joinedMs ? global.PROB_ROOM.formatTimeVN(new Date(g.joinedMs).toISOString()) : "—"}</td>
                  <td>${chips}</td>
                  <td class="mono"><b>${mine.length}</b>/5</td>
                  <td class="mono">${g.lastMs ? global.PROB_ROOM.formatTimeVN(new Date(g.lastMs).toISOString()) : "—"}</td>
                </tr>`;
            })
            .join("")
        : `<tr><td colspan="5" style="padding:16px;color:var(--muted);">Chưa có tổ nào vào phòng. Đưa mã <b class="mono">${esc(room.roomCode)}</b> (hoặc link mời) cho các tổ học sinh.</td></tr>`;
      membersHtml = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">👥 Các tổ đã vào phòng (${groupsJoined.length}${observers.length ? ` · ${observers.length} người dự giờ` : ""})</h2>
              <p class="card-sub">Cập nhật trực tiếp. Tổ vào phòng là hiện ở đây; kết quả từng trạm chỉ có khi tổ bấm <b>📤 Gửi kết quả tổ</b> ở trạm đó.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="left">Tổ / Nhóm</th>
                  <th>Vào phòng lúc</th>
                  <th>Đã gửi theo trạm</th>
                  <th>Số trạm</th>
                  <th>Hoạt động gần nhất</th>
                </tr>
              </thead>
              <tbody>${rowsJoined}</tbody>
            </table>
          </div>
        </div>`;
    }

    const syncErrorHtml = snap.firebaseError && snap.backendMode === "firebase"
      ? `<div class="notice notice-warn" style="margin-top:10px;">⚠️ <b>Lỗi đồng bộ Firebase:</b> ${esc(snap.firebaseError)}</div>`
      : "";

    const aggForSingle = stationFilter !== "all"
      ? global.PROB_ROOM.computeClassAggregation(snap.submissions, stationFilter, room)
      : null;

    const roomSelectHtml = isTeacher && snap.teacherRooms && snap.teacherRooms.length > 1
      ? `<label style="display:inline-flex;align-items:center;gap:6px;font-size:0.86rem;">
           <b>Phòng/Lớp:</b>
           <select id="selTeacherRoom" class="select" style="width:auto;padding:5px 10px;">
             ${snap.teacherRooms.map((r) => `<option value="${esc(r.roomId)}" ${r.roomId === room.roomId ? "selected" : ""}>${esc(r.className)} (${esc(r.roomCode)})</option>`).join("")}
           </select>
         </label>`
      : "";

    const codesStripHtml = isTeacher
      ? `
        <div class="room-codes-strip">
          <div class="room-code-card">
            <span class="room-code-lbl">Mã phòng cho Tổ học sinh</span>
            <span class="room-code-val mono">${esc(room.roomCode)}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-sm" id="btnCopyRoomCode">📋 Copy mã</button>
              <button class="btn btn-sm btn-teal" id="btnCopyRoomLink">🔗 Copy link mời Tổ</button>
            </div>
          </div>
          <div class="room-code-card observer">
            <span class="room-code-lbl">Mã Tổ GV dự giờ (Chỉ đọc)</span>
            <span class="room-code-val mono">${esc(room.observerCode)}</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button class="btn btn-sm" id="btnCopyObsCode">📋 Copy mã</button>
              <button class="btn btn-sm btn-amber" id="btnCopyObsLink">👀 Copy link dự giờ</button>
            </div>
          </div>
        </div>
      `
      : `
        <div class="notice notice-info" style="margin-top:0;">
          <b>👀 CHẾ ĐỘ TỔ GIÁO VIÊN DỰ GIỜ (CHỈ ĐỌC)</b> — Bạn đang theo dõi realtime lớp <b>${esc(room.className)}</b> (${esc(room.roomTitle)}). Quyền sửa cấu hình phòng và sửa/xóa bài tổ học sinh được khóa chặt ở cả giao diện lẫn Firestore Rules.
        </div>
      `;

    // Khối tổng hợp lớp
    let summaryHtml = "";
    if (aggForSingle) {
      const def = STATIONS[stationFilter];
      const mainMan = def.manual.series[0];
      const mainSim = def.sim.tracked[0];
      const manF = aggForSingle.manual.freqs[mainMan.key];
      const simF = aggForSingle.simulation.freqs[mainSim.key];

      const voteBarsHtml = def.predict.options
        .map((o) => {
          const c = aggForSingle.prediction.voteCounts[o.key] || 0;
          const pct = aggForSingle.prediction.total > 0 ? (c / aggForSingle.prediction.total) * 100 : 0;
          return `
            <div class="vote-bar-row" style="grid-template-columns:112px 54px 1fr 66px;">
              <b style="white-space:nowrap;">Phương án ${o.key}</b>
              <span class="mono" style="text-align:center;font-weight:800;white-space:nowrap;">${c} tổ</span>
              <div class="vote-track"><div class="vote-fill" style="width:${pct.toFixed(1)}%"></div></div>
              <span class="mono" style="font-weight:800;">${pct.toFixed(1).replace(".", ",")}%</span>
            </div>`;
        })
        .join("");

      summaryHtml = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📊 Tổng hợp cả lớp ${esc(room.className)} — ${esc(def.short)}</h2>
              <p class="card-sub">Tự động gộp theo thời gian thực từ các tổ đã nộp (${aggForSingle.submittedCount}/${aggForSingle.expectedGroups} tổ).</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <label style="font-size:0.86rem;font-weight:700;cursor:pointer;">
                <input type="checkbox" id="chkShowTheoryDash" ${uiState.showTheoryInDashboard ? "checked" : ""} /> Hiện vạch lý thuyết${uiState.showTheoryInDashboard ? ` (${formatPct(mainMan.exact, 1)})` : ""}
              </label>
              ${
                isTeacher && aggForSingle.manual.groupCount > 0
                  ? `<button class="btn btn-sm btn-teal" id="btnDashApplyStep2">📋 Nạp vào Bước 1 &amp; Bước 2</button>`
                  : ""
              }
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi">
              <div class="kpi-lbl">Tổ đã nộp bài</div>
              <div class="kpi-val">${aggForSingle.submittedCount} / ${aggForSingle.expectedGroups}</div>
              <div class="kpi-sub">Đã chốt dự đoán: ${aggForSingle.prediction.lockedCount} · Có nhận xét: ${aggForSingle.reflectionCount}</div>
            </div>
            <div class="kpi">
              <div class="kpi-lbl">Gieo thật gộp cả lớp (${esc(mainMan.label.replace("Số lần ", ""))})</div>
              <div class="kpi-val" style="color:${mainMan.color};">${manF !== null ? formatPct(manF, 2) : "—"}</div>
              <div class="kpi-sub">${aggForSingle.manual.totalTrials > 0 ? `${aggForSingle.manual.totals[mainMan.key]} / ${aggForSingle.manual.totalTrials} lần (${aggForSingle.manual.groupCount} tổ)` : "Chưa có số liệu gieo thật"}</div>
            </div>
            <div class="kpi">
              <div class="kpi-lbl">Mô phỏng gộp cả lớp</div>
              <div class="kpi-val" style="color:var(--teal);">${simF !== null ? formatPct(simF, 2) : "—"}</div>
              <div class="kpi-sub">${aggForSingle.simulation.totalTrials > 0 ? `${aggForSingle.simulation.totals[mainSim.key].toLocaleString("vi-VN")} / ${aggForSingle.simulation.totalTrials.toLocaleString("vi-VN")} lần (${aggForSingle.simulation.groupCount} tổ)` : "Chưa có tổ mô phỏng"}</div>
            </div>
            <div class="kpi">
              <div class="kpi-lbl">Trạng thái lý thuyết</div>
              <div class="kpi-val">${uiState.showTheoryInDashboard ? formatPct(mainMan.exact, 2) : "🔒 Đang ẩn"}</div>
              <div class="kpi-sub">Số tổ đã mở đối chiếu: ${aggForSingle.theoryUnlockedCount}/${aggForSingle.submittedCount}</div>
            </div>
          </div>

          <div class="grid-2-eq">
            <div>
              <h3 style="margin:0 0 8px;font-size:0.98rem;">Phân bố Dự đoán Tầng 1 của các tổ</h3>
              ${voteBarsHtml}
            </div>
            <div class="chart-box">
              <div class="chart-title">
                <span>Đường tần suất gieo thật cộng dồn qua các tổ</span>
                <span class="badge ${uiState.showTheoryInDashboard ? "badge-green" : "badge-amber"}">${uiState.showTheoryInDashboard ? "Có vạch lý thuyết" : "Ẩn lý thuyết"}</span>
              </div>
              <canvas id="roomAggLineCanvas" class="chart-canvas" style="height:210px;"></canvas>
            </div>
          </div>
        </div>
      `;
    } else {
      // Tổng hợp cả 5 trạm
      const rows5 = global.PROB_ROOM.VALID_STATIONS.map((sid) => {
        const def = STATIONS[sid];
        const a = global.PROB_ROOM.computeClassAggregation(snap.submissions, sid, room);
        const m0 = def.manual.series[0];
        const s0 = def.sim.tracked[0];
        const vTxt = Object.entries(a.prediction.voteCounts).map(([k, v]) => `${k}:${v}`).join(" · ");
        return `
          <tr>
            <td class="left"><b>${esc(def.short)}</b></td>
            <td class="mono"><b>${a.submittedCount}</b> / ${a.expectedGroups}</td>
            <td class="mono">${vTxt}</td>
            <td class="mono">${a.manual.totalTrials > 0 ? `${formatPct(a.manual.freqs[m0.key], 2)} (${a.manual.totalTrials} lần)` : "—"}</td>
            <td class="mono">${a.simulation.totalTrials > 0 ? `${formatPct(a.simulation.freqs[s0.key], 2)} (${a.simulation.totalTrials.toLocaleString("vi-VN")} lần)` : "—"}</td>
            <td class="mono">${a.reflectionCount} / ${a.submittedCount}</td>
            <td><button class="btn btn-sm" data-pick-stfilter="${sid}">Xem chi tiết</button></td>
          </tr>`;
      }).join("");

      summaryHtml = `
        <div class="card">
          <h2 class="card-title" style="margin-bottom:10px;">📊 Tổng hợp tiến độ cả 5 trạm — Lớp ${esc(room.className)}</h2>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="left">Trạm thí nghiệm</th>
                  <th>Tổ đã nộp</th>
                  <th>Dự đoán (A · B · C)</th>
                  <th>Gieo thật gộp lớp</th>
                  <th>Mô phỏng gộp lớp</th>
                  <th>Có nhận xét</th>
                  <th>Mở lọc</th>
                </tr>
              </thead>
              <tbody>${rows5}</tbody>
            </table>
          </div>
        </div>
      `;
    }

    // Bảng chi tiết từng tổ
    const detailRows = filteredSubs.length
      ? filteredSubs
          .map((sub) => {
            const def = STATIONS[sub.stationId];
            if (!def) return "";
            const manText = sub.manual && sub.manual.trials > 0
              ? def.manual.series
                  .map((s) => `${esc(s.label.replace("Số lần ", ""))}: <b>${(sub.manual.observed && sub.manual.observed[s.key]) || 0}/${sub.manual.trials}</b> (${formatPct((sub.manual.freqs && sub.manual.freqs[s.key]) || 0, 1)})`)
                  .join("<br/>")
              : `<span style="color:var(--muted);">Chưa nhập</span>`;
            const simText = sub.simulation && sub.simulation.total > 0
              ? def.sim.tracked
                  .slice(0, 2)
                  .map((t) => `${esc(t.label.split("(")[0].trim())}: <b>${formatPct((sub.simulation.freqs && sub.simulation.freqs[t.key]) || 0, 1)}</b>`)
                  .join("<br/>") + `<br/><small>(${sub.simulation.total.toLocaleString("vi-VN")} lần${sub.stationId === "s4" ? " · " + esc(sub.simulation.mode4) : ""}${sub.stationId === "s5" ? " · n=" + esc(sub.simulation.classSize) : ""})</small>`
              : `<span style="color:var(--muted);">Chưa chạy</span>`;
            const predText = sub.prediction && sub.prediction.option
              ? `<b>${esc(sub.prediction.option)}</b> · Lý do (${esc(sub.prediction.reason || "—")})${sub.prediction.locked ? ` <span class="badge badge-green" style="padding:1px 6px;font-size:0.72rem;">Chốt</span>` : ""}`
              : `<span style="color:var(--muted);">Chưa chọn</span>`;
            const refParts = [];
            if (sub.reflection && sub.reflection.layer1) refParts.push(`<b>T1:</b> ${esc(sub.reflection.layer1)}`);
            if (sub.reflection && sub.reflection.layer2) refParts.push(`<b>T2:</b> ${esc(sub.reflection.layer2)}`);
            if (sub.reflection && sub.reflection.layer3) refParts.push(`<b>T3:</b> ${esc(sub.reflection.layer3)}`);
            const refText = refParts.length ? refParts.join("<br/>") : `<span style="color:var(--muted);">Chưa viết</span>`;

            return `
              <tr>
                <td class="left"><b>${esc(sub.groupName)}</b></td>
                <td><span class="badge badge-blue">${esc(def.short)}</span></td>
                <td>${predText}</td>
                <td class="mono" style="font-size:0.84rem;">${manText}</td>
                <td class="mono" style="font-size:0.84rem;">${simText}</td>
                <td class="left" style="font-size:0.84rem;max-width:280px;">${refText}</td>
                <td class="mono" style="font-size:0.82rem;">
                  <span class="badge badge-teal">v${sub.revision || 1}</span><br/>
                  ${global.PROB_ROOM.formatTimeVN(sub.updatedAt || sub.clientUpdatedIso)}
                </td>
                ${
                  isTeacher
                    ? `<td><button class="btn btn-sm btn-rose" data-del-sub="${esc(sub.submissionId)}" title="Xóa bản ghi thử nghiệm">🗑️ Xóa</button></td>`
                    : ""
                }
              </tr>`;
          })
          .join("")
      : `<tr><td colspan="${isTeacher ? 8 : 7}" style="padding:20px;color:var(--muted);">Chưa có tổ nào gửi kết quả phù hợp bộ lọc này. Hãy chia sẻ mã phòng <b class="mono">${esc(room.roomCode)}</b> cho các tổ học sinh.</td></tr>`;

    mount.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="badge ${isTeacher ? "badge-blue" : "badge-amber"}">${isTeacher ? "👨‍🏫 Giáo viên chủ phòng" : "👀 Tổ giáo viên dự giờ (Chỉ đọc)"}</span>
              <span class="badge ${snap.backendMode === "firebase" ? "badge-green" : "badge-amber"}">${snap.backendMode === "firebase" ? "🟢 Firebase Realtime" : "🟠 Demo cục bộ (Chưa nối Firebase)"}</span>
              <span class="badge ${room.acceptSubmissions ? "badge-green" : "badge-rose"}">${room.acceptSubmissions ? "🔓 Đang nhận bài" : "🔒 Đã khóa nhận bài"}</span>
            </div>
            <h1 class="card-title" style="font-size:1.28rem;">Lớp ${esc(room.className)} — ${esc(room.roomTitle)}</h1>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            ${roomSelectHtml}
            ${
              isTeacher
                ? `<button class="btn btn-sm" id="btnToggleAccept">${room.acceptSubmissions ? "🔒 Khóa nhận bài" : "🔓 Mở nhận bài"}</button>
                   <button class="btn btn-sm" id="btnToggleShareSummary">${room.shareClassSummary ? "👁️ Tổ xem được tổng hợp" : "🙈 Đang ẩn tổng hợp với Tổ"}</button>
                   <button class="btn btn-sm" id="btnOpenFbConfig">⚙️ Firebase</button>`
                : ""
            }
            <button class="btn btn-sm btn-primary" id="btnExportRoomCSV" ${snap.submissions.length === 0 ? "disabled" : ""}>📥 Xuất CSV tổng hợp</button>
            <button class="btn btn-sm" id="btnLeaveRoom">🚪 ${isObserver ? "Rời dự giờ" : "Rời phòng"}</button>
          </div>
        </div>
        ${codesStripHtml}
        ${syncErrorHtml}
      </div>

      ${membersHtml}

      <div class="card" style="padding:12px 16px;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:space-between;">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <b style="font-size:0.9rem;">Lọc trạm:</b>
            <button class="btn btn-sm${stationFilter === "all" ? " btn-primary" : ""}" data-stfilter="all">Tất cả 5 trạm (${snap.submissions.length})</button>
            ${global.PROB_ROOM.VALID_STATIONS.map((sid) => {
              const cnt = snap.submissions.filter((s) => s.stationId === sid).length;
              return `<button class="btn btn-sm${stationFilter === sid ? " btn-primary" : ""}" data-stfilter="${sid}">${esc(STATIONS[sid].short)} (${cnt})</button>`;
            }).join("")}
          </div>
          <input id="inpGroupSearch" class="input" style="max-width:210px;padding:6px 10px;" value="${esc(uiState.groupSearch)}" placeholder="🔍 Lọc theo tên tổ..." />
        </div>
      </div>

      ${summaryHtml}

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📋 Kết quả chi tiết từng tổ (${filteredSubs.length} bản ghi)</h2>
            <p class="card-sub">Mỗi tổ chỉ giữ 1 bản ghi mới nhất cho mỗi trạm (tăng phiên bản v1 → v2 khi gửi lại, không tạo bản trùng).</p>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th class="left">Tổ / Nhóm</th>
                <th>Trạm</th>
                <th>Dự đoán (2 tầng)</th>
                <th>Gieo thật của tổ</th>
                <th>Mô phỏng</th>
                <th class="left">Nhận xét đối chiếu</th>
                <th>Cập nhật</th>
                ${isTeacher ? "<th>Quản trị</th>" : ""}
              </tr>
            </thead>
            <tbody>${detailRows}</tbody>
          </table>
        </div>
      </div>
    `;

    // Vẽ biểu đồ nếu đang xem 1 trạm cụ thể
    if (aggForSingle) {
      const def = STATIONS[stationFilter];
      const canvas = mount.querySelector("#roomAggLineCanvas");
      if (canvas && global.PROB_CHARTS) {
        global.PROB_CHARTS.drawLineChart(
          canvas,
          aggForSingle.manual.history,
          def.manual.series,
          uiState.showTheoryInDashboard,
          "Tổng số phép thử gieo thật cộng dồn qua các tổ"
        );
      }
    }

    // Bind events Dashboard
    const selRoom = mount.querySelector("#selTeacherRoom");
    if (selRoom) {
      selRoom.onchange = async () => {
        try {
          await global.PROB_ROOM.selectTeacherRoom(selRoom.value);
          renderRoomTab(mount);
        } catch (err) {
          toast(err && err.message ? err.message : String(err));
        }
      };
    }

    const btnCopyRoomCode = mount.querySelector("#btnCopyRoomCode");
    if (btnCopyRoomCode) btnCopyRoomCode.onclick = () => copyText(room.roomCode, `Đã copy mã phòng ${room.roomCode}`);
    const btnCopyRoomLink = mount.querySelector("#btnCopyRoomLink");
    if (btnCopyRoomLink) btnCopyRoomLink.onclick = () => copyText(global.PROB_ROOM.buildShareLink("group"), "Đã copy link mời Tổ học sinh!");
    const btnCopyObsCode = mount.querySelector("#btnCopyObsCode");
    if (btnCopyObsCode) btnCopyObsCode.onclick = () => copyText(room.observerCode, `Đã copy mã dự giờ ${room.observerCode}`);
    const btnCopyObsLink = mount.querySelector("#btnCopyObsLink");
    if (btnCopyObsLink) btnCopyObsLink.onclick = () => copyText(global.PROB_ROOM.buildShareLink("observer"), "Đã copy link Tổ GV dự giờ (Chỉ đọc)!");

    const btnToggleAccept = mount.querySelector("#btnToggleAccept");
    if (btnToggleAccept) {
      btnToggleAccept.onclick = async () => {
        try {
          await global.PROB_ROOM.updateRoomSettings({ acceptSubmissions: !room.acceptSubmissions });
          toast(room.acceptSubmissions ? "Đã tạm khóa nhận bài." : "Đã mở lại nhận bài cho các tổ.");
        } catch (err) { toast(err.message || String(err)); }
      };
    }

    const btnToggleShare = mount.querySelector("#btnToggleShareSummary");
    if (btnToggleShare) {
      btnToggleShare.onclick = async () => {
        try {
          await global.PROB_ROOM.updateRoomSettings({ shareClassSummary: !room.shareClassSummary });
          toast(room.shareClassSummary ? "Đã ẩn bảng tổng hợp lớp đối với tổ học sinh." : "Đã bật chia sẻ bảng tổng hợp lớp cho tổ học sinh.");
        } catch (err) { toast(err.message || String(err)); }
      };
    }

    const btnFbCfg = mount.querySelector("#btnOpenFbConfig");
    if (btnFbCfg) btnFbCfg.onclick = openFirebaseConfigModal;

    const btnExport = mount.querySelector("#btnExportRoomCSV");
    if (btnExport) {
      btnExport.onclick = () => {
        const rows = global.PROB_ROOM.buildAggregatedCSVRows(snap.submissions, room, stationFilter);
        if (global.PROB_APP && typeof global.PROB_APP.downloadCSV === "function") {
          global.PROB_APP.downloadCSV(`tong_hop_phong_${room.roomCode}_${stationFilter}.csv`, rows);
        }
      };
    }

    const btnLeave = mount.querySelector("#btnLeaveRoom");
    if (btnLeave) {
      btnLeave.onclick = () => {
        global.PROB_ROOM.leaveRoom();
        toast("Đã rời phòng học.");
        global.PROB_APP && global.PROB_APP.rerender();
      };
    }

    mount.querySelectorAll("[data-stfilter]").forEach((b) => {
      b.onclick = () => {
        uiState.stationFilter = b.dataset.stfilter;
        renderRoomTab(mount);
      };
    });
    mount.querySelectorAll("[data-pick-stfilter]").forEach((b) => {
      b.onclick = () => {
        uiState.stationFilter = b.dataset.pickStfilter;
        renderRoomTab(mount);
      };
    });

    const inpSearch = mount.querySelector("#inpGroupSearch");
    if (inpSearch) {
      inpSearch.oninput = () => {
        uiState.groupSearch = inpSearch.value;
        renderRoomTab(mount);
        const nextInp = mount.querySelector("#inpGroupSearch");
        if (nextInp) {
          nextInp.focus();
          nextInp.setSelectionRange(nextInp.value.length, nextInp.value.length);
        }
      };
    }

    const chkTheory = mount.querySelector("#chkShowTheoryDash");
    if (chkTheory) {
      chkTheory.onchange = () => {
        uiState.showTheoryInDashboard = chkTheory.checked;
        renderRoomTab(mount);
      };
    }

    const btnApply = mount.querySelector("#btnDashApplyStep2");
    if (btnApply) btnApply.onclick = () => applyRoomDataToStation(stationFilter);

    mount.querySelectorAll("[data-del-sub]").forEach((b) => {
      b.onclick = async () => {
        try {
          await global.PROB_ROOM.deleteSubmission(b.dataset.delSub);
          toast("Đã xóa bản ghi khỏi phòng học.");
        } catch (err) {
          toast(err && err.message ? err.message : String(err));
        }
      };
    });
  }

  // -------------------- 3. MÀN HÌNH TỔ HỌC SINH (KẾT QUẢ TỔ MÌNH + TỔNG HỢP LỚP) --------------------
  function renderStudentRoomView(mount, snap) {
    const room = snap.room;
    const sess = snap.session;
    const { STATIONS, formatPct } = global.PROB_LAB;
    const mySubs = global.PROB_ROOM.getMyGroupSubmissions();

    const myRowsHtml = global.PROB_ROOM.VALID_STATIONS.map((sid) => {
      const def = STATIONS[sid];
      const sub = mySubs.find((s) => s.stationId === sid);
      const m0 = def.manual.series[0];
      const s0 = def.sim.tracked[0];
      return `
        <tr>
          <td class="left"><b>${esc(def.short)}</b></td>
          <td>${sub ? `<span class="badge badge-green">✓ Đã gửi (v${sub.revision || 1})</span>` : `<span class="badge badge-amber">Chưa gửi</span>`}</td>
          <td>${sub && sub.prediction && sub.prediction.option ? `<b>${esc(sub.prediction.option)}</b> (Lý do ${esc(sub.prediction.reason || "—")})` : "—"}</td>
          <td class="mono">${sub && sub.manual && sub.manual.trials > 0 ? `${(sub.manual.observed && sub.manual.observed[m0.key]) || 0}/${sub.manual.trials} (${formatPct(sub.manual.freqs[m0.key], 1)})` : "—"}</td>
          <td class="mono">${sub && sub.simulation && sub.simulation.total > 0 ? `${formatPct(sub.simulation.freqs[s0.key], 1)} (${sub.simulation.total.toLocaleString("vi-VN")} lần)` : "—"}</td>
          <td class="mono" style="font-size:0.84rem;">${sub ? global.PROB_ROOM.formatTimeVN(sub.updatedAt || sub.clientUpdatedIso) : "—"}</td>
          <td>
            <div style="display:flex;gap:6px;justify-content:center;flex-wrap:wrap;">
              <button class="btn btn-sm" data-open-station="${sid}">Mở trạm</button>
              <button class="btn btn-sm btn-primary" data-submit-station="${sid}" ${!room.acceptSubmissions ? "disabled" : ""}>${sub ? "Cập nhật" : "Gửi bài"}</button>
            </div>
          </td>
        </tr>`;
    }).join("");

    let classSummaryHtml = "";
    if (!room.shareClassSummary) {
      classSummaryHtml = `
        <div class="card">
          <div class="notice notice-info" style="margin-top:0;">
            <b>🔒 Giáo viên đang tạm ẩn bảng tổng hợp chung của lớp.</b><br/>
            Tổ mình vẫn có thể xem và cập nhật đầy đủ kết quả ở tab “Kết quả của tổ mình”.
          </div>
        </div>
      `;
    } else {
      const sid = uiState.studentSummaryStation || "s1";
      const def = STATIONS[sid];
      const agg = global.PROB_ROOM.computeClassAggregation(snap.submissions, sid, room);
      const m0 = def.manual.series[0];
      const s0 = def.sim.tracked[0];

      const voteBars = def.predict.options
        .map((o) => {
          const c = agg.prediction.voteCounts[o.key] || 0;
          const pct = agg.prediction.total > 0 ? (c / agg.prediction.total) * 100 : 0;
          return `
            <div class="vote-bar-row" style="grid-template-columns:112px 54px 1fr 66px;">
              <b style="white-space:nowrap;">Phương án ${o.key}</b>
              <span class="mono" style="text-align:center;font-weight:800;white-space:nowrap;">${c} tổ</span>
              <div class="vote-track"><div class="vote-fill" style="width:${pct.toFixed(1)}%"></div></div>
              <span class="mono" style="font-weight:800;">${pct.toFixed(1).replace(".", ",")}%</span>
            </div>`;
        })
        .join("");

      const groupRows = agg.items.length
        ? agg.items
            .map((sub) => {
              const isMine = sub.groupKey === sess.groupKey;
              return `
                <tr class="${isMine ? "my-group-row" : ""}">
                  <td class="left"><b>${esc(sub.groupName)}</b> ${isMine ? `<span class="badge badge-teal">Tổ mình</span>` : ""}</td>
                  <td>${sub.prediction && sub.prediction.option ? `<b>${esc(sub.prediction.option)}</b>` : "—"}</td>
                  <td class="mono">${sub.manual && sub.manual.trials > 0 ? `${(sub.manual.observed && sub.manual.observed[m0.key]) || 0}/${sub.manual.trials} (${formatPct(sub.manual.freqs[m0.key], 1)})` : "—"}</td>
                  <td class="mono">${sub.simulation && sub.simulation.total > 0 ? `${formatPct(sub.simulation.freqs[s0.key], 1)} (${sub.simulation.total.toLocaleString("vi-VN")} lần)` : "—"}</td>
                  <td class="mono">v${sub.revision || 1}</td>
                </tr>`;
            })
            .join("")
        : `<tr><td colspan="5" style="padding:16px;color:var(--muted);">Chưa có tổ nào nộp bài ở ${esc(def.short)}.</td></tr>`;

      classSummaryHtml = `
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📊 Bảng tổng hợp chung của lớp ${esc(room.className)}</h2>
              <p class="card-sub">Tổ học sinh chỉ xem tổng hợp của lớp (không thể sửa hay xóa bài của tổ khác). Vạch lý thuyết vẫn ẩn theo quy tắc SKKN.</p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${global.PROB_ROOM.VALID_STATIONS.map((id) => `<button class="btn btn-sm${sid === id ? " btn-primary" : ""}" data-st-class-tab="${id}">${esc(STATIONS[id].short)}</button>`).join("")}
            </div>
          </div>

          <div class="kpi-grid">
            <div class="kpi">
              <div class="kpi-lbl">Số tổ đã nộp (${esc(def.short)})</div>
              <div class="kpi-val">${agg.submittedCount} / ${agg.expectedGroups}</div>
            </div>
            <div class="kpi">
              <div class="kpi-lbl">Gieo thật gộp cả lớp</div>
              <div class="kpi-val" style="color:${m0.color};">${agg.manual.freqs[m0.key] !== null ? formatPct(agg.manual.freqs[m0.key], 2) : "—"}</div>
              <div class="kpi-sub">${agg.manual.totalTrials > 0 ? `${agg.manual.totals[m0.key]}/${agg.manual.totalTrials} lần` : "Chưa có"}</div>
            </div>
            <div class="kpi">
              <div class="kpi-lbl">Mô phỏng gộp cả lớp</div>
              <div class="kpi-val" style="color:var(--teal);">${agg.simulation.freqs[s0.key] !== null ? formatPct(agg.simulation.freqs[s0.key], 2) : "—"}</div>
              <div class="kpi-sub">${agg.simulation.totalTrials > 0 ? `${agg.simulation.totalTrials.toLocaleString("vi-VN")} lần` : "Chưa có"}</div>
            </div>
          </div>

          <div class="grid-2-eq" style="margin-bottom:14px;">
            <div>
              <h3 style="margin:0 0 8px;font-size:0.95rem;">Phân bố Dự đoán của cả lớp</h3>
              ${voteBars}
            </div>
            <div class="chart-box">
              <div class="chart-title">
                <span>Đường tần suất cộng dồn của lớp</span>
                <span class="badge badge-amber">🔒 Ẩn lý thuyết</span>
              </div>
              <canvas id="studentClassLineCanvas" class="chart-canvas" style="height:190px;"></canvas>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="left">Tổ / Nhóm</th>
                  <th>Dự đoán T1</th>
                  <th>Gieo thật (${esc(m0.label.replace("Số lần ", ""))})</th>
                  <th>Mô phỏng</th>
                  <th>Bản</th>
                </tr>
              </thead>
              <tbody>${groupRows}</tbody>
            </table>
          </div>
        </div>
      `;
    }

    mount.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <span class="badge badge-teal">👥 Tổ học sinh: ${esc(sess.groupName)}</span>
              <span class="badge badge-blue">Lớp ${esc(room.className)} · Mã <span class="mono">${esc(room.roomCode)}</span></span>
              <span class="badge ${snap.backendMode === "firebase" ? "badge-green" : "badge-amber"}">${snap.backendMode === "firebase" ? "🟢 Firebase Realtime" : "🟠 Demo cục bộ (Chưa nối Firebase)"}</span>
              ${snap.pendingCount > 0 ? `<span class="badge badge-rose">⏳ ${snap.pendingCount} chờ đồng bộ</span>` : ""}
            </div>
            <h1 class="card-title" style="font-size:1.25rem;">${esc(room.roomTitle)}</h1>
            ${snap.firebaseError && snap.backendMode === "firebase" ? `<div class="notice notice-warn" style="margin-top:8px;">⚠️ <b>Lỗi đồng bộ:</b> ${esc(snap.firebaseError)}</div>` : ""}
            ${mySubs.length === 0 ? `<div class="notice notice-warn" style="margin-top:8px;">📤 Tổ chưa gửi kết quả trạm nào. Làm xong mỗi trạm, nhớ bấm <b>“📤 Gửi kết quả tổ”</b> trên thanh phía trên trạm để giáo viên nhận được số liệu.</div>` : ""}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${snap.pendingCount > 0 ? `<button class="btn btn-sm btn-amber" id="btnFlushPending">🔄 Đồng bộ lại (${snap.pendingCount})</button>` : ""}
            <button class="btn btn-sm" id="btnLeaveRoom">🚪 Đổi tổ / Rời phòng</button>
          </div>
        </div>

        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-sm${uiState.studentSubTab === "mine" ? " btn-primary" : ""}" id="btnSubTabMine">📌 Kết quả của tổ mình (${mySubs.length}/5 trạm)</button>
          <button class="btn btn-sm${uiState.studentSubTab === "class" ? " btn-primary" : ""}" id="btnSubTabClass">📊 Tổng hợp chung của lớp (${snap.submissions.length} lượt)</button>
        </div>
      </div>

      ${
        uiState.studentSubTab === "mine"
          ? `
        <div class="card">
          <h2 class="card-title" style="margin-bottom:10px;">📌 Bảng kết quả 5 trạm của ${esc(sess.groupName)}</h2>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th class="left">Trạm thí nghiệm</th>
                  <th>Trạng thái</th>
                  <th>Dự đoán</th>
                  <th>Gieo thật của tổ</th>
                  <th>Mô phỏng</th>
                  <th>Giờ gửi</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>${myRowsHtml}</tbody>
            </table>
          </div>
        </div>
      `
          : classSummaryHtml
      }
    `;

    if (uiState.studentSubTab === "class" && room.shareClassSummary) {
      const sid = uiState.studentSummaryStation || "s1";
      const def = STATIONS[sid];
      const agg = global.PROB_ROOM.computeClassAggregation(snap.submissions, sid, room);
      const canvas = mount.querySelector("#studentClassLineCanvas");
      if (canvas && global.PROB_CHARTS) {
        global.PROB_CHARTS.drawLineChart(canvas, agg.manual.history, def.manual.series, false, "Tổng số lần gieo thật gộp cả lớp");
      }
    }

    mount.querySelector("#btnSubTabMine").onclick = () => { uiState.studentSubTab = "mine"; renderRoomTab(mount); };
    mount.querySelector("#btnSubTabClass").onclick = () => { uiState.studentSubTab = "class"; renderRoomTab(mount); };
    mount.querySelector("#btnLeaveRoom").onclick = () => {
      global.PROB_ROOM.leaveRoom();
      toast("Đã rời phòng học.");
      global.PROB_APP && global.PROB_APP.rerender();
    };
    const btnFlush = mount.querySelector("#btnFlushPending");
    if (btnFlush) {
      btnFlush.onclick = async () => {
        const synced = await global.PROB_ROOM.flushPendingQueue();
        toast(synced > 0 ? `✅ Đã đồng bộ bù ${synced} bản ghi!` : "Chưa thể đồng bộ — kiểm tra kết nối mạng.");
      };
    }

    mount.querySelectorAll("[data-open-station]").forEach((b) => {
      b.onclick = () => global.PROB_APP && global.PROB_APP.switchTab(b.dataset.openStation);
    });
    mount.querySelectorAll("[data-submit-station]").forEach((b) => {
      b.onclick = () => openSubmitModal(b.dataset.submitStation);
    });
    mount.querySelectorAll("[data-st-class-tab]").forEach((b) => {
      b.onclick = () => {
        uiState.studentSummaryStation = b.dataset.stClassTab;
        renderRoomTab(mount);
      };
    });
  }

  // ==================== KHỞI TẠO & XỬ LÝ LINK MỜI (?room= / ?observe=) ====================
  async function initRoomUI() {
    global.PROB_ROOM.subscribe((snap) => {
      updateTopbarBadge(snap);
      if (global.PROB_APP && global.PROB_APP.getActiveTab() === "room") {
        const mount = document.getElementById("appMount");
        if (mount) renderRoomTab(mount);
      } else if (global.PROB_APP && global.PROB_APP.getActiveTab().startsWith("s")) {
        const bar = document.getElementById("stationRoomBarMount");
        if (bar) renderStationRoomBar(bar, global.PROB_APP.getActiveTab());
      }
    });

    await global.PROB_ROOM.initBackend();
    updateTopbarBadge(global.PROB_ROOM.getSnapshot());

    // Đọc tham số URL ?room=CODE hoặc ?observe=CODE
    try {
      const params = new URLSearchParams(window.location.search);
      const roomCode = global.PROB_ROOM.normalizeCode(params.get("room") || "");
      const obsCode = global.PROB_ROOM.normalizeCode(params.get("observe") || "");
      if (roomCode && roomCode.length >= 6) {
        uiState.joinCodeInput = roomCode;
        try {
          uiState.joinPreviewRoom = await global.PROB_ROOM.previewRoomByCode(roomCode, false);
          if (uiState.joinPreviewRoom && uiState.joinPreviewRoom.groups && uiState.joinPreviewRoom.groups.length) {
            uiState.joinSelectedGroup = uiState.joinPreviewRoom.groups[0];
          }
        } catch (_e) {}
        if (global.PROB_APP) global.PROB_APP.enterApp("room");
      } else if (obsCode && obsCode.length >= 6) {
        uiState.observerCodeInput = obsCode;
        if (global.PROB_APP) global.PROB_APP.enterApp("room");
      }
    } catch (_e) {}
  }

  global.PROB_ROOM_UI = {
    initRoomUI,
    renderRoomTab,
    renderStationRoomBar,
    openSubmitModal,
    openFirebaseConfigModal,
    updateTopbarBadge
  };
})(typeof window !== "undefined" ? window : globalThis);
