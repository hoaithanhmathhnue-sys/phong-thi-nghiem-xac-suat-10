/**
 * Vẽ biểu đồ HTML5 Canvas sắc nét (HD/Retina) và trực quan hóa dụng cụ 5 trạm
 */
(function (global) {
  "use strict";

  const DIE_PIPS = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
  };

  function renderDieHTML(val, colorClass, animate) {
    const on = new Set(DIE_PIPS[val] || [4]);
    let pips = "";
    for (let i = 0; i < 9; i++) {
      pips += `<span class="pip${on.has(i) ? " on" : ""}"></span>`;
    }
    return `<div class="die ${colorClass}${animate ? " roll" : ""}" aria-label="Xúc xắc ${val} chấm">${pips}</div>`;
  }

  function renderApparatus(container, stationId, lastTrial, animate, stationState) {
    if (!container) return;
    const anim = !!animate;

    if (stationId === "s1") {
      const c1 = lastTrial ? lastTrial.c1 : "S";
      const c2 = lastTrial ? lastTrial.c2 : "N";
      container.innerHTML = `
        <div class="apparatus-row">
          <div class="coin gold${anim ? " flip" : ""}">${c1}<small>Xu Vàng</small></div>
          <div class="coin silver${anim ? " flip" : ""}">${c2}<small>Xu Bạc</small></div>
        </div>
        <div class="badge badge-blue">${lastTrial ? lastTrial.label : "Bấm “Thử 1 lần” hoặc chọn cỡ mẫu để bắt đầu mô phỏng"}</div>
      `;
      return;
    }

    if (stationId === "s2") {
      const d1 = lastTrial ? lastTrial.d1 : 3;
      const d2 = lastTrial ? lastTrial.d2 : 4;
      container.innerHTML = `
        <div class="apparatus-row">
          ${renderDieHTML(d1, "red", anim)}
          <span style="font-weight:900;font-size:1.5rem;color:#334155;">+</span>
          ${renderDieHTML(d2, "blue", anim)}
          <span style="font-weight:900;font-size:1.5rem;color:#334155;">=</span>
          <span class="badge ${d1 + d2 === 7 ? "badge-blue" : d1 + d2 === 6 ? "badge-rose" : "badge-teal"}" style="font-size:1.25rem;padding:8px 16px;">${d1 + d2}</span>
        </div>
        <div class="badge badge-blue">${lastTrial ? lastTrial.label : "Phân biệt xúc xắc Đỏ và Xanh để thấy (i; j) khác (j; i)"}</div>
      `;
      return;
    }

    if (stationId === "s3") {
      const d1 = lastTrial ? lastTrial.d1 : 2;
      const d2 = lastTrial ? lastTrial.d2 : 3;
      const d3 = lastTrial ? lastTrial.d3 : 5;
      const s = d1 + d2 + d3;
      container.innerHTML = `
        <div class="apparatus-row">
          ${renderDieHTML(d1, "red", anim)}
          ${renderDieHTML(d2, "blue", anim)}
          ${renderDieHTML(d3, "amber", anim)}
          <span style="font-weight:900;font-size:1.4rem;color:#334155;">=</span>
          <span class="badge ${s === 10 ? "badge-blue" : s === 9 ? "badge-rose" : "badge-teal"}" style="font-size:1.25rem;padding:8px 16px;">${s}</span>
        </div>
        <div class="badge badge-blue">${lastTrial ? lastTrial.label : "Bài toán Galilei: so sánh Tổng 9 (25/216) và Tổng 10 (27/216)"}</div>
      `;
      return;
    }

    if (stationId === "s4") {
      const p1 = lastTrial ? lastTrial.pick1 : null;
      const p2 = lastTrial ? lastTrial.pick2 : null;
      const mode4 = (stationState && stationState.mode4) || "4B";
      const allBalls = [
        { id: "Đ1", cls: "red" },
        { id: "Đ2", cls: "red" },
        { id: "Đ3", cls: "red" },
        { id: "X1", cls: "blue" },
        { id: "X2", cls: "blue" }
      ];
      const urnHtml = allBalls
        .map((b) => {
          const picked = b.id === p1 || b.id === p2;
          return `<div class="ball ${b.cls}${picked ? " picked" : ""}">${b.id}</div>`;
        })
        .join("");

      container.innerHTML = `
        <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
          <span class="badge ${mode4 === "4A" ? "badge-teal" : "badge-blue"}">${
            mode4 === "4A"
              ? "Chế độ 4A: Rút đồng thời 2 bi (tính P hai bi đỏ)"
              : "Chế độ 4B: Rút lần lượt không hoàn lại (so sánh Bi 1 đỏ & Bi 2 đỏ)"
          }</span>
        </div>
        <div class="urn-box" aria-label="Hộp gồm 3 bi đỏ và 2 bi xanh">${urnHtml}</div>
        <div class="badge badge-blue">${
          lastTrial
            ? lastTrial.label
            : "Hộp có 3 bi đỏ (Đ1, Đ2, Đ3) và 2 bi xanh (X1, X2) — rút không hoàn lại"
        }</div>
      `;
      return;
    }

    if (stationId === "s5") {
      const n = (lastTrial && lastTrial.n) || global.PROB_LAB.STATIONS.s5.sim.classSize || 36;
      const counts = lastTrial ? lastTrial.counts : new Uint8Array(365);
      let cells = "";
      for (let d = 0; d < 365; d++) {
        const c = counts[d];
        const cls = c >= 2 ? "cal-day hit2" : c === 1 ? "cal-day hit1" : "cal-day";
        cells += `<span class="${cls}" title="Ngày thứ ${d + 1}: ${c} HS"></span>`;
      }
      container.innerHTML = `
        <div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center;">
          <span class="badge ${lastTrial && lastTrial.hasMatch ? "badge-rose" : "badge-blue"}">${
            lastTrial ? lastTrial.label : `Bảng lịch 365 ngày cho lớp ${n} học sinh (xanh: 1 HS · đỏ: ≥ 2 HS trùng ngày)`
          }</span>
        </div>
        <div class="calendar-grid" aria-label="Lịch 365 ngày mô phỏng trùng ngày sinh">${cells}</div>
      `;
    }
  }

  function setupCanvas(canvas) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(280, Math.floor(rect.width || 520));
    const h = Math.max(220, Math.floor(rect.height || 260));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    return { ctx, w, h };
  }

  function drawBarChart(canvas, categories, countsMap, total, showTheory) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const pad = { top: 28, right: 16, bottom: 44, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const freqs = categories.map((c) => (total > 0 ? (countsMap[c.key] || 0) / total : 0));
    let maxVal = 0.05;
    for (let i = 0; i < categories.length; i++) {
      if (freqs[i] > maxVal) maxVal = freqs[i];
      if (showTheory && categories[i].exact > maxVal) maxVal = categories[i].exact;
    }
    maxVal = Math.min(1, Math.ceil((maxVal * 1.18) * 20) / 20);
    if (maxVal < 0.2) maxVal = 0.2;

    // Gridlines
    ctx.font = '500 11px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const v = (maxVal * t) / ticks;
      const y = pad.top + plotH - (v / maxVal) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText((v * 100).toFixed(0) + "%", pad.left - 6, y);
    }

    // Bars
    const n = categories.length;
    const step = plotW / n;
    const barW = Math.max(10, Math.min(54, step * 0.64));

    for (let i = 0; i < n; i++) {
      const cat = categories[i];
      const f = freqs[i];
      const cx = pad.left + step * i + step / 2;
      const bh = (f / maxVal) * plotH;
      const y = pad.top + plotH - bh;

      ctx.fillStyle = cat.color || "#2563eb";
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(cx - barW / 2, y, barW, Math.max(1, bh), [5, 5, 0, 0]);
      } else {
        ctx.rect(cx - barW / 2, y, barW, Math.max(1, bh));
      }
      ctx.fill();

      // Label value
      if (total > 0 && (n <= 12 || cat.color !== "#64748b")) {
        ctx.fillStyle = "#0f172a";
        ctx.font = '700 10.5px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText((f * 100).toFixed(1).replace(".", ",") + "%", cx, y - 3);
      }

      // Theory marker line
      if (showTheory && typeof cat.exact === "number") {
        const ty = pad.top + plotH - (cat.exact / maxVal) * plotH;
        ctx.strokeStyle = "#0f766e";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - barW / 2 - 3, ty);
        ctx.lineTo(cx + barW / 2 + 3, ty);
        ctx.stroke();
      }

      // X axis label
      ctx.fillStyle = "#334155";
      ctx.font = n > 10 ? '500 10.5px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif' : '500 11px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      const maxLbl = n <= 2 ? 28 : n <= 4 ? 19 : 14;
      const lbl = cat.label.length > maxLbl ? cat.label.slice(0, maxLbl) + "…" : cat.label;
      ctx.fillText(lbl, cx, pad.top + plotH + 8);
    }

    // Axes
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(w - pad.right, pad.top + plotH);
    ctx.stroke();

    if (total === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = '500 13px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Chưa có lượt mô phỏng — bấm nút chạy ở trên", pad.left + plotW / 2, pad.top + plotH / 2);
    }
  }

  function drawLineChart(canvas, history, seriesDefs, showTheory, xLabelText) {
    if (!canvas) return;
    const { ctx, w, h } = setupCanvas(canvas);
    const pad = { top: 24, right: 18, bottom: 38, left: 48 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    // Determine Y range
    let minY = 1, maxY = 0;
    for (const pt of history) {
      for (const s of seriesDefs) {
        const v = pt.values[s.key];
        if (typeof v === "number" && Number.isFinite(v)) {
          if (v < minY) minY = v;
          if (v > maxY) maxY = v;
        }
      }
    }
    if (showTheory) {
      for (const s of seriesDefs) {
        if (typeof s.exact === "number") {
          if (s.exact < minY) minY = s.exact;
          if (s.exact > maxY) maxY = s.exact;
        }
      }
    }
    if (history.length === 0) {
      minY = 0;
      maxY = 1;
    } else {
      const span = Math.max(0.08, maxY - minY);
      minY = Math.max(0, Math.floor((minY - span * 0.25) * 20) / 20);
      maxY = Math.min(1, Math.ceil((maxY + span * 0.25) * 20) / 20);
      if (maxY - minY < 0.1) {
        minY = Math.max(0, minY - 0.05);
        maxY = Math.min(1, maxY + 0.05);
      }
    }

    // Horizontal grid
    ctx.font = '500 11px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = "#475569";
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    const ticks = 4;
    for (let t = 0; t <= ticks; t++) {
      const v = minY + ((maxY - minY) * t) / ticks;
      const y = pad.top + plotH - ((v - minY) / (maxY - minY)) * plotH;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText((v * 100).toFixed(1).replace(".", ",") + "%", pad.left - 6, y);
    }

    // Axes
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pad.left, pad.top);
    ctx.lineTo(pad.left, pad.top + plotH);
    ctx.lineTo(w - pad.right, pad.top + plotH);
    ctx.stroke();

    if (history.length === 0) {
      ctx.fillStyle = "#64748b";
      ctx.font = '500 13px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Đường tần suất cộng dồn sẽ hiện tại đây", pad.left + plotW / 2, pad.top + plotH / 2);
      return;
    }

    const maxX = Math.max(1, history[history.length - 1].n);
    const minX = history[0].n;
    const xCoord = (nVal, idx) => {
      if (history.length === 1) return pad.left + plotW / 2;
      if (maxX > minX) return pad.left + ((nVal - minX) / (maxX - minX)) * plotW;
      return pad.left + (idx / (history.length - 1)) * plotW;
    };
    const yCoord = (v) => pad.top + plotH - ((v - minY) / (maxY - minY)) * plotH;

    // Theory dashed lines
    if (showTheory) {
      ctx.save();
      ctx.setLineDash([6, 4]);
      for (const s of seriesDefs) {
        if (typeof s.exact !== "number") continue;
        const y = yCoord(s.exact);
        ctx.strokeStyle = s.color || "#0f766e";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Series polylines
    for (const s of seriesDefs) {
      ctx.strokeStyle = s.color || "#1d4ed8";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < history.length; i++) {
        const v = history[i].values[s.key];
        if (typeof v !== "number" || !Number.isFinite(v)) continue;
        const x = xCoord(history[i].n, i);
        const y = yCoord(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();

      // Dots if few points (e.g., 9 groups)
      if (history.length <= 15) {
        ctx.fillStyle = s.color || "#1d4ed8";
        for (let i = 0; i < history.length; i++) {
          const v = history[i].values[s.key];
          if (typeof v !== "number" || !Number.isFinite(v)) continue;
          const x = xCoord(history[i].n, i);
          const y = yCoord(v);
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // X ticks (start, mid, end)
    ctx.fillStyle = "#334155";
    ctx.font = '600 11px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(String(minX), pad.left, pad.top + plotH + 6);
    ctx.textAlign = "right";
    ctx.fillText(maxX.toLocaleString("vi-VN") + " lần", w - pad.right, pad.top + plotH + 6);
    if (xLabelText) {
      ctx.textAlign = "center";
      ctx.font = '500 11px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.fillText(xLabelText, pad.left + plotW / 2, pad.top + plotH + 20);
    }
  }

  function renderSampleSpaceHTML(stationId) {
    if (stationId === "s1") {
      return `
        <div class="table-wrap" style="margin-top:10px;">
          <table class="data-table">
            <thead><tr><th>Xu Vàng \\ Xu Bạc</th><th>S (Sấp)</th><th>N (Ngửa)</th></tr></thead>
            <tbody>
              <tr><th>S (Sấp)</th><td>(S; S)</td><td style="background:#dbeafe;font-weight:800;">(S; N) ✓</td></tr>
              <tr><th>N (Ngửa)</th><td style="background:#dbeafe;font-weight:800;">(N; S) ✓</td><td>(N; N)</td></tr>
            </tbody>
          </table>
        </div>
      `;
    }

    if (stationId === "s2") {
      let html = `<div class="grid-6x6">`;
      html += `<div class="g6-cell g6-head">Đ \\ X</div>`;
      for (let j = 1; j <= 6; j++) html += `<div class="g6-cell g6-head blue">${j}</div>`;
      for (let i = 1; i <= 6; i++) {
        html += `<div class="g6-cell g6-head red">${i}</div>`;
        for (let j = 1; j <= 6; j++) {
          const s = i + j;
          const cls = s === 7 ? " hl-b" : s === 6 ? " hl-a" : "";
          html += `<div class="g6-cell${cls}">(${i};${j})=${s}</div>`;
        }
      }
      html += `</div><div style="margin-top:8px;font-size:0.86rem;color:#334155;">Ô xanh lam: <b>6 cặp tổng 7</b> ($P=6/36=1/6$) · Ô hồng: <b>5 cặp tổng 6</b> ($P=5/36$).</div>`;
      return html;
    }

    if (stationId === "s3") {
      const gp = global.PROB_LAB.GALILEI_PARTITIONS;
      const mkRows = (arr) =>
        arr.map((r) => `<tr><td class="mono">${r.combo}</td><td><b>${r.perms}</b></td><td class="left">${r.note}</td></tr>`).join("");
      return `
        <div class="grid-2-eq" style="margin-top:10px;">
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th colspan="3">Tổng bằng 9 (6 bộ → 25 kết quả có thứ tự)</th></tr><tr><th>Bộ 3 số</th><th>Hoán vị</th><th class="left">Giải thích</th></tr></thead>
              <tbody>${mkRows(gp.sum9)}<tr><th>Tổng</th><th>25 / 216</th><th class="left">≈ 0,1157 (11,6%)</th></tr></tbody>
            </table>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th colspan="3">Tổng bằng 10 (6 bộ → 27 kết quả có thứ tự)</th></tr><tr><th>Bộ 3 số</th><th>Hoán vị</th><th class="left">Giải thích</th></tr></thead>
              <tbody>${mkRows(gp.sum10)}<tr><th>Tổng</th><th>27 / 216</th><th class="left">= 0,1250 (12,5%)</th></tr></tbody>
            </table>
          </div>
        </div>
      `;
    }

    if (stationId === "s4") {
      const balls = ["Đ1", "Đ2", "Đ3", "X1", "X2"];
      let cells = "";
      for (const b1 of balls) {
        for (const b2 of balls) {
          if (b1 === b2) continue;
          const r1 = b1.startsWith("Đ");
          const r2 = b2.startsWith("Đ");
          const bg = r1 && r2 ? "background:#ccfbf1;border-color:#0f766e;" : r2 ? "background:#dbeafe;border-color:#1d4ed8;" : r1 ? "background:#ffe4e6;border-color:#be123c;" : "";
          cells += `<div class="g6-cell" style="${bg}font-weight:700;">(${b1}; ${b2})</div>`;
        }
      }
      return `
        <div class="grid-5x4">${cells}</div>
        <div style="margin-top:8px;font-size:0.86rem;color:#334155;">
          Tổng $n(\\Omega)=5\\times 4 = 20$ cặp đồng khả năng: <b>6 cặp (Đ; Đ)</b> nền ngọc · <b>6 cặp (Đ; X)</b> nền hồng · <b>6 cặp (X; Đ)</b> nền lam · <b>2 cặp (X; X)</b> nền trắng.<br/>
          → Bi 1 đỏ: $6+6=12$ cặp ($12/20=3/5$). Bi 2 đỏ: $6+6=12$ cặp ($12/20=3/5$). Cả hai bi đỏ: $6/20 = C_3^2/C_5^2 = 3/10$.
        </div>
      `;
    }

    if (stationId === "s5") {
      const n = global.PROB_LAB.STATIONS.s5.sim.classSize || 36;
      const p36 = global.PROB_LAB.birthdayExactProb(36);
      const p35 = global.PROB_LAB.birthdayExactProb(35);
      const pCur = global.PROB_LAB.birthdayExactProb(n);
      return `
        <div class="notice notice-info" style="margin-top:10px;">
          <b>Hướng dẫn bấm máy Casio fx-580VN X:</b><br/>
          ${n <= 39
            ? `Với $n = ${n}$, máy vẫn tính trực tiếp được $365^{${n}}$ vì còn nhỏ hơn $10^{100}$. Để dễ viết vào sổ, có thể tính tích xác suất biến cố đối:`
            : `Với $n = ${n}$, $365^{${n}}$ vượt $10^{100}$ nên máy báo Math ERROR. Thay vào đó, tính tích xác suất biến cố đối:`}
          $$P(\\overline{A}) = \\prod_{k=0}^{${n - 1}} \\frac{365 - k}{365} = \\frac{365}{365}\\cdot\\frac{364}{365}\\cdots\\frac{${365 - n + 1}}{365} \\approx ${global.PROB_LAB.formatVN(1 - pCur, 4)}$$
          Từ đó $P(A) = 1 - P(\\overline{A}) \\approx ${global.PROB_LAB.formatVN(pCur, 4)}$. Đối chiếu hai lớp thực nghiệm: <b>10A1 (36 HS): ${global.PROB_LAB.formatPct(p36, 1)}</b> · <b>10A3 (35 HS): ${global.PROB_LAB.formatPct(p35, 1)}</b>.
        </div>
      `;
    }

    return "";
  }

  global.PROB_CHARTS = {
    renderApparatus,
    drawBarChart,
    drawLineChart,
    renderSampleSpaceHTML
  };
})(typeof window !== "undefined" ? window : globalThis);
