/**
 * ============================================================================
 * BỘ ĐIỀU KHIỂN ĐỒNG BỘ 2D SVG & 3D THREE.JS TỪ CÙNG 1 DỮ LIỆU HOUSE_DATA
 * ============================================================================
 */
(function () {
  const ORIGINAL_DATA = JSON.parse(JSON.stringify(window.HOUSE_DATA));
  const STYLE_STORAGE_KEY = "nha5x20_style_prefs_v1";
  let currentData = JSON.parse(JSON.stringify(window.HOUSE_DATA));

  function saveStylePrefs(prefs) {
    try {
      localStorage.setItem(STYLE_STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {}
  }

  function loadAndApplyStylePrefs() {
    try {
      const raw = localStorage.getItem(STYLE_STORAGE_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw);
      const mp = currentData.materialPresets;
      if (!mp) return;

      if (prefs.activePaint) {
        mp.activePaint = prefs.activePaint;
        if (prefs.activePaint === "custom" && prefs.wallColor) {
          currentData.palette.wall = prefs.wallColor;
        } else {
          const p = (mp.paints || []).find((x) => x.id === prefs.activePaint);
          if (p) {
            currentData.palette.wall = p.wall;
            currentData.palette.wallExterior = p.ext;
          }
        }
      }

      if (prefs.activeFloor) {
        const f = (mp.floors || []).find((x) => x.id === prefs.activeFloor);
        if (f) {
          mp.activeFloor = f.id;
          currentData.palette.oakFloor = f.color;
          currentData.floors.forEach((fl) => {
            fl.rooms.forEach((r) => {
              if (r.floorType === "oak" && r.type !== "atrium") {
                r.color2d = f.color2d;
              }
            });
          });
        }
      }
    } catch (_) {}
  }

  loadAndApplyStylePrefs();

  const svgContainer = document.getElementById("svg-container");
  const threeContainer = document.getElementById("three-container");
  const budgetContainer = document.getElementById("budget-container");
  const topbarBudgetBadge = document.getElementById("topbar-budget-badge");
  const summary2d = document.getElementById("summary-2d");
  const workspace = document.getElementById("workspace");

  // Room inspector elements
  const inspector = document.getElementById("room-inspector");
  const inspFloor = document.getElementById("insp-floor");
  const inspName = document.getElementById("insp-name");
  const inspDims = document.getElementById("insp-dims");
  const inspArea = document.getElementById("insp-area");
  const inspDesc = document.getElementById("insp-desc");
  const inspLight = document.getElementById("insp-light");

  // Initialize 2D & 3D renderers sharing the exact same data object
  const plan2d = new window.Plan2DRenderer(svgContainer, {
    onSelectRoom: (room, floor) => selectRoom(room, floor, true)
  });

  const budgetEstimator = window.BudgetEstimator
    ? new window.BudgetEstimator(budgetContainer, {
        onTotalChange: ({ grandTotal }) => {
          if (topbarBudgetBadge) {
            const ty = grandTotal / 1e9;
            topbarBudgetBadge.textContent =
              ty >= 1
                ? `~${ty.toFixed(2).replace(".", ",")} tỷ`
                : `~${Math.round(grandTotal / 1e6)} tr`;
          }
        }
      })
    : null;

  let model3d = null;
  if (window.THREE && window.THREE.OrbitControls) {
    model3d = new window.Model3DRenderer(threeContainer, {
      onSelectRoom: (room, floor) => selectRoom(room, floor, true),
      onWalkUpdate: (state) => updateWalkUI(state),
      onTourUpdate: (state) => updateTourUI(state),
      onViewModeChange: (mode) => syncViewModeButtons(mode)
    });
  } else {
    threeContainer.innerHTML = `
      <div style="padding:28px;color:#5c4d3e;font-size:13px;line-height:1.6;">
        <strong>Không tải được thư viện Three.js từ CDN.</strong><br/>
        Vui lòng kiểm tra kết nối mạng rồi tải lại trang để xem mô hình 3D. Mặt bằng 2D SVG vẫn hoạt động đầy đủ ngoại tuyến.
      </div>`;
  }

  function syncAll() {
    window.HOUSE_DATA = currentData;
    updateHeaderMeta();
    plan2d.setData(currentData);
    if (model3d) model3d.setData(currentData);
    if (budgetEstimator) budgetEstimator.setData(currentData);
    renderSummary();
    populateClimateModal();
    refreshQuickEditorSelects();
    document.getElementById("json-editor").value = JSON.stringify(currentData, null, 2);
  }

  function updateHeaderMeta() {
    const m = currentData.meta;
    document.getElementById("project-title").textContent = m.projectName;
    document.getElementById("project-subtitle").textContent =
      `${currentData.floors.length} Tầng • 4 Phòng Ngủ • Mặt tiền ${m.orientation} • ${m.location} • ${m.occupants} Người • ${m.style}`;
  }

  function renderSummary() {
    const badges = currentData.floors.map((f) => {
      const usable = f.rooms
        .filter((r) => !r.isVoid)
        .reduce((sum, r) => sum + r.w * r.d, 0);
      return `<span class="summary-pill">${f.shortName}: <strong>${usable.toFixed(1)} m²</strong></span>`;
    });
    const total = currentData.floors.reduce(
      (acc, f) => acc + f.rooms.filter((r) => !r.isVoid).reduce((s, r) => s + r.w * r.d, 0),
      0
    );
    badges.push(`<span class="summary-pill">Tổng sàn: <strong>${total.toFixed(1)} m²</strong></span>`);

    summary2d.innerHTML = `
      <div class="summary-badges">${badges.join("")}</div>
      <span>Click vào phòng bất kỳ để xem chi tiết &amp; đồng bộ 2D ↔ 3D</span>
    `;
  }

  function syncViewModeButtons(mode) {
    document.querySelectorAll("#view-3d-group .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view3d === mode);
    });
  }

  function selectRoom(room, floor, shouldFly = false) {
    plan2d.setSelectedRoom(room.id);
    if (model3d) {
      model3d.highlightRoomById(room.id);
      if (shouldFly && !room.isVoid) {
        model3d.flyToRoom(room, floor);
      }
    }

    inspFloor.textContent = floor.name;
    inspName.textContent = room.name;
    inspDims.textContent = `${room.w.toFixed(1)} × ${room.d.toFixed(1)} m`;
    inspArea.textContent = `${(room.w * room.d).toFixed(1)} m²`;
    inspDesc.textContent = room.details || "";
    inspLight.textContent = room.lightVentNote
      ? `☀ Ánh sáng & Gió: ${room.lightVentNote}`
      : "";
    inspLight.style.display = room.lightVentNote ? "block" : "none";
    inspector.classList.remove("hidden");
  }

  document.getElementById("insp-close").addEventListener("click", () => {
    inspector.classList.add("hidden");
    plan2d.setSelectedRoom(null);
    if (model3d) model3d.highlightRoomById(null);
  });

  // --------------------------------------------------------------------------
  // LAYOUT MODE (SPLIT / 2D / 3D / BUDGET)
  // --------------------------------------------------------------------------
  let currentLayoutMode = "split";

  function applyLayoutMode(mode) {
    currentLayoutMode = mode;
    document.querySelectorAll("#layout-mode-group .seg-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.layout === mode);
    });

    const show3d = mode === "split" || mode === "3d";
    const showBudget = mode === "budget";

    // Pause 3D render loop immediately when switching to Budget/2D so WebGL frees 100% GPU/CPU!
    if (model3d && !show3d) {
      if (model3d.tour.active) model3d.stopAutoTour(false);
      if (model3d.walk.active) model3d.setWalkMode(false);
      model3d.setPaused(true);
    }

    workspace.className = `workspace layout-${mode}`;
    document.documentElement.classList.toggle("mode-budget", showBudget);
    document.body.classList.toggle("mode-budget", showBudget);
    if (!showBudget) window.scrollTo(0, 0);

    if (budgetEstimator) {
      budgetEstimator.setVisible(showBudget);
    }

    if (model3d && show3d) {
      model3d.setPaused(document.hidden);
      requestAnimationFrame(() => model3d.resize());
    }
  }

  document.querySelectorAll("#layout-mode-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => applyLayoutMode(btn.dataset.layout));
  });

  // Also pause 3D cleanly when browser tab is in background
  document.addEventListener("visibilitychange", () => {
    if (!model3d) return;
    const show3d = currentLayoutMode === "split" || currentLayoutMode === "3d";
    model3d.setPaused(document.hidden || !show3d);
  });

  // --------------------------------------------------------------------------
  // 2D CONTROLS
  // --------------------------------------------------------------------------
  document.querySelectorAll("#floor-2d-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#floor-2d-group .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      plan2d.setFloorFilter(btn.dataset.floor2d);
    });
  });

  document.getElementById("toggle-2d-airflow").addEventListener("change", (e) => {
    plan2d.setShowAirflow(e.target.checked);
  });

  document.getElementById("toggle-2d-furniture").addEventListener("change", (e) => {
    plan2d.setShowFurniture(e.target.checked);
  });

  document.getElementById("btn-export-svg").addEventListener("click", () => {
    const svgStr = plan2d.exportSvgString();
    if (!svgStr) return;
    downloadTextFile("mat-bang-nha-5x20m-PA1.svg", svgStr, "image/svg+xml;charset=utf-8");
  });

  // --------------------------------------------------------------------------
  // 3D CONTROLS & CAMERA PRESETS
  // --------------------------------------------------------------------------
  document.querySelectorAll("#view-3d-group .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#view-3d-group .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      if (model3d) {
        if (model3d.tour.active) model3d.stopAutoTour(false);
        if (model3d.walk.active) model3d.setWalkMode(false);
        model3d.setViewMode(btn.dataset.view3d);
      }
    });
  });

  document.getElementById("toggle-3d-airflow").addEventListener("change", (e) => {
    if (model3d) model3d.setShowAirflow(e.target.checked);
  });

  document.querySelectorAll(".cam-pill[data-cam]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (model3d) model3d.setCameraPreset(btn.dataset.cam);
    });
  });

  // --------------------------------------------------------------------------
  // STEP 1: WALK MODE CONTROLS & MOBILE VIRTUAL JOYSTICK
  // --------------------------------------------------------------------------
  const btnWalkMode = document.getElementById("btn-walk-mode");
  const walkHud = document.getElementById("walk-hud");
  const floatingCamBar = document.getElementById("floating-cam-bar");
  const walkRoomLabel = document.getElementById("walk-room-label");
  const walkHeightLabel = document.getElementById("walk-height-label");
  const walkJoystick = document.getElementById("walk-joystick");
  const joystickBase = document.getElementById("joystick-base");
  const joystickKnob = document.getElementById("joystick-knob");
  const btnToggleJoystick = document.getElementById("btn-toggle-joystick");
  const btnExitWalk = document.getElementById("btn-exit-walk");
  const walkBumpToast = document.getElementById("walk-bump-toast");
  const minimapSvg = document.getElementById("minimap-svg");
  const minimapFloorTag = document.getElementById("minimap-floor-tag");
  const minimapCoord = document.getElementById("minimap-coord");
  const sunSimCard = document.querySelector(".sun-sim-card");
  const controlsHint = document.querySelector(".controls-hint");
  const btnTurnLeft = document.getElementById("btn-turn-left");
  const btnTurnRight = document.getElementById("btn-turn-right");

  // Show virtual joystick by default in Walk Mode so movement is immediately clear on both desktop & mobile
  let joystickVisible = true;

  function renderWalkMinimap(state) {
    if (!minimapSvg || !currentData) return;
    const onF2 = state.feetY >= 1.8;
    const floor = onF2 ? currentData.floors[1] : currentData.floors[0];
    minimapFloorTag.textContent = `Bản đồ • ${floor.shortName}`;
    minimapCoord.textContent = `X: ${state.x.toFixed(1)}m • Z: ${state.z.toFixed(1)}m`;

    const roomsSvg = floor.rooms
      .map((r) => `<rect x="${r.x * 10}" y="${r.z * 10}" width="${r.w * 10}" height="${r.d * 10}" fill="${r.isVoid ? "#eee" : (r.color2d || "#f4e6d2")}" stroke="#c9baa4" stroke-width="0.6" />`)
      .join("");
    const wallsSvg = (floor.walls || [])
      .map((w) => `<line x1="${w.x1 * 10}" y1="${w.z1 * 10}" x2="${w.x2 * 10}" y2="${w.z2 * 10}" stroke="#3d332a" stroke-width="${w.exterior ? 1.8 : 1.1}" />`)
      .join("");
    const px = state.x * 10;
    const pz = state.z * 10;
    const deg = (state.yaw * 180) / Math.PI;
    const walkerSvg = `
      <g transform="translate(${px}, ${pz}) rotate(${deg})">
        <path d="M 0 0 L 22 -11 A 24 24 0 0 1 22 11 Z" fill="rgba(217,119,36,0.34)" stroke="#d97724" stroke-width="0.6" />
        <circle cx="0" cy="0" r="3.4" fill="#d97724" stroke="#fff" stroke-width="1.2" />
      </g>`;
    minimapSvg.innerHTML = roomsSvg + wallsSvg + walkerSvg;
  }

  function sync3DOverlays() {
    const busy = Boolean((model3d && model3d.walk.active) || (model3d && model3d.tour.active));
    if (floatingCamBar) floatingCamBar.classList.toggle("hidden", busy);
    if (sunSimCard) sunSimCard.classList.toggle("hidden", busy);
    if (controlsHint) controlsHint.classList.toggle("hidden", busy);
    if (busy && stylePopover) stylePopover.classList.add("hidden");
    if (busy && inspector) inspector.classList.add("hidden");
  }

  function updateWalkUI(state) {
    if (!walkHud) return;
    if (state.active) {
      walkHud.classList.remove("hidden");
      btnWalkMode.textContent = "✕ Thoát đi bộ";
      walkRoomLabel.textContent = `${state.floorName} — ${state.roomName}`;
      walkHeightLabel.textContent = `Tầm mắt: ${state.eyeHeight.toFixed(1).replace(".", ",")} m • Sàn: ${state.feetY.toFixed(1).replace(".", ",")} m`;
      walkJoystick.classList.toggle("hidden", !joystickVisible);
      if (walkBumpToast) walkBumpToast.classList.toggle("hidden", !state.hitWall);
      renderWalkMinimap(state);
      // Sync live position + vision cone onto 2D SVG floorplan!
      plan2d.updateWalkerMarker(state);
      if (state.roomId) plan2d.setSelectedRoom(state.roomId);
    } else {
      walkHud.classList.add("hidden");
      if (walkBumpToast) walkBumpToast.classList.add("hidden");
      btnWalkMode.textContent = "🚶 Đi bộ (1,6m)";
      plan2d.updateWalkerMarker(null);
      resetJoystick();
    }
    sync3DOverlays();
  }

  // Turn buttons for easy rotation without mouse drag
  const bindHoldTurn = (btn, dir) => {
    if (!btn) return;
    const start = (e) => { e.preventDefault(); e.stopPropagation(); if (model3d) model3d.setTurnInput(dir); };
    const stop = () => { if (model3d) model3d.setTurnInput(0); };
    btn.addEventListener("pointerdown", start);
    btn.addEventListener("pointerup", stop);
    btn.addEventListener("pointerleave", stop);
    btn.addEventListener("pointercancel", stop);
  };
  bindHoldTurn(btnTurnLeft, -1);
  bindHoldTurn(btnTurnRight, 1);

  if (btnWalkMode) {
    btnWalkMode.addEventListener("click", () => {
      if (!model3d) return;
      // Ensure 3D panel is visible if currently in 2D-only or Budget tab
      if (workspace.classList.contains("layout-2d") || workspace.classList.contains("layout-budget")) {
        applyLayoutMode("split");
      }
      model3d.setWalkMode(!model3d.walk.active);
    });
  }

  if (btnExitWalk) {
    btnExitWalk.addEventListener("click", () => {
      if (model3d) model3d.setWalkMode(false);
    });
  }

  if (btnToggleJoystick) {
    btnToggleJoystick.addEventListener("click", () => {
      joystickVisible = !joystickVisible;
      walkJoystick.classList.toggle("hidden", !joystickVisible);
    });
  }

  document.querySelectorAll("[data-walk-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (model3d) model3d.teleportWalk(btn.dataset.walkJump);
    });
  });

  // Virtual Joystick pointer handling (supports touch + mouse testing)
  let joyPointerId = null;
  const maxJoyRadius = 36;

  function resetJoystick() {
    joyPointerId = null;
    if (joystickKnob) joystickKnob.style.transform = "translate(-50%, -50%)";
    if (model3d) model3d.setJoystickInput(0, 0);
  }

  function updateJoystickFromEvent(e) {
    const rect = joystickBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxJoyRadius) {
      dx = (dx / dist) * maxJoyRadius;
      dy = (dy / dist) * maxJoyRadius;
    }
    joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    if (model3d) model3d.setJoystickInput(dx / maxJoyRadius, dy / maxJoyRadius);
  }

  if (joystickBase) {
    joystickBase.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      joyPointerId = e.pointerId;
      joystickBase.setPointerCapture(e.pointerId);
      updateJoystickFromEvent(e);
    });
    joystickBase.addEventListener("pointermove", (e) => {
      if (joyPointerId !== e.pointerId) return;
      e.stopPropagation();
      updateJoystickFromEvent(e);
    });
    joystickBase.addEventListener("pointerup", (e) => {
      if (joyPointerId !== e.pointerId) return;
      e.stopPropagation();
      resetJoystick();
    });
    joystickBase.addEventListener("pointercancel", resetJoystick);
  }

  // --------------------------------------------------------------------------
  // SUN SIMULATOR (TP. THANH HÓA — MẶT TIỀN TÂY NAM 225°)
  // --------------------------------------------------------------------------
  const sunSlider = document.getElementById("sun-time-slider");
  const sunSeason = document.getElementById("sun-season");
  const sunTimeLabel = document.getElementById("sun-time-label");
  const sunMetaText = document.getElementById("sun-meta-text");

  function formatHour(h) {
    const hh = Math.floor(h);
    const mm = Math.round((h - hh) * 60);
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }

  function refreshSun() {
    if (model3d && model3d.nightMode) {
      sunTimeLabel.textContent = "Ban đêm";
      sunMetaText.textContent = "🌙 Đang ở chế độ Ban đêm — Bật hệ đèn ấm 3000K. Bấm '☀ Ban ngày' để chỉnh giờ nắng.";
      return;
    }
    const hour = parseFloat(sunSlider.value);
    const season = sunSeason.value;
    sunTimeLabel.textContent = formatHour(hour);
    let info = { elevDeg: 35, azDeg: 240 };
    if (model3d) info = model3d.updateSun(hour, season);

    let note = "";
    if (hour < 10) {
      note = `Nắng sáng dịu từ phía Đông (góc cao ${info.elevDeg.toFixed(0)}°) — Sân phơi & hậu nhà đón nắng sớm khô ráo.`;
    } else if (hour <= 13.5) {
      note = `Nắng đứng bóng giữa trưa (góc cao ${info.elevDeg.toFixed(0)}°) — Ánh sáng rọi thẳng qua giếng trời giữa xuống vườn khô tầng 1.`;
    } else {
      note = `Nắng chiều chiếu hướng Tây Nam (góc cao ${info.elevDeg.toFixed(0)}°) — Sàn tầng 2 đua che ô tô & hệ lam gỗ chắn nắng trực tiếp cho phòng Master.`;
    }
    sunMetaText.textContent = note;
  }

  sunSlider.addEventListener("input", refreshSun);
  sunSeason.addEventListener("change", refreshSun);

  // --------------------------------------------------------------------------
  // CLIMATE & ARCHITECTURE MODAL
  // --------------------------------------------------------------------------
  const climateModal = document.getElementById("climate-modal");
  function populateClimateModal() {
    const body = document.getElementById("climate-notes-body");
    body.innerHTML = (currentData.meta.climateNotes || [])
      .map((n, i) => `<div class="climate-item"><strong>${i + 1}.</strong> ${n}</div>`)
      .join("");
  }

  document.getElementById("btn-climate-modal").addEventListener("click", () => climateModal.classList.remove("hidden"));
  document.getElementById("btn-close-climate").addEventListener("click", () => climateModal.classList.add("hidden"));
  document.getElementById("climate-backdrop").addEventListener("click", () => climateModal.classList.add("hidden"));

  // --------------------------------------------------------------------------
  // LIVE SHARED DATA EDITOR DRAWER (SINGLE SOURCE OF TRUTH DEMO)
  // --------------------------------------------------------------------------
  const drawer = document.getElementById("data-editor-drawer");
  const floorSelect = document.getElementById("edit-floor-select");
  const roomSelect = document.getElementById("edit-room-select");
  const inpName = document.getElementById("edit-room-name");
  const inpX = document.getElementById("edit-room-x");
  const inpZ = document.getElementById("edit-room-z");
  const inpW = document.getElementById("edit-room-w");
  const inpD = document.getElementById("edit-room-d");
  const inpFloorType = document.getElementById("edit-room-floorType");
  const inpColor = document.getElementById("edit-room-color");
  const areaPreview = document.getElementById("edit-area-preview");
  const jsonEditor = document.getElementById("json-editor");
  const jsonStatus = document.getElementById("json-status");

  document.getElementById("btn-open-editor").addEventListener("click", () => {
    drawer.classList.remove("hidden");
    jsonEditor.value = JSON.stringify(currentData, null, 2);
  });
  const closeDrawer = () => drawer.classList.add("hidden");
  document.getElementById("btn-close-editor").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);

  // Tabs inside drawer
  document.querySelectorAll(".tab-btn").forEach((tb) => {
    tb.addEventListener("click", () => {
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      tb.classList.add("active");
      document.getElementById(`tab-${tb.dataset.tab}`).classList.add("active");
    });
  });

  function refreshQuickEditorSelects() {
    const prevFloor = floorSelect.value;
    floorSelect.innerHTML = currentData.floors
      .map((f) => `<option value="${f.id}">${f.name}</option>`)
      .join("");
    if (prevFloor && currentData.floors.some((f) => f.id === prevFloor)) {
      floorSelect.value = prevFloor;
    }
    populateRoomSelect();
  }

  function populateRoomSelect() {
    const floor = currentData.floors.find((f) => f.id === floorSelect.value) || currentData.floors[0];
    if (!floor) return;
    const prevRoom = roomSelect.value;
    roomSelect.innerHTML = floor.rooms
      .map((r) => `<option value="${r.id}">${r.name} (${(r.w * r.d).toFixed(1)} m²)</option>`)
      .join("");
    if (prevRoom && floor.rooms.some((r) => r.id === prevRoom)) {
      roomSelect.value = prevRoom;
    }
    loadRoomIntoForm();
  }

  function loadRoomIntoForm() {
    const floor = currentData.floors.find((f) => f.id === floorSelect.value);
    const room = floor?.rooms.find((r) => r.id === roomSelect.value);
    if (!room) return;
    inpName.value = room.name;
    inpX.value = room.x;
    inpZ.value = room.z;
    inpW.value = room.w;
    inpD.value = room.d;
    inpFloorType.value = room.floorType || "oak";
    inpColor.value = room.color2d || "#f4e6d2";
    updateAreaPreview();
  }

  function updateAreaPreview() {
    const w = parseFloat(inpW.value) || 0;
    const d = parseFloat(inpD.value) || 0;
    areaPreview.textContent = `Diện tích phòng sau chỉnh sửa: ${(w * d).toFixed(2)} m² (${w.toFixed(1)} × ${d.toFixed(1)} m)`;
  }

  floorSelect.addEventListener("change", populateRoomSelect);
  roomSelect.addEventListener("change", loadRoomIntoForm);
  inpW.addEventListener("input", updateAreaPreview);
  inpD.addEventListener("input", updateAreaPreview);

  document.getElementById("btn-apply-quick").addEventListener("click", () => {
    const floor = currentData.floors.find((f) => f.id === floorSelect.value);
    const room = floor?.rooms.find((r) => r.id === roomSelect.value);
    if (!room) return;
    room.name = inpName.value.trim() || room.name;
    room.shortName = room.name.toUpperCase();
    room.x = parseFloat(inpX.value) || 0;
    room.z = parseFloat(inpZ.value) || 0;
    room.w = Math.max(0.5, parseFloat(inpW.value) || 1);
    room.d = Math.max(0.5, parseFloat(inpD.value) || 1);
    room.floorType = inpFloorType.value;
    room.color2d = inpColor.value;
    room.isVoid = room.floorType === "void";
    syncAll();
    selectRoom(room, floor);
  });

  document.getElementById("btn-reset-data").addEventListener("click", () => {
    try { localStorage.removeItem(STYLE_STORAGE_KEY); } catch (_) {}
    currentData = JSON.parse(JSON.stringify(ORIGINAL_DATA));
    syncAll();
    renderStyleSwatches();
  });

  document.getElementById("btn-apply-json").addEventListener("click", () => {
    try {
      const parsed = JSON.parse(jsonEditor.value);
      if (!parsed.meta || !Array.isArray(parsed.floors)) {
        throw new Error("Thiếu thuộc tính `meta` hoặc mảng `floors`.");
      }
      currentData = parsed;
      jsonStatus.className = "json-status ok";
      jsonStatus.textContent = "✓ Đã cập nhật đồng thời cả Mặt bằng 2D và Mô hình 3D!";
      syncAll();
    } catch (err) {
      jsonStatus.className = "json-status error";
      jsonStatus.textContent = `Lỗi JSON: ${err.message}`;
    }
  });

  document.getElementById("btn-download-js").addEventListener("click", () => {
    const content = `// File dữ liệu chung 2D & 3D - Xuất từ ứng dụng Thiết kế Nhà 5x20m\nwindow.HOUSE_DATA = ${JSON.stringify(currentData, null, 2)};\n`;
    downloadTextFile("houseData.js", content, "application/javascript;charset=utf-8");
  });

  function downloadTextFile(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // --------------------------------------------------------------------------
  // STEP 2: GUIDED AUTO TOUR CONTROLS
  // --------------------------------------------------------------------------
  const btnAutoTour = document.getElementById("btn-auto-tour");
  const tourHud = document.getElementById("tour-hud");
  const tourStepLabel = document.getElementById("tour-step-label");
  const tourRoomTitle = document.getElementById("tour-room-title");
  const tourCaption = document.getElementById("tour-caption");
  const tourProgressFill = document.getElementById("tour-progress-fill");
  const btnTourPrev = document.getElementById("btn-tour-prev");
  const btnTourPause = document.getElementById("btn-tour-pause");
  const btnTourNext = document.getElementById("btn-tour-next");
  const btnTourStop = document.getElementById("btn-tour-stop");

  let lastTourStopId = null;

  function updateTourUI(state) {
    if (!tourHud) return;
    if (state.active && state.stop) {
      tourHud.classList.remove("hidden");
      btnAutoTour.textContent = "⏹ Dừng";
      btnAutoTour.classList.add("btn-accent");
      btnAutoTour.classList.remove("btn-outline");
      tourStepLabel.textContent = `${state.index + 1} / ${state.total} • ${state.stop.floor.shortName}`;
      tourRoomTitle.textContent = state.stop.room.name;
      tourCaption.textContent = state.stop.caption || state.stop.room.details || "";
      tourProgressFill.style.width = `${(state.progress * 100).toFixed(1)}%`;
      btnTourPause.textContent = state.paused ? "▶ Tiếp tục" : "⏸ Tạm dừng";

      // Sync room highlight on 2D SVG when advancing to a new stop
      if (lastTourStopId !== state.stop.roomId) {
        lastTourStopId = state.stop.roomId;
        plan2d.setSelectedRoom(state.stop.roomId);
      }
    } else {
      lastTourStopId = null;
      tourHud.classList.add("hidden");
      btnAutoTour.textContent = "▶ Tham quan";
      btnAutoTour.classList.remove("btn-accent");
      btnAutoTour.classList.add("btn-outline");
    }
    sync3DOverlays();
  }

  if (btnAutoTour) {
    btnAutoTour.addEventListener("click", () => {
      if (!model3d) return;
      if (workspace.classList.contains("layout-2d") || workspace.classList.contains("layout-budget")) {
        applyLayoutMode("split");
      }
      if (model3d.tour.active) {
        model3d.stopAutoTour(true);
      } else {
        inspector.classList.add("hidden");
        model3d.startAutoTour();
      }
    });
  }

  if (btnTourPrev) btnTourPrev.addEventListener("click", () => model3d && model3d.stepAutoTour(-1));
  if (btnTourNext) btnTourNext.addEventListener("click", () => model3d && model3d.stepAutoTour(1));
  if (btnTourPause) btnTourPause.addEventListener("click", () => model3d && model3d.togglePauseAutoTour());
  if (btnTourStop) btnTourStop.addEventListener("click", () => model3d && model3d.stopAutoTour(true));

  // --------------------------------------------------------------------------
  // STEP 4: NIGHT MODE & LIVE PAINT / FLOOR MATERIAL SWITCHER
  // --------------------------------------------------------------------------
  const btnNightMode = document.getElementById("btn-night-mode");
  const btnStylePicker = document.getElementById("btn-style-picker");
  const stylePopover = document.getElementById("style-popover");
  const btnCloseStyle = document.getElementById("btn-close-style");
  const paintSwatchGrid = document.getElementById("paint-swatch-grid");
  const floorSwatchGrid = document.getElementById("floor-swatch-grid");
  const customPaintInput = document.getElementById("custom-paint-input");

  if (btnNightMode) {
    btnNightMode.addEventListener("click", () => {
      if (!model3d) return;
      const next = !model3d.nightMode;
      model3d.setNightMode(next);
      btnNightMode.textContent = next ? "☀ Ban ngày" : "🌙 Ban đêm";
      btnNightMode.classList.toggle("btn-night-active", next);
      if (sunSimCard) sunSimCard.classList.toggle("sun-sim-night", next);
      if (sunSlider) sunSlider.disabled = next;
      if (sunSeason) sunSeason.disabled = next;
      refreshSun();
    });
  }

  function persistCurrentStyle() {
    const mp = currentData.materialPresets;
    if (!mp) return;
    saveStylePrefs({
      activePaint: mp.activePaint,
      wallColor: currentData.palette.wall,
      wallExterior: currentData.palette.wallExterior,
      activeFloor: mp.activeFloor
    });
  }

  function renderStyleSwatches() {
    const mp = currentData.materialPresets;
    if (!mp || !paintSwatchGrid || !floorSwatchGrid) return;
    if (customPaintInput && currentData.palette?.wall) {
      customPaintInput.value = currentData.palette.wall;
    }

    paintSwatchGrid.innerHTML = (mp.paints || [])
      .map((p) => `
        <button class="swatch-btn ${mp.activePaint === p.id ? "active" : ""}" data-paint-id="${p.id}">
          <span class="swatch-chip" style="background:${p.wall}"></span>
          <span>${p.name}</span>
        </button>`)
      .join("");

    floorSwatchGrid.innerHTML = (mp.floors || [])
      .map((f) => `
        <button class="swatch-btn ${mp.activeFloor === f.id ? "active" : ""}" data-floor-id="${f.id}">
          <span class="swatch-chip" style="background:${f.color}"></span>
          <span>${f.name}</span>
        </button>`)
      .join("");

    paintSwatchGrid.querySelectorAll("[data-paint-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = mp.paints.find((x) => x.id === btn.dataset.paintId);
        if (!p) return;
        mp.activePaint = p.id;
        currentData.palette.wall = p.wall;
        currentData.palette.wallExterior = p.ext;
        if (customPaintInput) customPaintInput.value = p.wall;
        if (model3d) model3d.applyPaintColors(p.wall, p.ext);
        persistCurrentStyle();
        renderStyleSwatches();
      });
    });

    floorSwatchGrid.querySelectorAll("[data-floor-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const f = mp.floors.find((x) => x.id === btn.dataset.floorId);
        if (!f) return;
        mp.activeFloor = f.id;
        currentData.palette.oakFloor = f.color;
        currentData.floors.forEach((fl) => {
          fl.rooms.forEach((r) => {
            if (r.floorType === "oak" && r.type !== "atrium") {
              r.color2d = f.color2d;
            }
          });
        });
        if (model3d) model3d.applyFloorPreset(f);
        plan2d.setData(currentData);
        persistCurrentStyle();
        renderStyleSwatches();
      });
    });
  }

  if (customPaintInput) {
    customPaintInput.addEventListener("input", (e) => {
      const hex = e.target.value;
      if (currentData.materialPresets) currentData.materialPresets.activePaint = "custom";
      currentData.palette.wall = hex;
      if (model3d) model3d.applyPaintColors(hex, null);
      persistCurrentStyle();
      renderStyleSwatches();
    });
  }

  if (btnStylePicker && stylePopover) {
    btnStylePicker.addEventListener("click", () => {
      stylePopover.classList.toggle("hidden");
      renderStyleSwatches();
    });
  }
  if (btnCloseStyle && stylePopover) {
    btnCloseStyle.addEventListener("click", () => stylePopover.classList.add("hidden"));
  }

  // Expose app handle for testing & diagnostics
  window.__houseApp = { model3d, plan2d, getData: () => currentData };

  // Initial render
  syncAll();
  renderStyleSwatches();
  refreshSun();
  if (model3d) model3d.setCameraPreset("iso", true);
})();
