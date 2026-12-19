/**
 * Mô-đun Phòng học & Đồng bộ Firebase Firestore / Chế độ Offline-Demo cục bộ
 * Ứng dụng: Phòng Thí Nghiệm Xác Suất 10 (Chu trình DGMĐ)
 * ---------------------------------------------------------------------------
 * - 3 vai trò rõ ràng:
 *     1) teacher  : Giáo viên chủ phòng (Google / Email-Password trên Firebase thật, hoặc Demo cục bộ)
 *     2) observer : Tổ giáo viên dự giờ (Chỉ đọc qua observerCode / ?observe=CODE)
 *     3) group    : Tổ học sinh (Anonymous Auth ngầm qua roomCode + Tên tổ, không tài khoản, không PII)
 * - Chống tạo bản trùng: Document ID xác định `${stationId}__${groupKey}`, upsert tăng `revision`.
 * - An toàn Offline 100%: chỉ nạp động Firebase ESM SDK khi có cấu hình hợp lệ + có mạng;
 *   khi chưa cấu hình hoặc mất mạng tự chạy LocalDemoAdapter + hàng đợi đồng bộ offline.
 */
(function (global) {
  "use strict";

  const FIREBASE_SDK_VER = "10.14.1";
  const STORAGE_FB_CFG = "ptn-xac-suat-10.firebase-config.v1";
  const STORAGE_DEMO_DB = "ptn-xac-suat-10.demo-rooms-db.v1";
  const STORAGE_PENDING_QUEUE = "ptn-xac-suat-10.pending-queue.v1";
  const SESSION_KEY = "ptn-xac-suat-10.room-session.v1";
  const SESSION_DEMO_UID = "ptn-xac-suat-10.demo-uid.v1";
  const CHANNEL_NAME = "ptn-xac-suat-10-room-sync-v1";

  const DEFAULT_GROUPS = [
    "Tổ 1", "Tổ 2", "Tổ 3", "Tổ 4", "Tổ 5", "Tổ 6", "Tổ 7", "Tổ 8", "Tổ 9"
  ];
  const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Bỏ 0, O, 1, I tránh đọc nhầm trên máy chiếu
  const VALID_STATIONS = ["s1", "s2", "s3", "s4", "s5"];

  // ==================== TIỆN ÍCH CHUẨN HÓA ====================
  function slugifyGroupKey(name) {
    const raw = String(name || "")
      .trim()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
    return raw || "to-1";
  }

  function normalizeCode(raw) {
    return String(raw || "")
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8);
  }

  function generateCode(len) {
    const n = len || 6;
    let out = "";
    for (let i = 0; i < n; i++) {
      out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return out;
  }

  function makeSubmissionId(stationId, groupKey) {
    return `${stationId}__${slugifyGroupKey(groupKey)}`;
  }

  function naturalGroupCompare(a, b) {
    return String(a || "").localeCompare(String(b || ""), "vi", { numeric: true, sensitivity: "base" });
  }

  function getOrCreateDemoUid() {
    try {
      let uid = sessionStorage.getItem(SESSION_DEMO_UID);
      if (!uid) {
        uid = "demo_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem(SESSION_DEMO_UID, uid);
      }
      return uid;
    } catch (_e) {
      return "demo_" + Math.random().toString(36).slice(2, 10);
    }
  }

  function formatTimeVN(isoOrTs) {
    if (!isoOrTs) return "—";
    try {
      let d;
      if (typeof isoOrTs === "object" && typeof isoOrTs.toDate === "function") {
        d = isoOrTs.toDate();
      } else if (typeof isoOrTs === "object" && typeof isoOrTs.seconds === "number") {
        d = new Date(isoOrTs.seconds * 1000);
      } else {
        d = new Date(isoOrTs);
      }
      if (Number.isNaN(d.getTime())) return "—";
      return d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    } catch (_e) {
      return "—";
    }
  }

  function formatDateTimeVN(isoOrTs) {
    if (!isoOrTs) return "—";
    try {
      let d;
      if (typeof isoOrTs === "object" && typeof isoOrTs.toDate === "function") {
        d = isoOrTs.toDate();
      } else if (typeof isoOrTs === "object" && typeof isoOrTs.seconds === "number") {
        d = new Date(isoOrTs.seconds * 1000);
      } else {
        d = new Date(isoOrTs);
      }
      if (Number.isNaN(d.getTime())) return "—";
      return d.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
    } catch (_e) {
      return "—";
    }
  }

  // ==================== QUẢN LÝ CẤU HÌNH FIREBASE ====================
  function isValidFirebaseConfig(cfg) {
    if (!cfg || typeof cfg !== "object") return false;
    const req = ["apiKey", "authDomain", "projectId", "appId"];
    for (const k of req) {
      const v = String(cfg[k] || "").trim();
      if (!v || v.length < 4) return false;
      if (/THAY_BANG|YOUR_|ten-project|example|placeholder/i.test(v)) return false;
    }
    return true;
  }

  function parseFirebaseConfigInput(rawText) {
    const text = String(rawText || "").trim();
    if (!text) return null;
    try {
      const parsed = JSON.parse(text);
      return isValidFirebaseConfig(parsed) ? sanitizeConfig(parsed) : null;
    } catch (_e) {}

    // Hỗ trợ dán trực tiếp đoạn `const firebaseConfig = { apiKey: "...", ... };` từ Firebase Console
    const keys = ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId", "measurementId"];
    const out = {};
    for (const k of keys) {
      const re = new RegExp(`["']?${k}["']?\\s*:\\s*["']([^"']+)["']`);
      const m = text.match(re);
      if (m && m[1]) out[k] = m[1].trim();
    }
    return isValidFirebaseConfig(out) ? sanitizeConfig(out) : null;
  }

  function sanitizeConfig(cfg) {
    const out = {};
    ["apiKey", "authDomain", "projectId", "storageBucket", "messagingSenderId", "appId"].forEach((k) => {
      if (cfg[k]) out[k] = String(cfg[k]).trim();
    });
    return out;
  }

  function loadStoredConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_FB_CFG);
      if (raw) {
        const cfg = JSON.parse(raw);
        if (isValidFirebaseConfig(cfg)) return { config: sanitizeConfig(cfg), source: "localStorage" };
      }
    } catch (_e) {}
    if (isValidFirebaseConfig(global.PTN_FIREBASE_CONFIG)) {
      return { config: sanitizeConfig(global.PTN_FIREBASE_CONFIG), source: "file" };
    }
    return { config: null, source: "none" };
  }

  function saveFirebaseConfig(cfg) {
    if (!isValidFirebaseConfig(cfg)) {
      throw new Error("Cấu hình Firebase chưa đủ 4 trường bắt buộc (apiKey, authDomain, projectId, appId) hoặc vẫn là giá trị mẫu.");
    }
    const clean = sanitizeConfig(cfg);
    localStorage.setItem(STORAGE_FB_CFG, JSON.stringify(clean));
    return clean;
  }

  function clearFirebaseConfig() {
    try {
      localStorage.removeItem(STORAGE_FB_CFG);
    } catch (_e) {}
  }

  // ==================== HÀNG ĐỢI OFFLINE ====================
  function loadPendingQueue() {
    try {
      const raw = localStorage.getItem(STORAGE_PENDING_QUEUE);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_e) {
      return [];
    }
  }

  function savePendingQueue(arr) {
    try {
      localStorage.setItem(STORAGE_PENDING_QUEUE, JSON.stringify(arr || []));
    } catch (_e) {}
  }

  function enqueuePendingSubmission(roomId, payload) {
    const q = loadPendingQueue();
    const key = `${roomId}::${payload.submissionId}`;
    const idx = q.findIndex((item) => item.key === key);
    const entry = { key, roomId, payload, queuedAt: new Date().toISOString() };
    if (idx >= 0) q[idx] = entry;
    else q.push(entry);
    savePendingQueue(q);
    return q.length;
  }

  function removePendingKey(key) {
    const q = loadPendingQueue().filter((item) => item.key !== key);
    savePendingQueue(q);
    return q.length;
  }

  // ==================== CHUẨN HÓA PAYLOAD KẾT QUẢ TỪNG TRẠM ====================
  function buildSubmissionPayload(input) {
    const { STATIONS } = global.PROB_LAB;
    const stationId = String(input.stationId || "");
    if (!VALID_STATIONS.includes(stationId)) {
      throw new Error("Mã trạm không hợp lệ.");
    }
    const def = STATIONS[stationId];
    const groupName = String(input.groupName || "").trim().slice(0, 60);
    if (!groupName) {
      throw new Error("Thiếu tên tổ/nhóm.");
    }
    const groupKey = slugifyGroupKey(input.groupKey || groupName);
    const submissionId = makeSubmissionId(stationId, groupKey);

    // 1. Dự đoán 2 tầng
    const predIn = input.prediction || {};
    const validOpt = ["", "A", "B", "C"].includes(predIn.option || "") ? (predIn.option || "") : "";
    const validReason = ["", "1", "2", "3", "4"].includes(predIn.reason || "") ? (predIn.reason || "") : "";
    const prediction = {
      option: validOpt,
      reason: validReason,
      customReason: String(predIn.customReason || "").trim().slice(0, 400),
      locked: !!predIn.locked
    };

    // 2. Gieo thật của tổ
    const manIn = input.manual || {};
    const trials = Math.max(0, Math.min(5000, Math.floor(Number(manIn.trials) || 0)));
    const observed = {};
    const freqs = {};
    def.manual.series.forEach((s) => {
      const rawVal = manIn.observed && manIn.observed[s.key];
      const v = rawVal === "" || rawVal === null || rawVal === undefined
        ? 0
        : Math.max(0, Math.min(trials || 5000, Math.floor(Number(rawVal) || 0)));
      observed[s.key] = v;
      freqs[s.key] = trials > 0 ? Number((v / trials).toFixed(4)) : 0;
    });
    const manual = {
      trials,
      observed,
      freqs,
      isDemo: !!manIn.isDemo
    };

    // 3. Mô phỏng
    const simIn = input.simulation || {};
    const simTotal = Math.max(0, Math.min(500000, Math.floor(Number(simIn.total) || 0)));
    const simHits = {};
    const simFreqs = {};
    def.sim.tracked.forEach((tr) => {
      const h = Math.max(0, Math.min(simTotal, Math.floor(Number((simIn.hits && simIn.hits[tr.key]) || 0))));
      simHits[tr.key] = h;
      simFreqs[tr.key] = simTotal > 0 ? Number((h / simTotal).toFixed(4)) : 0;
    });
    const snapshots = {};
    if (simIn.snapshots && typeof simIn.snapshots === "object") {
      ["100", "1000", "10000", "50000"].forEach((m) => {
        if (simIn.snapshots[m] && typeof simIn.snapshots[m] === "object") {
          const snapObj = {};
          def.sim.tracked.forEach((tr) => {
            const v = Number(simIn.snapshots[m][tr.key]);
            if (Number.isFinite(v)) snapObj[tr.key] = Number(v.toFixed(4));
          });
          if (Object.keys(snapObj).length > 0) snapshots[m] = snapObj;
        }
      });
    }
    const mode4 = stationId === "s4" ? (simIn.mode4 === "4A" ? "4A" : "4B") : "";
    const classSize = stationId === "s5" ? Math.max(2, Math.min(60, Math.floor(Number(simIn.classSize) || 36))) : 0;
    const simulation = {
      total: simTotal,
      hits: simHits,
      freqs: simFreqs,
      snapshots,
      mode4,
      classSize
    };

    // 4. Nhận xét đối chiếu 3 tầng
    const refIn = input.reflection || {};
    const reflection = {
      layer1: String(refIn.layer1 || "").trim().slice(0, 1000),
      layer2: String(refIn.layer2 || "").trim().slice(0, 1000),
      layer3: String(refIn.layer3 || "").trim().slice(0, 1000),
      studentCalcInput: String(refIn.studentCalcInput || "").trim().slice(0, 60),
      theoryUnlocked: !!refIn.theoryUnlocked
    };

    return {
      submissionId,
      roomId: String(input.roomId || ""),
      className: String(input.className || "").trim().slice(0, 60) || "10A1",
      stationId,
      stationShort: def.short.slice(0, 60),
      groupKey,
      groupName,
      prediction,
      manual,
      simulation,
      reflection,
      clientUpdatedIso: new Date().toISOString()
    };
  }

  // ==================== BỘ TỔNG HỢP LỚP THEO TRẠM ====================
  function computeClassAggregation(submissions, stationId, room) {
    const { STATIONS } = global.PROB_LAB;
    const def = STATIONS[stationId];
    if (!def) return null;

    const list = (submissions || [])
      .filter((s) => s.stationId === stationId)
      .slice()
      .sort((a, b) => naturalGroupCompare(a.groupName, b.groupName));

    // 1. Dự đoán
    const voteCounts = {};
    def.predict.options.forEach((o) => (voteCounts[o.key] = 0));
    const reasonCounts = { "1": 0, "2": 0, "3": 0, "4": 0 };
    let predTotal = 0;
    let predLockedCount = 0;
    let predCorrectCount = 0;

    // 2. Gieo thật cộng dồn theo từng tổ
    const manTotals = {};
    def.manual.series.forEach((s) => (manTotals[s.key] = 0));
    let manTotalTrials = 0;
    let manGroupCount = 0;
    const manHistory = [];

    // 3. Mô phỏng gộp toàn lớp
    const simTotals = {};
    def.sim.tracked.forEach((t) => (simTotals[t.key] = 0));
    let simTotalTrials = 0;
    let simGroupCount = 0;

    let reflectionCount = 0;
    let theoryUnlockedCount = 0;

    for (const sub of list) {
      const pred = sub.prediction || {};
      if (pred.option && voteCounts[pred.option] !== undefined) {
        voteCounts[pred.option]++;
        predTotal++;
      }
      if (pred.reason && reasonCounts[pred.reason] !== undefined) {
        reasonCounts[pred.reason]++;
      }
      if (pred.locked) predLockedCount++;
      if (pred.option === def.predict.correctOption && pred.reason === def.predict.correctReason) {
        predCorrectCount++;
      }

      const man = sub.manual || {};
      const mTrials = Number(man.trials) || 0;
      if (mTrials > 0) {
        manGroupCount++;
        manTotalTrials += mTrials;
        const vals = {};
        def.manual.series.forEach((s) => {
          const v = Math.max(0, Math.min(mTrials, Number((man.observed && man.observed[s.key]) || 0)));
          manTotals[s.key] += v;
          vals[s.key] = manTotalTrials > 0 ? manTotals[s.key] / manTotalTrials : 0;
        });
        manHistory.push({
          groupName: sub.groupName,
          n: manTotalTrials,
          values: vals
        });
      }

      const sim = sub.simulation || {};
      const sTrials = Number(sim.total) || 0;
      if (sTrials > 0) {
        simGroupCount++;
        simTotalTrials += sTrials;
        def.sim.tracked.forEach((t) => {
          simTotals[t.key] += Math.max(0, Math.min(sTrials, Number((sim.hits && sim.hits[t.key]) || 0)));
        });
      }

      const ref = sub.reflection || {};
      if (ref.layer1 || ref.layer2 || ref.layer3) reflectionCount++;
      if (ref.theoryUnlocked) theoryUnlockedCount++;
    }

    const manFreqs = {};
    def.manual.series.forEach((s) => {
      manFreqs[s.key] = manTotalTrials > 0 ? manTotals[s.key] / manTotalTrials : null;
    });

    const simFreqs = {};
    def.sim.tracked.forEach((t) => {
      simFreqs[t.key] = simTotalTrials > 0 ? simTotals[t.key] / simTotalTrials : null;
    });

    const expectedGroups = room && Array.isArray(room.groups) && room.groups.length ? room.groups.length : 9;

    return {
      stationId,
      stationShort: def.short,
      submittedCount: list.length,
      expectedGroups,
      prediction: {
        voteCounts,
        reasonCounts,
        total: predTotal,
        lockedCount: predLockedCount,
        correctCount: predCorrectCount
      },
      manual: {
        groupCount: manGroupCount,
        totalTrials: manTotalTrials,
        totals: manTotals,
        freqs: manFreqs,
        history: manHistory
      },
      simulation: {
        groupCount: simGroupCount,
        totalTrials: simTotalTrials,
        totals: simTotals,
        freqs: simFreqs
      },
      reflectionCount,
      theoryUnlockedCount,
      items: list
    };
  }

  function buildAggregatedCSVRows(submissions, room, stationFilter) {
    const { STATIONS } = global.PROB_LAB;
    const header = [
      "Lop",
      "Ma_phong",
      "Tram",
      "To_Nhom",
      "Lan_cap_nhat",
      "Du_doan_T1",
      "Ly_do_T2",
      "Chot_du_doan",
      "So_lan_gieo_that",
      "Quan_sat_gieo_that",
      "Tan_suat_gieo_that",
      "So_lan_mo_phong",
      "Quan_sat_mo_phong",
      "Tan_suat_mo_phong",
      "Ngu_canh_tram",
      "Tu_tinh_ly_thuyet",
      "Mo_ly_thuyet",
      "Nhan_xet_tang_1",
      "Nhan_xet_tang_2",
      "Nhan_xet_tang_3",
      "Cap_nhat_luc"
    ];
    const rows = [header];
    const targetStations = stationFilter && stationFilter !== "all" ? [stationFilter] : VALID_STATIONS;

    for (const sid of targetStations) {
      const def = STATIONS[sid];
      const agg = computeClassAggregation(submissions, sid, room);
      if (!agg || agg.items.length === 0) continue;

      for (const sub of agg.items) {
        const manObsStr = def.manual.series
          .map((s) => `${s.key}=${(sub.manual && sub.manual.observed && sub.manual.observed[s.key]) || 0}`)
          .join("; ");
        const manFreqStr = def.manual.series
          .map((s) => {
            const v = sub.manual && sub.manual.freqs ? sub.manual.freqs[s.key] : 0;
            return `${s.key}=${(sub.manual && sub.manual.trials > 0 ? Number(v).toFixed(4) : "")}`;
          })
          .join("; ");
        const simObsStr = def.sim.tracked
          .map((t) => `${t.key}=${(sub.simulation && sub.simulation.hits && sub.simulation.hits[t.key]) || 0}`)
          .join("; ");
        const simFreqStr = def.sim.tracked
          .map((t) => {
            const v = sub.simulation && sub.simulation.freqs ? sub.simulation.freqs[t.key] : 0;
            return `${t.key}=${(sub.simulation && sub.simulation.total > 0 ? Number(v).toFixed(4) : "")}`;
          })
          .join("; ");
        const ctxStr = sid === "s4"
          ? `Che do ${(sub.simulation && sub.simulation.mode4) || "4B"}`
          : sid === "s5"
          ? `Si so n=${(sub.simulation && sub.simulation.classSize) || 36}`
          : "";

        rows.push([
          (room && room.className) || sub.className || "",
          (room && room.roomCode) || "",
          def.short,
          sub.groupName,
          `v${sub.revision || 1}`,
          (sub.prediction && sub.prediction.option) || "",
          (sub.prediction && sub.prediction.reason) || "",
          sub.prediction && sub.prediction.locked ? "Da chot" : "Chua chot",
          (sub.manual && sub.manual.trials) || 0,
          manObsStr,
          manFreqStr,
          (sub.simulation && sub.simulation.total) || 0,
          simObsStr,
          simFreqStr,
          ctxStr,
          (sub.reflection && sub.reflection.studentCalcInput) || "",
          sub.reflection && sub.reflection.theoryUnlocked ? "Da mo" : "Dang khoa",
          (sub.reflection && sub.reflection.layer1) || "",
          (sub.reflection && sub.reflection.layer2) || "",
          (sub.reflection && sub.reflection.layer3) || "",
          formatDateTimeVN(sub.updatedAt || sub.clientUpdatedIso)
        ]);
      }

      // Dòng tổng hợp cả lớp cho trạm
      const voteStr = Object.entries(agg.prediction.voteCounts)
        .map(([k, v]) => `${k}:${v}`)
        .join(" / ");
      const manAggObs = def.manual.series.map((s) => `${s.key}=${agg.manual.totals[s.key]}`).join("; ");
      const manAggFreq = def.manual.series
        .map((s) => `${s.key}=${agg.manual.freqs[s.key] !== null ? agg.manual.freqs[s.key].toFixed(4) : ""}`)
        .join("; ");
      const simAggObs = def.sim.tracked.map((t) => `${t.key}=${agg.simulation.totals[t.key]}`).join("; ");
      const simAggFreq = def.sim.tracked
        .map((t) => `${t.key}=${agg.simulation.freqs[t.key] !== null ? agg.simulation.freqs[t.key].toFixed(4) : ""}`)
        .join("; ");

      rows.push([
        (room && room.className) || "",
        (room && room.roomCode) || "",
        def.short,
        `[TONG HOP CA LOP — ${agg.submittedCount} to]`,
        "",
        voteStr,
        `Chot:${agg.prediction.lockedCount}/${agg.submittedCount}`,
        "",
        agg.manual.totalTrials,
        manAggObs,
        manAggFreq,
        agg.simulation.totalTrials,
        simAggObs,
        simAggFreq,
        "",
        "",
        `Mo:${agg.theoryUnlockedCount}/${agg.submittedCount}`,
        `Co nhan xet:${agg.reflectionCount}/${agg.submittedCount}`,
        "",
        "",
        formatDateTimeVN(new Date().toISOString())
      ]);
    }
    return rows;
  }

  // ==================== ADAPTER 1: LOCAL DEMO (OFFLINE / ĐA TAB) ====================
  function createLocalDemoAdapter() {
    let channel = null;
    const localWatchers = new Set();
    try {
      if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(CHANNEL_NAME);
      }
    } catch (_e) {}

    function readDB() {
      try {
        const raw = localStorage.getItem(STORAGE_DEMO_DB);
        if (raw) {
          const db = JSON.parse(raw);
          if (db && typeof db === "object") {
            db.rooms = db.rooms || {};
            db.roomCodes = db.roomCodes || {};
            db.observerCodes = db.observerCodes || {};
            db.members = db.members || {};
            db.submissions = db.submissions || {};
            return db;
          }
        }
      } catch (_e) {}
      return { rooms: {}, roomCodes: {}, observerCodes: {}, members: {}, submissions: {} };
    }

    function writeDB(db) {
      localStorage.setItem(STORAGE_DEMO_DB, JSON.stringify(db));
      localWatchers.forEach((fn) => {
        try { fn(); } catch (_e) {}
      });
      if (channel) {
        try {
          channel.postMessage({ type: "db-updated", at: Date.now() });
        } catch (_e) {}
      }
    }

    return {
      mode: "demo",

      getUid() {
        return getOrCreateDemoUid();
      },

      async ensureTeacherAuth(teacherName) {
        return {
          uid: getOrCreateDemoUid(),
          displayName: String(teacherName || "Giáo viên (Chế độ Demo cục bộ)").trim().slice(0, 80),
          email: "demo-local@offline.local",
          isAnonymous: false
        };
      },

      async ensureAnonymousAuth() {
        return {
          uid: getOrCreateDemoUid(),
          isAnonymous: true
        };
      },

      async listTeacherRooms(uid) {
        const db = readDB();
        return Object.values(db.rooms)
          .filter((r) => r.teacherId === uid || (Array.isArray(r.coTeacherUids) && r.coTeacherUids.includes(uid)))
          .sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      },

      async listAllDemoRooms() {
        const db = readDB();
        return Object.values(db.rooms).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
      },

      async createRoom(opts, uid) {
        const db = readDB();
        let roomCode = normalizeCode(opts.roomCode) || generateCode(6);
        while (roomCode.length < 6) roomCode += generateCode(1);
        while (db.roomCodes[roomCode] || db.observerCodes[roomCode]) {
          roomCode = generateCode(6);
        }

        let observerCode = normalizeCode(opts.observerCode) || generateCode(6);
        while (observerCode.length < 6 || observerCode === roomCode || db.roomCodes[observerCode] || db.observerCodes[observerCode]) {
          observerCode = generateCode(6);
        }

        const roomId = `rm_${roomCode.toLowerCase()}_${Math.random().toString(36).slice(2, 6)}`;
        const now = new Date().toISOString();
        const groups = Array.isArray(opts.groups) && opts.groups.length
          ? opts.groups.map((g) => String(g).trim().slice(0, 40)).filter(Boolean).slice(0, 24)
          : DEFAULT_GROUPS.slice();

        const room = {
          roomId,
          roomCode,
          className: String(opts.className || "10A1").trim().slice(0, 60) || "10A1",
          roomTitle: String(opts.roomTitle || "Phòng thí nghiệm xác suất 10").trim().slice(0, 120),
          schoolName: String(opts.schoolName || "Trường PTDTNT THCS và THPT An Giang 1").trim().slice(0, 120),
          teacherId: uid,
          teacherName: String(opts.teacherName || "GV Toán 10").trim().slice(0, 80),
          coTeacherUids: [],
          groups,
          allowCustomGroup: opts.allowCustomGroup !== false,
          active: true,
          acceptSubmissions: true,
          shareClassSummary: opts.shareClassSummary !== false,
          theoryLockPolicy: "default-locked",
          defaultManualTrials: Math.max(10, Math.min(200, Math.floor(Number(opts.defaultManualTrials) || 60))),
          createdAt: now,
          updatedAt: now
        };

        db.rooms[roomId] = room;
        db.privateMeta = db.privateMeta || {};
        db.privateMeta[roomId] = { roomId, teacherId: uid, observerCode, updatedAt: now };
        db.roomCodes[roomCode] = {
          code: roomCode,
          roomId,
          className: room.className,
          roomTitle: room.roomTitle,
          teacherId: uid,
          active: true,
          updatedAt: now
        };
        db.observerCodes[observerCode] = {
          code: observerCode,
          roomId,
          className: room.className,
          roomTitle: room.roomTitle,
          teacherId: uid,
          active: true,
          updatedAt: now
        };
        db.members[roomId] = db.members[roomId] || {};
        db.submissions[roomId] = db.submissions[roomId] || {};
        writeDB(db);
        return { ...room, observerCode };
      },

      async lookupRoomByCode(code, asObserver) {
        const clean = normalizeCode(code);
        if (!clean || clean.length < 6) {
          throw new Error("Mã phòng phải gồm 6–8 ký tự chữ hoặc số.");
        }
        const db = readDB();
        const codeMap = asObserver ? db.observerCodes : db.roomCodes;
        const entry = codeMap[clean];
        if (!entry) {
          // Thử kiểm tra nếu người dùng nhập nhầm mã dự giờ vào ô mã tổ hoặc ngược lại
          if (!asObserver && db.observerCodes[clean]) {
            throw new Error("Mã này là Mã dự giờ dành cho Tổ giáo viên. Hãy chuyển sang mục 'Tổ GV dự giờ'.");
          }
          if (asObserver && db.roomCodes[clean]) {
            throw new Error("Mã này là Mã phòng dành cho Tổ học sinh, không phải Mã dự giờ của Tổ giáo viên.");
          }
          throw new Error("Không tìm thấy phòng học có mã " + clean + " trong phiên Demo cục bộ này.");
        }
        const room = db.rooms[entry.roomId];
        if (!room || !room.active) {
          throw new Error("Phòng học này đã tạm đóng.");
        }
        return asObserver ? { ...room, observerCode: clean } : { ...room };
      },

      async joinRoomAsGroup(room, groupName, uid) {
        const db = readDB();
        const currentRoom = db.rooms[room.roomId];
        if (!currentRoom || !currentRoom.active) throw new Error("Phòng học không tồn tại hoặc đã đóng.");
        const cleanName = String(groupName || "").trim().slice(0, 60);
        if (!cleanName) throw new Error("Vui lòng chọn hoặc nhập tên tổ/nhóm.");
        const groupKey = slugifyGroupKey(cleanName);
        if (!currentRoom.allowCustomGroup && !currentRoom.groups.some((g) => slugifyGroupKey(g) === groupKey)) {
          throw new Error("Phòng này chỉ cho phép chọn tên tổ có sẵn trong danh sách của giáo viên.");
        }
        const now = new Date().toISOString();
        db.members[room.roomId] = db.members[room.roomId] || {};
        db.members[room.roomId][uid] = {
          uid,
          roomId: room.roomId,
          role: "group",
          accessCode: currentRoom.roomCode,
          groupKey,
          groupName: cleanName,
          joinedAt: (db.members[room.roomId][uid] && db.members[room.roomId][uid].joinedAt) || now,
          updatedAt: now
        };
        writeDB(db);
        return { room: currentRoom, groupKey, groupName: cleanName };
      },

      async joinRoomAsObserver(room, observerLabel, uid) {
        const db = readDB();
        const currentRoom = db.rooms[room.roomId];
        if (!currentRoom || !currentRoom.active) throw new Error("Phòng học không tồn tại hoặc đã đóng.");
        const meta = db.privateMeta && db.privateMeta[room.roomId];
        const obsCode = (meta && meta.observerCode) || room.observerCode || "";
        const now = new Date().toISOString();
        const cleanLabel = String(observerLabel || "Tổ Toán dự giờ").trim().slice(0, 60) || "Tổ Toán dự giờ";
        db.members[room.roomId] = db.members[room.roomId] || {};
        db.members[room.roomId][uid] = {
          uid,
          roomId: room.roomId,
          role: "observer",
          accessCode: obsCode,
          groupKey: "",
          groupName: cleanLabel,
          joinedAt: (db.members[room.roomId][uid] && db.members[room.roomId][uid].joinedAt) || now,
          updatedAt: now
        };
        writeDB(db);
        return { room: { ...currentRoom, observerCode: obsCode }, observerLabel: cleanLabel };
      },

      async updateRoomSettings(roomId, patch, uid) {
        const db = readDB();
        const room = db.rooms[roomId];
        if (!room) throw new Error("Không tìm thấy phòng học.");
        if (room.teacherId !== uid) {
          throw new Error("Chỉ giáo viên chủ phòng mới có quyền thay đổi cài đặt phòng.");
        }
        const allowed = ["acceptSubmissions", "shareClassSummary", "active", "allowCustomGroup", "roomTitle", "className", "groups", "defaultManualTrials"];
        allowed.forEach((k) => {
          if (patch[k] !== undefined) room[k] = patch[k];
        });
        room.updatedAt = new Date().toISOString();
        if (db.roomCodes[room.roomCode]) {
          db.roomCodes[room.roomCode].active = room.active;
          db.roomCodes[room.roomCode].className = room.className;
          db.roomCodes[room.roomCode].roomTitle = room.roomTitle;
          db.roomCodes[room.roomCode].updatedAt = room.updatedAt;
        }
        const meta = db.privateMeta && db.privateMeta[roomId];
        const obsCode = meta && meta.observerCode;
        if (obsCode && db.observerCodes[obsCode]) {
          db.observerCodes[obsCode].active = room.active;
          db.observerCodes[obsCode].className = room.className;
          db.observerCodes[obsCode].roomTitle = room.roomTitle;
          db.observerCodes[obsCode].updatedAt = room.updatedAt;
        }
        writeDB(db);
        return obsCode ? { ...room, observerCode: obsCode } : room;
      },

      async submitStationResult(roomId, payload, uid, role) {
        if (role !== "group") {
          throw new Error("Chỉ tổ học sinh mới gửi kết quả thí nghiệm. Chế độ dự giờ chỉ đọc.");
        }
        const db = readDB();
        const room = db.rooms[roomId];
        if (!room || !room.active) throw new Error("Phòng học không còn hoạt động.");
        if (!room.acceptSubmissions) throw new Error("Giáo viên đã tạm khóa nhận bài ở phòng này.");
        const member = db.members[roomId] && db.members[roomId][uid];
        if (!member || member.role !== "group" || member.groupKey !== payload.groupKey) {
          throw new Error("Phiên tổ chưa hợp lệ hoặc không khớp tổ đã tham gia.");
        }

        db.submissions[roomId] = db.submissions[roomId] || {};
        const existing = db.submissions[roomId][payload.submissionId];
        // Cùng tổ (đã khớp groupKey ở trên) được cập nhật tiếp từ máy/tab khác — giống Firestore Rules

        const now = new Date().toISOString();
        const saved = {
          ...payload,
          submitterUid: existing ? existing.submitterUid || uid : uid,
          revision: existing ? (existing.revision || 1) + 1 : 1,
          createdAt: existing ? existing.createdAt : now,
          updatedAt: now
        };
        db.submissions[roomId][payload.submissionId] = saved;
        writeDB(db);
        return saved;
      },

      async deleteSubmission(roomId, submissionId, uid, role) {
        const db = readDB();
        const room = db.rooms[roomId];
        if (!room || role !== "teacher" || room.teacherId !== uid) {
          throw new Error("Chỉ giáo viên chủ phòng mới có quyền xóa bản ghi.");
        }
        if (db.submissions[roomId] && db.submissions[roomId][submissionId]) {
          delete db.submissions[roomId][submissionId];
          writeDB(db);
        }
      },

      subscribeRoom(roomId, uid, role, callbacks) {
        let lastSig = "";
        const emit = () => {
          const db = readDB();
          const baseRoom = db.rooms[roomId] || null;
          // Chỉ giáo viên chủ phòng mới thấy observerCode (tách privateMeta chống lộ cho tổ HS)
          const meta = db.privateMeta && db.privateMeta[roomId];
          const room = baseRoom
            ? (role === "teacher" && meta ? { ...baseRoom, observerCode: meta.observerCode } : { ...baseRoom })
            : null;
          let subs = Object.values((db.submissions && db.submissions[roomId]) || {});
          // Enforce đúng quyền đọc như Firestore Rules: nếu GV tắt chia sẻ tổng hợp lớp, tổ HS chỉ thấy bài của mình
          if (role === "group" && room && !room.shareClassSummary) {
            const me = db.members && db.members[roomId] && db.members[roomId][uid];
            const myKey = me ? me.groupKey : "";
            subs = subs.filter((s) => s.submitterUid === uid || (myKey && s.groupKey === myKey));
          }
          const members = role === "teacher"
            ? Object.values((db.members && db.members[roomId]) || {})
            : [];
          const sig = JSON.stringify({ room, subs, members });
          if (sig === lastSig) return;
          lastSig = sig;
          if (callbacks.onRoom) callbacks.onRoom(room);
          if (callbacks.onSubmissions) callbacks.onSubmissions(subs);
          if (role === "teacher" && callbacks.onMembers) callbacks.onMembers(members);
        };

        const onStorage = (e) => {
          if (!e.key || e.key === STORAGE_DEMO_DB) emit();
        };
        const onMsg = () => emit();
        window.addEventListener("storage", onStorage);
        if (channel) channel.addEventListener("message", onMsg);
        localWatchers.add(emit);

        // Emit ngay lập tức + chu kỳ dự phòng nhẹ (chỉ cập nhật khi dữ liệu thực sự đổi)
        emit();
        const pollId = setInterval(emit, 1500);

        return () => {
          clearInterval(pollId);
          localWatchers.delete(emit);
          window.removeEventListener("storage", onStorage);
          if (channel) channel.removeEventListener("message", onMsg);
        };
      }
    };
  }

  // ==================== ADAPTER 2: FIREBASE FIRESTORE THẬT (ESM NẠP ĐỘNG) ====================
  // opts.appName     : tên app Firebase (khóa lưu phiên đăng nhập gắn với tên app)
  // opts.persistence : "local" (GV — nhớ đăng nhập qua các tab) | "session" (Tổ HS / dự giờ — mỗi tab một phiên ẩn danh riêng)
  function createFirebaseAdapter(config, opts) {
    const appName = (opts && opts.appName) || "ptn-xac-suat-10";
    const persistence = (opts && opts.persistence) || "local";
    let sdk = null;
    let sdkPromise = null;
    let app = null;
    let auth = null;
    let db = null;

    async function loadSDK() {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        throw new Error("Thiết bị đang ngoại tuyến (không có kết nối Internet).");
      }
      const base = global.PTN_FIREBASE_SDK_BASE || `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VER}`;
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`${base}/firebase-app.js`),
        import(`${base}/firebase-auth.js`),
        import(`${base}/firebase-firestore.js`)
      ]);
      const existingApps = appMod.getApps ? appMod.getApps() : [];
      app = existingApps.find((a) => a.name === appName) || appMod.initializeApp(config, appName);
      if (persistence === "session" && typeof authMod.initializeAuth === "function") {
        try {
          auth = authMod.initializeAuth(app, { persistence: authMod.browserSessionPersistence });
        } catch (_e) {
          auth = authMod.getAuth(app);
        }
      } else {
        auth = authMod.getAuth(app);
      }
      // BẮT BUỘC chờ Firebase khôi phục phiên đăng nhập cũ (sau khi tải lại trang).
      // Nếu không chờ: currentUser tạm thời = null → tổ bị cấp UID ẩn danh MỚI (mất tư cách thành viên,
      // gửi bài bị từ chối) và GV không gắn được bộ lắng nghe dữ liệu phòng.
      if (typeof auth.authStateReady === "function") {
        await auth.authStateReady();
      } else {
        await new Promise((resolve) => {
          const off = authMod.onAuthStateChanged(auth, () => {
            off();
            resolve();
          });
        });
      }
      db = fsMod.getFirestore(app);
      sdk = { appMod, authMod, fsMod };
      return sdk;
    }

    async function ensureSDK() {
      if (sdk && db && auth) return sdk;
      if (!sdkPromise) {
        sdkPromise = loadSDK().catch((err) => {
          sdkPromise = null;
          throw err;
        });
      }
      return sdkPromise;
    }

    function currentUser() {
      return auth ? auth.currentUser : null;
    }

    return {
      mode: "firebase",

      getUid() {
        return currentUser() ? currentUser().uid : null;
      },

      getCurrentUser() {
        return currentUser();
      },

      async init() {
        await ensureSDK();
        return { projectId: config.projectId };
      },

      async signInTeacherGoogle() {
        const { authMod } = await ensureSDK();
        const provider = new authMod.GoogleAuthProvider();
        const cred = await authMod.signInWithPopup(auth, provider);
        return cred.user;
      },

      async signInTeacherEmail(email, password) {
        const { authMod } = await ensureSDK();
        const cred = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
        return cred.user;
      },

      async signOut() {
        if (!auth) return;
        const { authMod } = await ensureSDK();
        await authMod.signOut(auth);
      },

      async ensureAnonymousAuth() {
        const { authMod } = await ensureSDK();
        if (auth.currentUser) return auth.currentUser;
        const cred = await authMod.signInAnonymously(auth);
        return cred.user;
      },

      async listTeacherRooms(uid) {
        const { fsMod } = await ensureSDK();
        const q = fsMod.query(fsMod.collection(db, "rooms"), fsMod.where("teacherId", "==", uid));
        const snap = await fsMod.getDocs(q);
        const list = [];
        for (const d of snap.docs) {
          let obsCode = "";
          try {
            const mSnap = await fsMod.getDoc(fsMod.doc(db, "rooms", d.id, "private", "teacherMeta"));
            if (mSnap.exists()) obsCode = mSnap.data().observerCode || "";
          } catch (_e) {}
          list.push({ roomId: d.id, ...d.data(), observerCode: obsCode });
        }
        list.sort((a, b) => {
          const ta = a.updatedAt && a.updatedAt.seconds ? a.updatedAt.seconds : 0;
          const tb = b.updatedAt && b.updatedAt.seconds ? b.updatedAt.seconds : 0;
          return tb - ta;
        });
        return list;
      },

      async createRoom(opts, uid) {
        const { fsMod } = await ensureSDK();
        const user = auth.currentUser;
        if (!user || user.isAnonymous) {
          throw new Error("Giáo viên cần đăng nhập Google hoặc Email/Mật khẩu trước khi tạo phòng trên Firebase.");
        }
        let roomCode = normalizeCode(opts.roomCode) || generateCode(6);
        while (roomCode.length < 6) roomCode += generateCode(1);
        let observerCode = normalizeCode(opts.observerCode) || generateCode(6);
        while (observerCode.length < 6 || observerCode === roomCode) {
          observerCode = generateCode(6);
        }

        const codeSnap = await fsMod.getDoc(fsMod.doc(db, "roomCodes", roomCode));
        if (codeSnap.exists()) roomCode = generateCode(6);
        const obsSnap = await fsMod.getDoc(fsMod.doc(db, "observerCodes", observerCode));
        if (obsSnap.exists() || observerCode === roomCode) observerCode = generateCode(6);

        const roomId = `rm_${roomCode.toLowerCase()}_${Math.random().toString(36).slice(2, 6)}`;
        const groups = Array.isArray(opts.groups) && opts.groups.length
          ? opts.groups.map((g) => String(g).trim().slice(0, 40)).filter(Boolean).slice(0, 24)
          : DEFAULT_GROUPS.slice();

        const ts = fsMod.serverTimestamp();
        const roomData = {
          roomId,
          roomCode,
          className: String(opts.className || "10A1").trim().slice(0, 60) || "10A1",
          roomTitle: String(opts.roomTitle || "Phòng thí nghiệm xác suất 10").trim().slice(0, 120),
          schoolName: String(opts.schoolName || "Trường PTDTNT THCS và THPT An Giang 1").trim().slice(0, 120),
          teacherId: uid,
          teacherName: String(opts.teacherName || user.displayName || user.email || "GV Toán 10").trim().slice(0, 80),
          coTeacherUids: [],
          groups,
          allowCustomGroup: opts.allowCustomGroup !== false,
          active: true,
          acceptSubmissions: true,
          shareClassSummary: opts.shareClassSummary !== false,
          theoryLockPolicy: "default-locked",
          defaultManualTrials: Math.max(10, Math.min(200, Math.floor(Number(opts.defaultManualTrials) || 60))),
          createdAt: ts,
          updatedAt: ts
        };

        await fsMod.setDoc(fsMod.doc(db, "rooms", roomId), roomData);
        await Promise.all([
          fsMod.setDoc(fsMod.doc(db, "rooms", roomId, "private", "teacherMeta"), {
            roomId,
            teacherId: uid,
            observerCode,
            updatedAt: ts
          }),
          fsMod.setDoc(fsMod.doc(db, "roomCodes", roomCode), {
            code: roomCode,
            roomId,
            className: roomData.className,
            roomTitle: roomData.roomTitle,
            teacherId: uid,
            active: true,
            updatedAt: ts
          }),
          fsMod.setDoc(fsMod.doc(db, "observerCodes", observerCode), {
            code: observerCode,
            roomId,
            className: roomData.className,
            roomTitle: roomData.roomTitle,
            teacherId: uid,
            active: true,
            updatedAt: ts
          })
        ]);

        const savedSnap = await fsMod.getDoc(fsMod.doc(db, "rooms", roomId));
        return { roomId, ...savedSnap.data(), observerCode };
      },

      async lookupRoomByCode(code, asObserver) {
        const { fsMod } = await ensureSDK();
        await this.ensureAnonymousAuth();
        const clean = normalizeCode(code);
        if (!clean || clean.length < 6) {
          throw new Error("Mã phòng phải gồm 6–8 ký tự chữ hoặc số.");
        }
        const col = asObserver ? "observerCodes" : "roomCodes";
        const codeSnap = await fsMod.getDoc(fsMod.doc(db, col, clean));
        if (!codeSnap.exists()) {
          throw new Error("Không tìm thấy phòng học với mã " + clean + ". Vui lòng kiểm tra lại mã do giáo viên cung cấp.");
        }
        const entry = codeSnap.data();
        if (!entry.active) {
          throw new Error("Phòng học này đã tạm đóng.");
        }
        const roomSnap = await fsMod.getDoc(fsMod.doc(db, "rooms", entry.roomId));
        if (!roomSnap.exists() || !roomSnap.data().active) {
          throw new Error("Phòng học không tồn tại hoặc đã đóng.");
        }
        return asObserver
          ? { roomId: roomSnap.id, ...roomSnap.data(), observerCode: clean }
          : { roomId: roomSnap.id, ...roomSnap.data() };
      },

      async joinRoomAsGroup(room, groupName, uid) {
        const { fsMod } = await ensureSDK();
        const cleanName = String(groupName || "").trim().slice(0, 60);
        if (!cleanName) throw new Error("Vui lòng chọn hoặc nhập tên tổ/nhóm.");
        const groupKey = slugifyGroupKey(cleanName);
        if (!room.allowCustomGroup && !room.groups.some((g) => slugifyGroupKey(g) === groupKey)) {
          throw new Error("Phòng này chỉ cho phép chọn tên tổ có sẵn trong danh sách.");
        }
        const mRef = fsMod.doc(db, "rooms", room.roomId, "members", uid);
        const existing = await fsMod.getDoc(mRef);
        const ts = fsMod.serverTimestamp();
        if (existing.exists()) {
          await fsMod.setDoc(mRef, {
            uid,
            roomId: room.roomId,
            role: "group",
            accessCode: room.roomCode,
            groupKey,
            groupName: cleanName,
            joinedAt: existing.data().joinedAt || ts,
            updatedAt: ts
          });
        } else {
          await fsMod.setDoc(mRef, {
            uid,
            roomId: room.roomId,
            role: "group",
            accessCode: room.roomCode,
            groupKey,
            groupName: cleanName,
            joinedAt: ts,
            updatedAt: ts
          });
        }
        return { room, groupKey, groupName: cleanName };
      },

      async joinRoomAsObserver(room, observerLabel, uid) {
        const { fsMod } = await ensureSDK();
        const cleanLabel = String(observerLabel || "Tổ Toán dự giờ").trim().slice(0, 60) || "Tổ Toán dự giờ";
        const mRef = fsMod.doc(db, "rooms", room.roomId, "members", uid);
        const existing = await fsMod.getDoc(mRef);
        const ts = fsMod.serverTimestamp();
        await fsMod.setDoc(mRef, {
          uid,
          roomId: room.roomId,
          role: "observer",
          accessCode: room.observerCode,
          groupKey: "",
          groupName: cleanLabel,
          joinedAt: existing.exists() ? (existing.data().joinedAt || ts) : ts,
          updatedAt: ts
        });
        return { room, observerLabel: cleanLabel };
      },

      async updateRoomSettings(roomId, patch, uid) {
        const { fsMod } = await ensureSDK();
        const rRef = fsMod.doc(db, "rooms", roomId);
        const snap = await fsMod.getDoc(rRef);
        if (!snap.exists()) throw new Error("Không tìm thấy phòng học.");
        const cur = snap.data();
        if (cur.teacherId !== uid) throw new Error("Chỉ giáo viên chủ phòng mới có quyền sửa cài đặt.");
        let obsCode = "";
        try {
          const mSnap = await fsMod.getDoc(fsMod.doc(db, "rooms", roomId, "private", "teacherMeta"));
          if (mSnap.exists()) obsCode = mSnap.data().observerCode || "";
        } catch (_e) {}
        const ts = fsMod.serverTimestamp();
        const next = { ...cur };
        ["acceptSubmissions", "shareClassSummary", "active", "allowCustomGroup", "roomTitle", "className", "groups", "defaultManualTrials"].forEach((k) => {
          if (patch[k] !== undefined) next[k] = patch[k];
        });
        next.updatedAt = ts;
        await fsMod.setDoc(rRef, next);
        const tasks = [
          fsMod.setDoc(fsMod.doc(db, "roomCodes", cur.roomCode), {
            code: cur.roomCode,
            roomId,
            className: next.className,
            roomTitle: next.roomTitle,
            teacherId: cur.teacherId,
            active: next.active,
            updatedAt: ts
          })
        ];
        if (obsCode) {
          tasks.push(
            fsMod.setDoc(fsMod.doc(db, "observerCodes", obsCode), {
              code: obsCode,
              roomId,
              className: next.className,
              roomTitle: next.roomTitle,
              teacherId: cur.teacherId,
              active: next.active,
              updatedAt: ts
            })
          );
        }
        await Promise.all(tasks);
        const updatedSnap = await fsMod.getDoc(rRef);
        return { roomId, ...updatedSnap.data(), observerCode: obsCode };
      },

      async submitStationResult(roomId, payload, uid, role) {
        if (role !== "group") {
          throw new Error("Chỉ tổ học sinh mới có quyền gửi kết quả.");
        }
        const { fsMod } = await ensureSDK();
        const sRef = fsMod.doc(db, "rooms", roomId, "submissions", payload.submissionId);
        const existing = await fsMod.getDoc(sRef);
        const ts = fsMod.serverTimestamp();
        const data = {
          ...payload,
          // Giữ nguyên UID của lần gửi đầu (rules cấm đổi) — máy/tab mới cùng tổ vẫn cập nhật được
          submitterUid: existing.exists() ? (existing.data().submitterUid || uid) : uid,
          revision: existing.exists() ? (Number(existing.data().revision) || 1) + 1 : 1,
          createdAt: existing.exists() ? existing.data().createdAt : ts,
          updatedAt: ts
        };
        await fsMod.setDoc(sRef, data);
        return { ...data, updatedAt: new Date().toISOString() };
      },

      async deleteSubmission(roomId, submissionId, _uid, role) {
        if (role !== "teacher") throw new Error("Chỉ giáo viên chủ phòng mới có quyền xóa.");
        const { fsMod } = await ensureSDK();
        await fsMod.deleteDoc(fsMod.doc(db, "rooms", roomId, "submissions", submissionId));
      },

      subscribeRoom(roomId, uid, role, callbacks) {
        let active = true;
        const unsubs = [];
        let cachedObsCode = "";
        ensureSDK()
          .then(async ({ fsMod }) => {
            if (!active) return;
            if (role === "teacher") {
              try {
                const mSnap = await fsMod.getDoc(fsMod.doc(db, "rooms", roomId, "private", "teacherMeta"));
                if (mSnap.exists()) cachedObsCode = mSnap.data().observerCode || "";
              } catch (_e) {}
            }
            const rRef = fsMod.doc(db, "rooms", roomId);
            const uRoom = fsMod.onSnapshot(
              rRef,
              (snap) => {
                if (!callbacks.onRoom) return;
                if (!snap.exists()) {
                  callbacks.onRoom(null);
                  return;
                }
                const data = { roomId: snap.id, ...snap.data() };
                if (role === "teacher" && cachedObsCode) data.observerCode = cachedObsCode;
                callbacks.onRoom(data);
              },
              (err) => {
                if (callbacks.onError) callbacks.onError(err);
              }
            );
            unsubs.push(uRoom);

            const subCol = fsMod.collection(db, "rooms", roomId, "submissions");
            const emitList = (snap) => {
              const list = [];
              snap.forEach((d) => list.push({ submissionId: d.id, ...d.data() }));
              if (callbacks.onSubmissions) callbacks.onSubmissions(list);
            };
            // Tổ HS khi GV tắt chia sẻ tổng hợp: nghe bài của TỔ MÌNH (theo groupKey — gồm cả bài do máy/tab trước của tổ gửi),
            // nếu bộ rules cũ chưa cho thì lùi về nghe theo submitterUid.
            const listenOwnOnly = () => {
              const gk = callbacks.groupKey ? slugifyGroupKey(callbacks.groupKey) : "";
              const byUid = () => {
                const u = fsMod.onSnapshot(
                  fsMod.query(subCol, fsMod.where("submitterUid", "==", uid)),
                  emitList,
                  (e2) => callbacks.onError && callbacks.onError(e2)
                );
                unsubs.push(u);
              };
              if (!gk) return byUid();
              const uGk = fsMod.onSnapshot(
                fsMod.query(subCol, fsMod.where("groupKey", "==", gk)),
                emitList,
                (e1) => {
                  if (e1 && e1.code === "permission-denied") byUid();
                  else if (callbacks.onError) callbacks.onError(e1);
                }
              );
              unsubs.push(uGk);
            };

            if (role === "group" && callbacks.restrictOwnOnly) {
              listenOwnOnly();
            } else {
              const uSubs = fsMod.onSnapshot(
                subCol,
                (snap) => {
                  if (callbacks.onOk) callbacks.onOk();
                  emitList(snap);
                },
                (err) => {
                  // Nếu GV vừa tắt shareClassSummary, fallback tự động sang lắng nghe chỉ bài của tổ mình
                  if (role === "group" && err && err.code === "permission-denied") {
                    listenOwnOnly();
                    return;
                  }
                  if (callbacks.onError) callbacks.onError(err);
                }
              );
              unsubs.push(uSubs);
            }

            // GV chủ phòng: nghe danh sách tổ đã vào phòng (kể cả tổ CHƯA gửi bài trạm nào)
            if (role === "teacher" && callbacks.onMembers) {
              const uMem = fsMod.onSnapshot(
                fsMod.collection(db, "rooms", roomId, "members"),
                (snap) => {
                  const list = [];
                  snap.forEach((d) => list.push({ uid: d.id, ...d.data() }));
                  callbacks.onMembers(list);
                },
                (err) => {
                  if (callbacks.onError) callbacks.onError(err);
                }
              );
              unsubs.push(uMem);
            }
          })
          .catch((err) => {
            if (callbacks.onError) callbacks.onError(err);
          });

        return () => {
          active = false;
          unsubs.forEach((fn) => {
            try { fn(); } catch (_e) {}
          });
        };
      }
    };
  }

  // ==================== BỘ ĐIỀU PHỐI ROOM SERVICE (SINGLETON) ====================
  const listeners = new Set();
  const demoAdapter = createLocalDemoAdapter();
  // 2 phiên Firebase tách biệt để GV và Tổ HS mở chung 1 trình duyệt (2 tab) không giẫm lên đăng nhập của nhau:
  //   fbAdapter        : Giáo viên (Google / Email) — nhớ đăng nhập lâu dài
  //   fbStudentAdapter : Tổ HS + Tổ GV dự giờ (ẩn danh) — mỗi tab một UID riêng, giữ nguyên khi tải lại trang
  let fbAdapter = null;
  let fbStudentAdapter = null;
  let activeUnsub = null;

  const state = {
    backendMode: "demo", // "demo" | "firebase"
    configSource: "none", // "none" | "localStorage" | "file"
    firebaseConfig: null,
    firebaseStatus: "unconfigured", // "unconfigured" | "connecting" | "connected" | "offline-fallback" | "error"
    firebaseError: "",
    isOnline: typeof navigator !== "undefined" ? navigator.onLine !== false : true,
    teacherUser: null, // Firebase teacher user (or demo teacher info)
    session: loadSession(), // { role: 'teacher'|'observer'|'group', roomId, roomCode, observerCode, groupKey, groupName, observerLabel, backend }
    room: null,
    teacherRooms: [],
    submissions: [],
    members: [], // Chỉ GV chủ phòng: danh sách tổ / người dự giờ đã vào phòng
    pendingCount: loadPendingQueue().length
  };

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_e) {
      return null;
    }
  }

  function saveSession(sess) {
    state.session = sess;
    try {
      if (sess) sessionStorage.setItem(SESSION_KEY, JSON.stringify(sess));
      else sessionStorage.removeItem(SESSION_KEY);
    } catch (_e) {}
  }

  function notify() {
    state.pendingCount = loadPendingQueue().length;
    listeners.forEach((fn) => {
      try { fn(getSnapshot()); } catch (_e) {}
    });
  }

  function getSnapshot() {
    return {
      ...state,
      isInRoom: !!(state.session && state.room)
    };
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function adapterFor(role) {
    if (state.backendMode === "firebase" && fbAdapter && state.firebaseStatus === "connected") {
      if (role === "group" || role === "observer") return fbStudentAdapter || fbAdapter;
      return fbAdapter;
    }
    return demoAdapter;
  }

  // Mặc định = phiên Giáo viên
  function getActiveAdapter() {
    return adapterFor("teacher");
  }

  function stopRoomSubscription() {
    if (activeUnsub) {
      try { activeUnsub(); } catch (_e) {}
      activeUnsub = null;
    }
  }

  function describeSyncError(err) {
    const code = err && err.code ? String(err.code) : "";
    const msg = err && err.message ? err.message : String(err || "Lỗi đồng bộ");
    if (code === "permission-denied" || /insufficient permissions/i.test(msg)) {
      return "Firestore từ chối quyền đọc/ghi (permission-denied). Kiểm tra: đã Publish bản firestore.rules mới nhất trên Firebase Console chưa, và tài khoản đang mở phòng có đúng là GV chủ phòng không.";
    }
    return msg;
  }

  function attachRoomSubscription(roomId, uid, role) {
    stopRoomSubscription();
    state.members = [];
    const adapter = adapterFor(role);
    activeUnsub = adapter.subscribeRoom(roomId, uid, role, {
      groupKey: role === "group" && state.session ? state.session.groupKey : "",
      onRoom(room) {
        state.room = room;
        notify();
      },
      onSubmissions(subs) {
        state.submissions = subs || [];
        notify();
      },
      onMembers(list) {
        state.members = list || [];
        notify();
      },
      onOk() {
        if (state.firebaseError) {
          state.firebaseError = "";
          notify();
        }
      },
      onError(err) {
        state.firebaseError = describeSyncError(err);
        notify();
      }
    });
  }

  async function initBackend() {
    const loaded = loadStoredConfig();
    state.firebaseConfig = loaded.config;
    state.configSource = loaded.source;

    if (!loaded.config) {
      state.backendMode = "demo";
      state.firebaseStatus = "unconfigured";
      state.firebaseError = "";
      fbAdapter = null;
      await restoreSessionIfAny();
      notify();
      return getSnapshot();
    }

    if (!state.isOnline) {
      state.backendMode = "demo";
      state.firebaseStatus = "offline-fallback";
      state.firebaseError = "Không có kết nối Internet — tạm giữ chế độ ngoại tuyến.";
      notify();
      return getSnapshot();
    }

    state.firebaseStatus = "connecting";
    state.firebaseError = "";
    notify();

    try {
      fbAdapter = createFirebaseAdapter(loaded.config, { appName: "ptn-xac-suat-10", persistence: "local" });
      fbStudentAdapter = createFirebaseAdapter(loaded.config, { appName: "ptn-xac-suat-10-to", persistence: "session" });
      await Promise.all([fbAdapter.init(), fbStudentAdapter.init()]);
      state.backendMode = "firebase";
      state.firebaseStatus = "connected";
      // Bản cũ từng đăng nhập ẩn danh cho Tổ HS trên chính phiên GV → dọn để không bị nhận nhầm là GV
      const tu = fbAdapter.getCurrentUser();
      if (tu && tu.isAnonymous) {
        try { await fbAdapter.signOut(); } catch (_e) {}
      }
      state.teacherUser = fbAdapter.getCurrentUser();
      await restoreSessionIfAny();
      await flushPendingQueue();
    } catch (err) {
      state.backendMode = "demo";
      state.firebaseStatus = "offline-fallback";
      state.firebaseError = err && err.message ? err.message : "Không thể tải Firebase SDK — chuyển về chế độ Offline/Demo.";
      fbAdapter = null;
      fbStudentAdapter = null;
    }
    notify();
    return getSnapshot();
  }

  async function restoreSessionIfAny() {
    const sess = state.session;
    if (!sess || !sess.roomId || !sess.role) return;
    if (sess.backend !== state.backendMode) {
      // Phiên trước thuộc chế độ khác → giữ sạch, không tự nối chéo
      saveSession(null);
      state.room = null;
      state.submissions = [];
      return;
    }
    const adapter = adapterFor(sess.role);
    let uid = adapter.getUid();
    if (!uid && state.backendMode === "firebase" && sess.role !== "teacher") {
      try {
        const u = await adapter.ensureAnonymousAuth();
        uid = u.uid;
      } catch (_e) {
        return;
      }
    }
    if (!uid) return;
    if (sess.role === "teacher") {
      try {
        state.teacherRooms = await adapter.listTeacherRooms(uid);
      } catch (_e) {}
    }
    // Firebase: tự ghi lại tư cách thành viên của phiên này (idempotent). Nhờ vậy sau khi tải lại trang,
    // đổi tab hay nâng cấp bản app, tổ vẫn gửi bài được và GV vẫn thấy tổ trong danh sách.
    if (state.backendMode === "firebase" && sess.role === "group" && sess.roomCode && sess.groupName) {
      try {
        const room = await adapter.lookupRoomByCode(sess.roomCode, false);
        await adapter.joinRoomAsGroup(room, sess.groupName, uid);
        state.room = room;
      } catch (err) {
        state.firebaseError = "Không vào lại được phòng: " + describeSyncError(err);
      }
    } else if (state.backendMode === "firebase" && sess.role === "observer" && sess.observerCode) {
      try {
        const room = await adapter.lookupRoomByCode(sess.observerCode, true);
        await adapter.joinRoomAsObserver(room, sess.observerLabel, uid);
        state.room = room;
      } catch (err) {
        state.firebaseError = "Không vào lại được phòng dự giờ: " + describeSyncError(err);
      }
    }
    attachRoomSubscription(sess.roomId, uid, sess.role);
  }

  // ==================== API NGHIỆP VỤ CÔNG KHAI ====================
  async function configureFirebase(rawOrObj) {
    const cfg = typeof rawOrObj === "string" ? parseFirebaseConfigInput(rawOrObj) : rawOrObj;
    if (!cfg) {
      throw new Error("Không đọc được cấu hình Firebase hợp lệ. Hãy dán đúng đoạn firebaseConfig từ Firebase Console.");
    }
    saveFirebaseConfig(cfg);
    leaveRoom();
    return await initBackend();
  }

  async function resetToOfflineDemo() {
    clearFirebaseConfig();
    leaveRoom();
    return await initBackend();
  }

  async function signInTeacherGoogle() {
    if (state.backendMode !== "firebase" || !fbAdapter) {
      throw new Error("Chưa kết nối Firebase thật. Ở chế độ Demo cục bộ, thầy có thể tạo phòng ngay không cần đăng nhập.");
    }
    const user = await fbAdapter.signInTeacherGoogle();
    state.teacherUser = user;
    state.teacherRooms = await fbAdapter.listTeacherRooms(user.uid);
    notify();
    return user;
  }

  async function signInTeacherEmail(email, password) {
    if (state.backendMode !== "firebase" || !fbAdapter) {
      throw new Error("Chưa kết nối Firebase thật.");
    }
    const user = await fbAdapter.signInTeacherEmail(email, password);
    state.teacherUser = user;
    state.teacherRooms = await fbAdapter.listTeacherRooms(user.uid);
    notify();
    return user;
  }

  async function signOutTeacher() {
    leaveRoom();
    if (fbAdapter && state.backendMode === "firebase") {
      await fbAdapter.signOut();
    }
    state.teacherUser = null;
    state.teacherRooms = [];
    notify();
  }

  async function refreshTeacherRooms() {
    const adapter = getActiveAdapter();
    const uid = adapter.getUid();
    if (!uid) {
      state.teacherRooms = [];
      notify();
      return [];
    }
    state.teacherRooms = state.backendMode === "demo"
      ? await demoAdapter.listAllDemoRooms()
      : await adapter.listTeacherRooms(uid);
    notify();
    return state.teacherRooms;
  }

  async function createRoom(opts) {
    const adapter = getActiveAdapter();
    let uid = adapter.getUid();
    if (state.backendMode === "demo") {
      const u = await demoAdapter.ensureTeacherAuth(opts && opts.teacherName);
      state.teacherUser = u;
      uid = u.uid;
    } else if (!uid || (state.teacherUser && state.teacherUser.isAnonymous)) {
      throw new Error("Vui lòng đăng nhập tài khoản Giáo viên (Google hoặc Email/Mật khẩu) trước khi tạo phòng Firebase.");
    }

    const room = await adapter.createRoom(opts || {}, uid);
    await refreshTeacherRooms();
    saveSession({
      role: "teacher",
      roomId: room.roomId,
      roomCode: room.roomCode,
      observerCode: room.observerCode,
      backend: state.backendMode
    });
    state.room = room;
    attachRoomSubscription(room.roomId, uid, "teacher");
    notify();
    return room;
  }

  async function selectTeacherRoom(roomId) {
    const adapter = getActiveAdapter();
    let uid = adapter.getUid();
    if (state.backendMode === "demo" && !uid) {
      const u = await demoAdapter.ensureTeacherAuth();
      state.teacherUser = u;
      uid = u.uid;
    }
    const rooms = await refreshTeacherRooms();
    const target = rooms.find((r) => r.roomId === roomId);
    if (!target) throw new Error("Không tìm thấy phòng đã chọn.");
    // Trong chế độ Demo cục bộ, cho phép GV mở lại phòng vừa tạo ở trình duyệt
    if (state.backendMode === "demo") {
      uid = target.teacherId;
      try { sessionStorage.setItem(SESSION_DEMO_UID, uid); } catch (_e) {}
    }
    saveSession({
      role: "teacher",
      roomId: target.roomId,
      roomCode: target.roomCode,
      observerCode: target.observerCode,
      backend: state.backendMode
    });
    state.room = target;
    attachRoomSubscription(target.roomId, uid, "teacher");
    notify();
    return target;
  }

  async function previewRoomByCode(code, asObserver) {
    const adapter = adapterFor(asObserver ? "observer" : "group");
    return await adapter.lookupRoomByCode(code, !!asObserver);
  }

  async function joinAsGroup(code, groupName) {
    const adapter = adapterFor("group");
    const u = await adapter.ensureAnonymousAuth();
    const room = await adapter.lookupRoomByCode(code, false);
    const res = await adapter.joinRoomAsGroup(room, groupName, u.uid);
    saveSession({
      role: "group",
      roomId: res.room.roomId,
      roomCode: res.room.roomCode,
      groupKey: res.groupKey,
      groupName: res.groupName,
      backend: state.backendMode
    });
    state.room = res.room;
    attachRoomSubscription(res.room.roomId, u.uid, "group");
    notify();
    return res;
  }

  async function joinAsObserver(observerCode, observerLabel) {
    const adapter = adapterFor("observer");
    const u = await adapter.ensureAnonymousAuth();
    const room = await adapter.lookupRoomByCode(observerCode, true);
    const res = await adapter.joinRoomAsObserver(room, observerLabel, u.uid);
    saveSession({
      role: "observer",
      roomId: res.room.roomId,
      observerCode: res.room.observerCode,
      observerLabel: res.observerLabel,
      backend: state.backendMode
    });
    state.room = res.room;
    attachRoomSubscription(res.room.roomId, u.uid, "observer");
    notify();
    return res;
  }

  function leaveRoom() {
    stopRoomSubscription();
    saveSession(null);
    state.room = null;
    state.submissions = [];
    state.members = [];
    notify();
  }

  async function updateRoomSettings(patch) {
    if (!state.session || state.session.role !== "teacher" || !state.room) {
      throw new Error("Chỉ giáo viên chủ phòng mới có quyền thay đổi cài đặt phòng.");
    }
    const adapter = getActiveAdapter();
    const uid = adapter.getUid();
    const updated = await adapter.updateRoomSettings(state.room.roomId, patch, uid);
    state.room = updated;
    await refreshTeacherRooms();
    notify();
    return updated;
  }

  async function submitStation(stationInput) {
    if (!state.session || state.session.role !== "group" || !state.room) {
      throw new Error("Bạn cần tham gia phòng học với tư cách Tổ học sinh để gửi kết quả.");
    }
    const payload = buildSubmissionPayload({
      ...stationInput,
      roomId: state.room.roomId,
      className: state.room.className,
      groupKey: state.session.groupKey,
      groupName: state.session.groupName
    });

    const adapter = adapterFor("group");
    const uid = adapter.getUid();

    // Nếu đang cấu hình Firebase nhưng mất mạng tạm thời → đưa vào hàng đợi offline
    if (state.backendMode === "firebase" && !state.isOnline) {
      const cnt = enqueuePendingSubmission(state.room.roomId, payload);
      notify();
      return { queuedOffline: true, pendingCount: cnt, payload };
    }

    try {
      const saved = await adapter.submitStationResult(state.room.roomId, payload, uid, state.session.role);
      removePendingKey(`${state.room.roomId}::${payload.submissionId}`);
      notify();
      return { queuedOffline: false, saved };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      if (state.backendMode === "firebase" && /network|offline|unavailable|failed to fetch/i.test(msg)) {
        const cnt = enqueuePendingSubmission(state.room.roomId, payload);
        notify();
        return { queuedOffline: true, pendingCount: cnt, payload, warning: msg };
      }
      throw err;
    }
  }

  async function flushPendingQueue() {
    const q = loadPendingQueue();
    if (!q.length || state.backendMode !== "firebase" || !fbAdapter || !state.isOnline) return 0;
    const ad = adapterFor("group");
    const u = await ad.ensureAnonymousAuth();
    let synced = 0;
    for (const item of q) {
      try {
        await ad.submitStationResult(item.roomId, item.payload, u.uid, "group");
        removePendingKey(item.key);
        synced++;
      } catch (_e) {}
    }
    notify();
    return synced;
  }

  async function deleteSubmission(submissionId) {
    if (!state.session || state.session.role !== "teacher" || !state.room) {
      throw new Error("Chỉ giáo viên chủ phòng mới có quyền xóa bản ghi.");
    }
    const adapter = getActiveAdapter();
    const uid = adapter.getUid();
    await adapter.deleteSubmission(state.room.roomId, submissionId, uid, "teacher");
    notify();
  }

  function getMyGroupSubmission(stationId) {
    if (!state.session || state.session.role !== "group") return null;
    const sid = makeSubmissionId(stationId, state.session.groupKey);
    return state.submissions.find((s) => s.submissionId === sid) || null;
  }

  function getMyGroupSubmissions() {
    if (!state.session || state.session.role !== "group") return [];
    return state.submissions.filter((s) => s.groupKey === state.session.groupKey);
  }

  function buildShareLink(kind) {
    if (!state.room) return "";
    try {
      const url = new URL(window.location.href);
      url.search = "";
      url.hash = "";
      if (kind === "observer") {
        url.searchParams.set("observe", state.room.observerCode);
      } else {
        url.searchParams.set("room", state.room.roomCode);
      }
      return url.toString();
    } catch (_e) {
      return kind === "observer" ? `?observe=${state.room.observerCode}` : `?room=${state.room.roomCode}`;
    }
  }

  // Theo dõi online/offline trình duyệt
  if (typeof window !== "undefined") {
    window.addEventListener("online", () => {
      state.isOnline = true;
      if (state.firebaseConfig && state.firebaseStatus !== "connected") {
        initBackend();
      } else {
        flushPendingQueue();
      }
      notify();
    });
    window.addEventListener("offline", () => {
      state.isOnline = false;
      notify();
    });
  }

  global.PROB_ROOM = {
    DEFAULT_GROUPS,
    VALID_STATIONS,
    slugifyGroupKey,
    normalizeCode,
    makeSubmissionId,
    formatTimeVN,
    formatDateTimeVN,
    isValidFirebaseConfig,
    parseFirebaseConfigInput,
    computeClassAggregation,
    buildAggregatedCSVRows,
    initBackend,
    getSnapshot,
    subscribe,
    configureFirebase,
    resetToOfflineDemo,
    signInTeacherGoogle,
    signInTeacherEmail,
    signOutTeacher,
    refreshTeacherRooms,
    createRoom,
    selectTeacherRoom,
    previewRoomByCode,
    joinAsGroup,
    joinAsObserver,
    leaveRoom,
    updateRoomSettings,
    submitStation,
    flushPendingQueue,
    deleteSubmission,
    getMyGroupSubmission,
    getMyGroupSubmissions,
    buildShareLink
  };
})(typeof window !== "undefined" ? window : globalThis);
