/**
 * Engine Mô phỏng 3D WebGL (Three.js) trực quan cho đủ 5 trạm Phòng Thí Nghiệm Xác Suất 10
 * Hỗ trợ xoay góc nhìn 3D bằng chuột/cảm ứng, đổ bóng thật, hoạt ảnh vật lý mượt mà, 100% ngoại tuyến.
 */
(function (global) {
  "use strict";

  let activeInstance = null;

  // ================= TEXTURE HELPERS (VIETNAMESE-SAFE) =================
  function createDieFaceTexture(num, bgHex, borderHex, pipHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");

    // Nền bóng có viền bo góc
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, bgHex);
    grad.addColorStop(1, borderHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 240, 240);

    // Tọa độ các chấm chuẩn
    const coords = {
      1: [[128, 128]],
      2: [[68, 68], [188, 188]],
      3: [[68, 68], [128, 128], [188, 188]],
      4: [[68, 68], [188, 68], [68, 188], [188, 188]],
      5: [[68, 68], [188, 68], [128, 128], [68, 188], [188, 188]],
      6: [[68, 62], [188, 62], [68, 128], [188, 128], [68, 194], [188, 194]]
    }[num] || [[128, 128]];

    for (const [x, y] of coords) {
      ctx.beginPath();
      ctx.arc(x, y + 3, 24, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fillStyle = pipHex || "#ffffff";
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createCoinFaceTexture(letter, subLabel, mainHex, darkHex, textHex) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext("2d");

    const grad = ctx.createRadialGradient(96, 86, 18, 128, 128, 128);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.22, mainHex);
    grad.addColorStop(1, darkHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.beginPath();
    ctx.arc(128, 128, 114, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.65)";
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.2)";
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = textHex;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '800 96px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(letter, 128, 114);
    ctx.font = '700 28px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText(subLabel, 128, 178);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createBallTexture(label, lightHex, mainHex, darkHex) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext("2d");

    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, lightHex);
    grad.addColorStop(0.5, mainHex);
    grad.addColorStop(1, darkHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    // Hai đĩa trắng đối diện trên mặt cầu in nhãn Đ1, Đ2, X1...
    for (const cx of [128, 384]) {
      ctx.beginPath();
      ctx.arc(cx, 128, 52, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.94)";
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = '800 44px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.fillText(label, cx, 130);
    }

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  function createMonthDialTexture() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 1024;
    const ctx = c.getContext("2d");
    const cx = 512, cy = 512;

    ctx.fillStyle = "#0f1f3a";
    ctx.fillRect(0, 0, 1024, 1024);

    // 12 cung tháng
    for (let m = 0; m < 12; m++) {
      const a0 = (m / 12) * Math.PI * 2 - Math.PI / 2;
      const a1 = ((m + 1) / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 480, a0, a1);
      ctx.closePath();
      ctx.fillStyle = m % 2 === 0 ? "#162d54" : "#1e3a68";
      ctx.fill();
      ctx.strokeStyle = "rgba(148,163,184,0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();

      const amid = (a0 + a1) / 2;
      const rx = cx + Math.cos(amid) * 395;
      const ry = cy + Math.sin(amid) * 395;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = '700 32px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`Th.${m + 1}`, 0, 0);
      ctx.restore();
    }

    // Vòng trong
    ctx.beginPath();
    ctx.arc(cx, cy, 315, 0, Math.PI * 2);
    ctx.fillStyle = "#0b162a";
    ctx.fill();
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.fillStyle = "#bae6fd";
    ctx.font = '700 40px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("365 NGÀY", cx, cy - 18);
    ctx.fillStyle = "#94a3b8";
    ctx.font = '600 26px "Be Vietnam Pro", "Segoe UI", Arial, sans-serif';
    ctx.fillText("Vòng tròn ngày sinh", cx, cy + 28);

    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
  }

  // Quaternion chính xác để mặt số `val` nằm ngửa phẳng hoàn toàn lên trên (+Y)
  // BoxGeometry face order: 0:+X(3), 1:-X(4), 2:+Y(1), 3:-Y(6), 4:+Z(2), 5:-Z(5)
  const DIE_TARGET_ROT = {
    1: [0, 0, 0],
    6: [Math.PI, 0, 0],
    2: [-Math.PI / 2, 0, 0],
    5: [Math.PI / 2, 0, 0],
    3: [0, 0, Math.PI / 2],
    4: [0, 0, -Math.PI / 2]
  };

  function makeDieTargetQuaternion(val, yaw) {
    const [rx, ry, rz] = DIE_TARGET_ROT[val] || [0, 0, 0];
    const qFace = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, "XYZ"));
    const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw || 0);
    // Nhân trái qYaw để xoay ngang quanh trục thẳng đứng thế giới (+Y) -> tuyệt đối không nghiêng mặt đáy!
    return qYaw.multiply(qFace);
  }

  // Hàm đỡ chính xác (support height) của hình lập phương cạnh 2h theo quaternion -> tuyệt đối không đâm xuyên sàn
  function cubeSupportHeight(quat, halfSize) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(quat).elements;
    // Hàng Y của ma trận xoay 3x3 là (m[1], m[5], m[9])
    return halfSize * (Math.abs(m[1]) + Math.abs(m[5]) + Math.abs(m[9]));
  }

  // Hàm đỡ chính xác của hình trụ đồng xu (bán kính r, nửa chiều dày hh)
  function coinSupportHeight(quat, radius, halfThick) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(quat).elements;
    const ny = Math.min(1, Math.abs(m[5]));
    return halfThick * ny + radius * Math.sqrt(Math.max(0, 1 - ny * ny));
  }

  function makeDieMesh(bgHex, darkHex) {
    const faceOrder = [3, 4, 1, 6, 2, 5]; // đối diện chuẩn: 3-4, 1-6, 2-5
    const mats = faceOrder.map((n) => {
      const tex = createDieFaceTexture(n, bgHex, darkHex, "#ffffff");
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.28, metalness: 0.08 });
    });
    const geo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
    const mesh = new THREE.Mesh(geo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeCoinMesh(mainHex, darkHex, textHex) {
    const edgeMat = new THREE.MeshStandardMaterial({ color: darkHex, metalness: 0.82, roughness: 0.25 });
    const topMat = new THREE.MeshStandardMaterial({
      map: createCoinFaceTexture("S", "SẤP", mainHex, darkHex, textHex),
      metalness: 0.65,
      roughness: 0.28
    });
    const botMat = new THREE.MeshStandardMaterial({
      map: createCoinFaceTexture("N", "NGỬA", mainHex, darkHex, textHex),
      metalness: 0.65,
      roughness: 0.28
    });
    const geo = new THREE.CylinderGeometry(1.05, 1.05, 0.16, 48);
    const mesh = new THREE.Mesh(geo, [edgeMat, topMat, botMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function makeGlowRing(colorHex, radius) {
    const geo = new THREE.RingGeometry(radius, radius + 0.18, 48);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.02;
    return mesh;
  }

  // ================= MAIN 3D STAGE CONTROLLER =================
  function disposeActive() {
    if (!activeInstance) return;
    try {
      activeInstance.dispose();
    } catch (_e) {}
    activeInstance = null;
  }

  function mount3DStage(container, stationId, lastTrial, animate, stationState) {
    disposeActive();
    if (!container) return false;
    if (typeof THREE === "undefined") return false;

    const mode4 = (stationState && stationState.mode4) || "4B";
    const stationHint =
      stationId === "s1"
        ? "3D WebGL · 2 Đồng xu kim loại (Vàng & Bạc)"
        : stationId === "s2"
        ? "3D WebGL · 2 Xúc xắc phân biệt màu (Đỏ & Xanh)"
        : stationId === "s3"
        ? "3D WebGL · 3 Xúc xắc Bài toán Galilei (Đỏ · Xanh · Vàng)"
        : stationId === "s4"
        ? `3D WebGL · Hộp kính 5 bi (${mode4 === "4A" ? "Rút đồng thời" : "Rút lần lượt không hoàn lại"})`
        : `3D WebGL · Vòng tròn 365 ngày sinh (Lớp ${(lastTrial && lastTrial.n) || global.PROB_LAB.STATIONS.s5.sim.classSize} HS)`;

    const resultText = lastTrial
      ? lastTrial.label
      : stationId === "s1"
      ? "Kéo chuột để xoay 3D · Bấm “Thử 1 lần” để tung đồng xu 3D"
      : stationId === "s2"
      ? "Kéo chuột để xoay 3D · Bấm “Thử 1 lần” để gieo 2 xúc xắc 3D"
      : stationId === "s3"
      ? "Kéo chuột để xoay 3D · Gieo 3 xúc xắc đối chiếu Tổng 9 và Tổng 10"
      : stationId === "s4"
      ? "Kéo chuột để xoay 3D · Quan sát 2 bi rút ra từ hộp kính không hoàn lại"
      : "Kéo chuột để xoay 3D · Cột đỏ cao đánh dấu ngày sinh có ≥ 2 bạn trùng nhau";

    container.innerHTML = `
      <div class="lab3d-hud-top">
        <span class="lab3d-pill">${stationHint}</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="lab3d-cam-btn" id="btnCamIso">Góc 3D chuẩn</button>
          <button type="button" class="lab3d-cam-btn" id="btnCamTop">Nhìn từ trên</button>
        </div>
      </div>
      <canvas class="lab3d-canvas" aria-label="Khung mô phỏng 3D tương tác"></canvas>
      <div class="lab3d-hud-bottom">
        <div class="lab3d-result-banner">${resultText}</div>
        <span class="lab3d-pill" style="font-size:0.76rem;opacity:0.9;">Kéo chuột để xoay góc nhìn 3D</span>
      </div>
    `;

    const canvas = container.querySelector("canvas.lab3d-canvas");
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch (_err) {
      return false;
    }

    const rect = canvas.getBoundingClientRect();
    const width = Math.max(300, Math.floor(rect.width || 720));
    const height = Math.max(280, Math.floor(rect.height || 330));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();

    // Camera quỹ đạo tương tác
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    const orbit = {
      theta: 0.32,
      phi: stationId === "s5" ? 0.88 : 0.78,
      radius: stationId === "s5" ? 8.8 : stationId === "s4" ? 8.4 : 7.6,
      targetY: stationId === "s4" ? 1.15 : 0.45
    };
    const updateCamera = () => {
      const sinP = Math.sin(orbit.phi);
      camera.position.set(
        orbit.radius * sinP * Math.sin(orbit.theta),
        orbit.targetY + orbit.radius * Math.cos(orbit.phi),
        orbit.radius * sinP * Math.cos(orbit.theta)
      );
      camera.lookAt(0, orbit.targetY, 0);
    };
    updateCamera();

    // Ánh sáng phòng thí nghiệm 3 điểm
    scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x0f172a, 0.95));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.15);
    keyLight.position.set(5.5, 9.5, 5.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 26;
    const dCam = 6.5;
    keyLight.shadow.camera.left = -dCam;
    keyLight.shadow.camera.right = dCam;
    keyLight.shadow.camera.top = dCam;
    keyLight.shadow.camera.bottom = -dCam;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Mặt bàn thí nghiệm 3D có viền và lưới nhẹ
    const tableGeo = new THREE.CylinderGeometry(5.4, 5.6, 0.36, 64);
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x102a46, roughness: 0.72, metalness: 0.14 });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.y = -0.18;
    table.receiveShadow = true;
    scene.add(table);

    const ringBorder = new THREE.Mesh(
      new THREE.TorusGeometry(5.38, 0.06, 12, 72),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.55, roughness: 0.3 })
    );
    ringBorder.rotation.x = Math.PI / 2;
    ringBorder.position.y = 0.01;
    scene.add(ringBorder);

    const grid = new THREE.GridHelper(8.2, 16, 0x38bdf8, 0x1e3a5f);
    grid.position.y = 0.005;
    grid.material.opacity = 0.25;
    grid.material.transparent = true;
    scene.add(grid);

    // ================= XÂY DỰNG VẬT THỂ 3D THEO TỪNG TRẠM =================
    let animUpdate = null;
    const startTime = performance.now();
    const animDuration = animate ? 920 : 0;

    if (stationId === "s1") {
      const c1Val = lastTrial ? lastTrial.c1 : "S";
      const c2Val = lastTrial ? lastTrial.c2 : "N";
      const coinGold = makeCoinMesh("#facc15", "#a16207", "#422006");
      const coinSilver = makeCoinMesh("#e2e8f0", "#64748b", "#0f172a");
      coinGold.position.set(-1.55, 0.09, 0);
      coinSilver.position.set(1.55, 0.09, 0);
      scene.add(coinGold, coinSilver);

      if (c1Val !== c2Val) {
        scene.add(makeGlowRing(0x38bdf8, 1.18).translateX(-1.55));
        scene.add(makeGlowRing(0x38bdf8, 1.18).translateX(1.55));
      }

      const endX1 = c1Val === "S" ? 0 : Math.PI;
      const endX2 = c2Val === "S" ? 0 : Math.PI;
      const qEnd1 = new THREE.Quaternion().setFromEuler(new THREE.Euler(endX1, 0, 0, "XYZ"));
      const qEnd2 = new THREE.Quaternion().setFromEuler(new THREE.Euler(endX2, 0, 0, "XYZ"));

      animUpdate = (elapsed) => {
        if (animDuration > 0 && elapsed < animDuration) {
          const t = elapsed / animDuration;
          const arc1 = Math.sin(Math.PI * t) * 2.4;
          const arc2 = Math.sin(Math.PI * Math.min(1, t * 1.04)) * 2.2;
          const bounce = t > 0.78 ? Math.abs(Math.sin(((t - 0.78) / 0.22) * Math.PI)) * 0.26 : 0;
          coinGold.quaternion.setFromEuler(new THREE.Euler(endX1 + (1 - t) * Math.PI * 8, 0, (1 - t) * 0.9, "XYZ"));
          coinSilver.quaternion.setFromEuler(new THREE.Euler(endX2 + (1 - t) * Math.PI * 10, 0, -(1 - t) * 0.8, "XYZ"));
          coinGold.position.y = coinSupportHeight(coinGold.quaternion, 1.05, 0.08) + arc1 + bounce;
          coinSilver.position.y = coinSupportHeight(coinSilver.quaternion, 1.05, 0.08) + arc2 + bounce;
        } else {
          coinGold.quaternion.copy(qEnd1);
          coinSilver.quaternion.copy(qEnd2);
          coinGold.position.y = 0.085;
          coinSilver.position.y = 0.085;
        }
      };
      animUpdate(animDuration > 0 ? 0 : 9999);
    } else if (stationId === "s2") {
      const d1 = lastTrial ? lastTrial.d1 : 3;
      const d2 = lastTrial ? lastTrial.d2 : 4;
      const dieRed = makeDieMesh("#ef4444", "#991b1b");
      const dieBlue = makeDieMesh("#3b82f6", "#1e3a8a");
      dieRed.position.set(-1.35, 0.59, 0.15);
      dieBlue.position.set(1.35, 0.59, -0.15);
      scene.add(dieRed, dieBlue);

      const sum = d1 + d2;
      if (sum === 7 || sum === 6) {
        const ring = makeGlowRing(sum === 7 ? 0x38bdf8 : 0xf43f5e, 2.35);
        scene.add(ring);
      }

      const qEndRed = makeDieTargetQuaternion(d1, 0.18);
      const qEndBlue = makeDieTargetQuaternion(d2, -0.22);
      const qSpin = new THREE.Quaternion();
      const eulerSpin = new THREE.Euler();

      animUpdate = (elapsed) => {
        if (animDuration > 0 && elapsed < animDuration) {
          const t = elapsed / animDuration;
          const ease = 1 - Math.pow(1 - t, 3);
          const hop = Math.abs(Math.sin(t * Math.PI * 2.5)) * (1 - t) * 2.1;

          eulerSpin.set((1 - ease) * Math.PI * 6, (1 - ease) * 2.2, (1 - ease) * Math.PI * 4);
          qSpin.setFromEuler(eulerSpin);
          dieRed.quaternion.copy(qSpin).multiply(qEndRed);
          dieRed.position.set(-1.35 - (1 - ease) * 1.4, cubeSupportHeight(dieRed.quaternion, 0.59) + hop, 0.15 + (1 - ease) * 0.8);

          eulerSpin.set((1 - ease) * Math.PI * 5, -(1 - ease) * 2.0, (1 - ease) * Math.PI * 6);
          qSpin.setFromEuler(eulerSpin);
          dieBlue.quaternion.copy(qSpin).multiply(qEndBlue);
          dieBlue.position.set(1.35 + (1 - ease) * 1.4, cubeSupportHeight(dieBlue.quaternion, 0.59) + hop * 0.9, -0.15 - (1 - ease) * 0.7);
        } else {
          dieRed.quaternion.copy(qEndRed);
          dieBlue.quaternion.copy(qEndBlue);
          dieRed.position.set(-1.35, 0.59, 0.15);
          dieBlue.position.set(1.35, 0.59, -0.15);
        }
      };
      animUpdate(animDuration > 0 ? 0 : 9999);
    } else if (stationId === "s3") {
      const d1 = lastTrial ? lastTrial.d1 : 2;
      const d2 = lastTrial ? lastTrial.d2 : 3;
      const d3 = lastTrial ? lastTrial.d3 : 5;
      const dieRed = makeDieMesh("#ef4444", "#991b1b");
      const dieBlue = makeDieMesh("#3b82f6", "#1e3a8a");
      const dieAmber = makeDieMesh("#f59e0b", "#b45309");
      const targets = [
        { mesh: dieRed, pos: [-1.65, 0.59, 0.55], qEnd: makeDieTargetQuaternion(d1, 0.2) },
        { mesh: dieBlue, pos: [1.65, 0.59, 0.55], qEnd: makeDieTargetQuaternion(d2, -0.25) },
        { mesh: dieAmber, pos: [0, 0.59, -1.25], qEnd: makeDieTargetQuaternion(d3, 0.12) }
      ];
      targets.forEach((o) => scene.add(o.mesh));

      const sum = d1 + d2 + d3;
      if (sum === 10 || sum === 9) {
        scene.add(makeGlowRing(sum === 10 ? 0x38bdf8 : 0xf43f5e, 2.75));
      }

      const qSpin = new THREE.Quaternion();
      const eulerSpin = new THREE.Euler();
      animUpdate = (elapsed) => {
        if (animDuration > 0 && elapsed < animDuration) {
          const t = elapsed / animDuration;
          const ease = 1 - Math.pow(1 - t, 3);
          const hop = Math.abs(Math.sin(t * Math.PI * 2.5)) * (1 - t) * 2.2;
          targets.forEach((o, idx) => {
            eulerSpin.set((1 - ease) * Math.PI * (5 + idx), (1 - ease) * 2.6, (1 - ease) * Math.PI * (4 + idx));
            qSpin.setFromEuler(eulerSpin);
            o.mesh.quaternion.copy(qSpin).multiply(o.qEnd);
            o.mesh.position.set(
              o.pos[0] * (0.4 + 0.6 * ease),
              cubeSupportHeight(o.mesh.quaternion, 0.59) + hop * (0.85 + idx * 0.12),
              o.pos[2] * (0.4 + 0.6 * ease)
            );
          });
        } else {
          targets.forEach((o) => {
            o.mesh.quaternion.copy(o.qEnd);
            o.mesh.position.set(o.pos[0], 0.59, o.pos[2]);
          });
        }
      };
      animUpdate(animDuration > 0 ? 0 : 9999);
    } else if (stationId === "s4") {
      // Hộp kính trụ trong suốt ở bên trái + 2 bệ đặt bi rút ra ở bên phải
      const urnX = -1.65;
      const urnBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.42, 1.48, 0.18, 48),
        new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5, roughness: 0.35 })
      );
      urnBase.position.set(urnX, 0.09, 0);
      urnBase.receiveShadow = true;
      scene.add(urnBase);

      const glassMat = new THREE.MeshStandardMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.24,
        roughness: 0.08,
        metalness: 0.15,
        side: THREE.DoubleSide,
        depthWrite: false
      });
      const glassWall = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 2.35, 48, 1, true), glassMat);
      glassWall.position.set(urnX, 1.32, 0);
      scene.add(glassWall);

      const rimTop = new THREE.Mesh(
        new THREE.TorusGeometry(1.36, 0.045, 12, 48),
        new THREE.MeshStandardMaterial({ color: 0xe0f2fe, metalness: 0.4, roughness: 0.2 })
      );
      rimTop.rotation.x = Math.PI / 2;
      rimTop.position.set(urnX, 2.5, 0);
      scene.add(rimTop);

      // 2 bệ đặt bi đã rút (Lần 1 & Lần 2)
      const pedPositions = [
        [1.15, 0.12, 0.55],
        [2.75, 0.12, -0.35]
      ];
      pedPositions.forEach(([px, py, pz], idx) => {
        const ped = new THREE.Mesh(
          new THREE.CylinderGeometry(0.64, 0.72, 0.24, 32),
          new THREE.MeshStandardMaterial({ color: idx === 0 ? 0x1e40af : 0x0f766e, roughness: 0.35, metalness: 0.3 })
        );
        ped.position.set(px, py, pz);
        ped.receiveShadow = true;
        scene.add(ped);
      });

      const ballSpecs = [
        { id: "Đ1", red: true, rest: [urnX - 0.52, 0.56, 0.36] },
        { id: "Đ2", red: true, rest: [urnX + 0.48, 0.56, 0.42] },
        { id: "Đ3", red: true, rest: [urnX, 0.56, -0.52] },
        { id: "X1", red: false, rest: [urnX - 0.35, 1.24, -0.1] },
        { id: "X2", red: false, rest: [urnX + 0.38, 1.24, 0.12] }
      ];

      const p1Id = lastTrial ? lastTrial.pick1 : null;
      const p2Id = lastTrial ? lastTrial.pick2 : null;
      const ballMeshes = ballSpecs.map((spec) => {
        const tex = spec.red
          ? createBallTexture(spec.id, "#fca5a5", "#dc2626", "#7f1d1d")
          : createBallTexture(spec.id, "#93c5fd", "#2563eb", "#1e3a8a");
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 32, 24),
          new THREE.MeshStandardMaterial({ map: tex, roughness: 0.2, metalness: 0.12 })
        );
        mesh.castShadow = true;
        mesh.position.set(spec.rest[0], spec.rest[1], spec.rest[2]);
        scene.add(mesh);
        return { spec, mesh };
      });

      const target1 = [pedPositions[0][0], 0.66, pedPositions[0][2]];
      const target2 = [pedPositions[1][0], 0.66, pedPositions[1][2]];

      animUpdate = (elapsed) => {
        const idleT = elapsed * 0.002;
        ballMeshes.forEach(({ spec, mesh }, idx) => {
          const isP1 = spec.id === p1Id;
          const isP2 = spec.id === p2Id;
          if (!isP1 && !isP2) {
            mesh.position.set(spec.rest[0], spec.rest[1] + Math.sin(idleT + idx) * 0.03, spec.rest[2]);
            mesh.rotation.y = idleT * 0.4 + idx;
            return;
          }
          const dest = isP1 ? target1 : target2;
          if (animDuration > 0 && elapsed < animDuration) {
            const raw = isP1 ? Math.min(1, elapsed / (animDuration * 0.65)) : Math.max(0, (elapsed - animDuration * 0.3) / (animDuration * 0.7));
            const t = Math.min(1, raw);
            const ease = 1 - Math.pow(1 - t, 3);
            const lift = Math.sin(Math.PI * t) * 2.6;
            mesh.position.set(
              spec.rest[0] + (dest[0] - spec.rest[0]) * ease,
              spec.rest[1] + (dest[1] - spec.rest[1]) * ease + lift,
              spec.rest[2] + (dest[2] - spec.rest[2]) * ease
            );
            mesh.rotation.y = ease * Math.PI * 2;
          } else {
            mesh.position.set(dest[0], dest[1], dest[2]);
            mesh.rotation.y = 0.25;
          }
        });
      };
      animUpdate(animDuration > 0 ? 0 : 9999);
    } else if (stationId === "s5") {
      // Vòng tròn lịch 365 ngày 3D nổi
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(3.45, 3.55, 0.14, 64),
        [
          new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.4, roughness: 0.4 }),
          new THREE.MeshStandardMaterial({ map: createMonthDialTexture(), roughness: 0.55 }),
          new THREE.MeshStandardMaterial({ color: 0x0f172a })
        ]
      );
      dial.position.y = 0.08;
      dial.receiveShadow = true;
      scene.add(dial);

      const counts = lastTrial ? lastTrial.counts : null;
      const pins = [];
      const dupHalos = [];
      if (counts) {
        const pinGeo1 = new THREE.CylinderGeometry(0.055, 0.055, 0.65, 10);
        const pinGeoDup = new THREE.CylinderGeometry(0.11, 0.13, 1.75, 16);
        const matBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, roughness: 0.25 });
        const matDup = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.55, roughness: 0.2 });
        const haloGeo = new THREE.TorusGeometry(0.24, 0.035, 10, 24);
        const haloMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

        for (let d = 0; d < 365; d++) {
          const c = counts[d];
          if (c <= 0) continue;
          const angle = (d / 365) * Math.PI * 2 - Math.PI / 2;
          const r = c >= 2 ? 2.88 : 2.96;
          const px = Math.cos(angle) * r;
          const pz = Math.sin(angle) * r;
          const isDup = c >= 2;
          const pin = new THREE.Mesh(isDup ? pinGeoDup : pinGeo1, isDup ? matDup : matBlue);
          const h = isDup ? 1.75 : 0.65;
          pin.position.set(px, 0.15 + h / 2, pz);
          pin.castShadow = true;
          scene.add(pin);
          pins.push({ pin, targetH: h, isDup });

          if (isDup) {
            const halo = new THREE.Mesh(haloGeo, haloMat);
            halo.rotation.x = Math.PI / 2;
            halo.position.set(px, 0.15 + h + 0.04, pz);
            scene.add(halo);
            dupHalos.push(halo);
          }
        }
      }

      animUpdate = (elapsed) => {
        const pulse = 1 + Math.sin(elapsed * 0.005) * 0.12;
        dupHalos.forEach((h) => h.scale.set(pulse, pulse, 1));
        if (animDuration > 0 && elapsed < animDuration) {
          const t = Math.min(1, elapsed / (animDuration * 0.75));
          const ease = 1 - Math.pow(1 - t, 3);
          pins.forEach((p) => {
            p.pin.scale.y = Math.max(0.05, ease);
            p.pin.position.y = 0.15 + (p.targetH * ease) / 2;
          });
        }
      };
      animUpdate(animDuration > 0 ? 0 : 9999);
    }

    // ================= TƯƠNG TÁC XOAY CHUỘT / CẢM ỨNG =================
    let dragging = false;
    let lastX = 0, lastY = 0;

    const onDown = (e) => {
      dragging = true;
      const pt = e.touches ? e.touches[0] : e;
      lastX = pt.clientX;
      lastY = pt.clientY;
    };
    const onMove = (e) => {
      if (!dragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - lastX;
      const dy = pt.clientY - lastY;
      lastX = pt.clientX;
      lastY = pt.clientY;
      orbit.theta -= dx * 0.009;
      orbit.phi = Math.max(0.18, Math.min(1.38, orbit.phi - dy * 0.008));
      updateCamera();
    };
    const onUp = () => { dragging = false; };
    const onWheel = (e) => {
      e.preventDefault();
      orbit.radius = Math.max(5.0, Math.min(13.5, orbit.radius + e.deltaY * 0.004));
      updateCamera();
    };

    canvas.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    canvas.addEventListener("touchstart", onDown, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    const btnIso = container.querySelector("#btnCamIso");
    const btnTop = container.querySelector("#btnCamTop");
    if (btnIso) {
      btnIso.onclick = () => {
        orbit.theta = 0.32;
        orbit.phi = stationId === "s5" ? 0.88 : 0.78;
        orbit.radius = stationId === "s5" ? 8.8 : stationId === "s4" ? 8.4 : 7.6;
        updateCamera();
      };
    }
    if (btnTop) {
      btnTop.onclick = () => {
        orbit.theta = 0;
        orbit.phi = 0.18;
        orbit.radius = stationId === "s5" ? 9.5 : 8.2;
        updateCamera();
      };
    }

    // Vòng lặp render 60fps
    let rafId = 0;
    let disposed = false;
    function loop(now) {
      if (disposed) return;
      const elapsed = now - startTime;
      if (animUpdate) animUpdate(elapsed);
      if (!dragging && stationId === "s5") {
        orbit.theta += 0.0018;
        updateCamera();
      }
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);

    activeInstance = {
      dispose() {
        disposed = true;
        cancelAnimationFrame(rafId);
        canvas.removeEventListener("mousedown", onDown);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        canvas.removeEventListener("touchstart", onDown);
        window.removeEventListener("touchmove", onMove);
        window.removeEventListener("touchend", onUp);
        canvas.removeEventListener("wheel", onWheel);
        scene.traverse((obj) => {
          if (obj.geometry) obj.geometry.dispose();
          if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (m.map) m.map.dispose();
              m.dispose();
            });
          }
        });
        renderer.dispose();
      }
    };

    return true;
  }

  global.PROB_3D = {
    mount3DStage,
    disposeActive
  };
})(typeof window !== "undefined" ? window : globalThis);
