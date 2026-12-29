/**
 * PHONG CÁCH KIẾN TRÚC: đổi mái, mặt tiền, phào chỉ, ốp tường.
 * Giữ nguyên mặt bằng, kích thước, đồ đạc và tông nâu gỗ ấm.
 * Nạp SAU realism.js và TRƯỚC app.js.
 */
(function () {
  const P = window.Model3DRenderer && window.Model3DRenderer.prototype;
  if (!P || !window.THREE) return;

  const STYLES = [
    ["goc", "Bản gốc"],
    ["hien-dai", "Hiện đại nhiều kính"],
    ["tan-co-dien", "Tân cổ điển"],
    ["indochine", "Indochine"],
    ["mai-nhat", "Mái Nhật"],
    ["mai-thai", "Mái Thái"]
  ];
  const KEY = "nha5x20_arch_style_v1";
  let style = "goc";
  try { style = localStorage.getItem(KEY) || "goc"; } catch (_) {}

  /* ---------- Vật liệu ---------- */
  function tileMap(base) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const x = c.getContext("2d");
    x.fillStyle = base;
    x.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      x.fillStyle = "rgba(0,0,0,0.34)";
      x.fillRect(0, row * 32 + 27, 256, 5);
      for (let col = 0; col <= 8; col++) {
        x.fillStyle = "rgba(0,0,0,0.22)";
        x.fillRect(col * 32 + (row % 2) * 16, row * 32, 3, 32);
        x.fillStyle = "rgba(255,230,205,0.12)";
        x.fillRect(col * 32 + (row % 2) * 16 + 4, row * 32, 8, 27);
      }
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  const createMaterials = P.createMaterials;
  P.createMaterials = function () {
    createMaterials.call(this);
    const plain = (hex) => {
      const m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75 });
      m.color.convertSRGBToLinear();
      return m;
    };
    this.mats.trim = plain(0xf3e7d3);
    this.mats.roofJp = new THREE.MeshStandardMaterial({ map: tileMap("#5d463a"), roughness: 0.65, side: THREE.DoubleSide });
    this.mats.roofTh = new THREE.MeshStandardMaterial({ map: tileMap("#9a4b2e"), roughness: 0.6, side: THREE.DoubleSide });
  };

  /* ---------- Hàm dựng hình ---------- */
  function add(parent, geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const box = (g, w, h, d, mat, x, y, z) => add(g, new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // Khung vòm: tấm chữ nhật khoét lỗ vòm, đặt đứng ở mặt tiền
  function arch(g, mat, x, z, width, height, y) {
    const s = new THREE.Shape();
    const hw = width / 2, inner = hw - 0.14, spring = height - 0.12 - inner;
    s.moveTo(-hw, 0);
    s.lineTo(-hw, height);
    s.lineTo(hw, height);
    s.lineTo(hw, 0);
    s.lineTo(inner, 0);
    s.lineTo(inner, spring);
    s.absarc(0, spring, inner, 0, Math.PI, false);
    s.lineTo(-inner, 0);
    s.lineTo(-hw, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: false, curveSegments: 24 });
    const m = add(g, geo, mat, x, y, z);
    m.rotation.y = -Math.PI / 2;
  }

  // Mái dốc: sống mái chạy dọc theo trục X. inset > 0 là mái Nhật (4 mái), = 0 là mái 2 mái
  function roof(g, mats, mat, x0, x1, z0, z1, y, rise, inset) {
    const zm = (z0 + z1) / 2;
    const A = [x0, y, z0], B = [x1, y, z0], C = [x1, y, z1], D = [x0, y, z1];
    const E = [x0 + inset, y + rise, zm], F = [x1 - inset, y + rise, zm];
    const mesh = (tris, m) => {
      const pos = tris.flat();
      const uv = [];
      tris.forEach((p) => uv.push((p[0] + (inset ? 0 : p[2])) / 1.6, Math.hypot(p[2] - zm, p[1] - y) / 1.6));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      add(g, geo, m, 0, 0, 0);
    };
    mesh([A, E, F, A, F, B, D, C, F, D, F, E], mat);
    if (inset) mesh([A, D, E, B, F, C], mat);
    else {
      const side = mats.wallExt.clone();
      side.side = THREE.DoubleSide;
      mesh([A, D, E, B, F, C], side); // tường đầu hồi
      [x0, x1].forEach((x) => {
        const len = Math.hypot(zm - z0, rise), a = Math.atan2(rise, zm - z0);
        [[z0, -a], [z1, a]].forEach(([z, rot]) => {
          const b = box(g, 0.12, 0.1, len, mats.oakDark, x, y + rise / 2, (z + zm) / 2);
          b.rotation.x = rot;
        });
      });
    }
    // Diềm mái gỗ và sống mái
    box(g, x1 - x0, 0.14, 0.08, mats.oakDark, (x0 + x1) / 2, y, z0);
    box(g, x1 - x0, 0.14, 0.08, mats.oakDark, (x0 + x1) / 2, y, z1);
    if (inset) {
      box(g, 0.08, 0.14, z1 - z0, mats.oakDark, x0, y, zm);
      box(g, 0.08, 0.14, z1 - z0, mats.oakDark, x1, y, zm);
    }
    box(g, x1 - x0 - inset * 2, 0.12, 0.18, mats.oakDark, (x0 + x1) / 2, y + rise, zm);
  }

  /* ---------- Từng phong cách ---------- */
  // f1, f2: phần trang trí gắn theo tầng; top: gắn theo mái
  const BUILD = {
    "hien-dai"({ f1, f2, top, m }) {
      // Vách kính cao kịch trần ở ban công, khung mảnh
      box(f2, 0.04, 2.95, 4.7, m.glass, 1.4, 1.52, 2.5);
      [0.15, 1.32, 2.5, 3.68, 4.85].forEach((z) => box(f2, 0.07, 3.0, 0.05, m.frameDark, 1.38, 1.52, z));
      // Mái phẳng vươn xa, trần ốp gỗ
      [[f2, -0.06], [top, 7.34]].forEach(([g, y]) => {
        box(g, 1.3, 0.14, 5.0, m.wallExt, 0.85, y, 2.5);
        box(g, 1.26, 0.04, 4.96, m.oakLight, 0.87, y - 0.09, 2.5);
      });
      // Khung hộp ôm mặt tiền
      [0.06, 4.94].forEach((z) => box(f2, 1.1, 3.4, 0.12, m.oakDark, 0.95, 1.7, z));
      // Kính lớn hai bên cửa chính
      [0.27, 4.73].forEach((z) => box(f1, 0.04, 2.85, 0.5, m.glass, 4.86, 1.43, z));
    },

    "tan-co-dien"({ f1, f2, top, m }) {
      const column = (g, x, z, h) => {
        add(g, new THREE.CylinderGeometry(0.11, 0.14, h - 0.4, 20), m.trim, x, h / 2, z);
        [[0.1, 0.34], [h - 0.1, 0.36]].forEach(([y, s]) => box(g, s, 0.2, s, m.trim, x, y, z));
      };
      [0.2, 4.8].forEach((z) => {
        column(f2, 1.3, z, 3.4);
        column(f1, 4.72, z, 3.6);
      });
      // Phào chỉ nhiều lớp ở chân tầng 2 và đỉnh nhà
      [[f2, 1.3, -0.05], [top, 1.3, 7.05]].forEach(([g, x, y]) => {
        box(g, 0.3, 0.1, 5.0, m.trim, x, y - 0.1, 2.5);
        box(g, 0.44, 0.1, 5.0, m.trim, x, y, 2.5);
        box(g, 0.56, 0.06, 5.0, m.trim, x, y + 0.08, 2.5);
      });
      // Trán tường tam giác
      const s = new THREE.Shape();
      s.moveTo(-2.3, 0);
      s.lineTo(2.3, 0);
      s.lineTo(0, 1.0);
      const ped = add(top, new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.03 }), m.trim, 1.55, 7.2, 2.5);
      ped.rotation.y = -Math.PI / 2;
      add(top, new THREE.TorusGeometry(0.22, 0.045, 10, 28), m.brass, 1.3, 7.55, 2.5).rotation.y = Math.PI / 2;
      // Đầu trụ cổng
      [0.12, 1.5, 4.88].forEach((z) => {
        box(f1, 0.34, 0.1, 0.34, m.trim, 0, 2.17, z);
        add(f1, new THREE.SphereGeometry(0.13, 20, 14), m.trim, 0, 2.34, z);
      });
    },

    indochine({ f1, f2, top, m }) {
      // Ba vòm ban công và hai vòm hiên
      [0.83, 2.5, 4.17].forEach((z) => arch(f2, m.trim, 1.36, z, 1.66, 3.3, 0));
      arch(f1, m.trim, 4.86, 2.5, 4.9, 3.55, 0);
      // Lan can gỗ con tiện
      for (let z = 0.2; z < 4.85; z += 0.19) {
        add(f2, new THREE.CylinderGeometry(0.028, 0.028, 0.95, 8), m.oakDark, 1.24, 0.5, z);
        add(f2, new THREE.SphereGeometry(0.052, 10, 8), m.oakDark, 1.24, 0.42, z);
      }
      box(f2, 0.12, 0.08, 4.9, m.oakDark, 1.24, 1.0, 2.5);
      // Mái ngói che nắng trên vòm
      [[f2, 0.02], [top, 7.2]].forEach(([g, y]) => {
        const awning = box(g, 1.0, 0.07, 5.0, m.roofTh, 0.92, y, 2.5);
        awning.rotation.z = 0.32;
      });
    },

    "mai-nhat"({ top, m }) {
      // Chia hai khối mái để chừa giếng trời
      roof(top, m, m.roofJp, 0.7, 8.55, -0.15, 5.15, 7.5, 1.25, 1.9);
      roof(top, m, m.roofJp, 11.05, 18.6, -0.15, 5.15, 7.5, 1.25, 1.9);
    },

    "mai-thai"({ f2, top, m }) {
      roof(top, m, m.roofTh, 1.0, 8.55, -0.15, 5.15, 7.45, 2.5, 0);
      roof(top, m, m.roofTh, 11.05, 18.5, -0.15, 5.15, 7.45, 2.5, 0);
      // Mái chồng phía trước
      roof(top, m, m.roofTh, 0.35, 2.4, 0.9, 4.1, 7.25, 1.6, 0);
      add(top, new THREE.TorusGeometry(0.24, 0.05, 10, 24), m.oakDark, 0.33, 7.9, 2.5).rotation.y = Math.PI / 2;
      // Mái hiên tầng 2
      box(f2, 0.95, 0.07, 5.0, m.roofTh, 0.9, -0.02, 2.5).rotation.z = 0.36;
    }
  };

  // Phào khung (tân cổ điển) và ốp gỗ chân tường (Indochine) trên cả hai mặt tường
  const buildWall3D = P.buildWall3D;
  P.buildWall3D = function (wall, h) {
    const g = buildWall3D.call(this, wall, h);
    if (style !== "tan-co-dien" && style !== "indochine") return g;
    const m = this.mats;
    g.children.slice().forEach((w) => {
      if (!w.isMesh || (w.material !== m.wallInt && w.material !== m.wallExt)) return;
      const p = w.geometry.parameters;
      if (!p || p.height < 1.8 || p.width < 0.5) return;
      // Tường bao: chỉ ốp mặt trong nhà (hướng về tâm nhà)
      const mx = (wall.x1 + wall.x2) / 2, mz = (wall.z1 + wall.z2) / 2;
      const angle = g.rotation.y;
      const inward = Math.sign((12.5 - mx) * Math.sin(angle) + (2.5 - mz) * Math.cos(angle)) || 1;
      (wall.exterior ? [inward] : [-1, 1]).forEach((side) => {
        const z = w.position.z + side * (p.depth / 2 + 0.012);
        const x = w.position.x;
        const bar = (bw, bh, mat, bx, by) => box(g, bw, bh, 0.022, mat, bx, by, z);
        if (style === "indochine") {
          bar(p.width, 0.9, m.oakDark, x, 0.45);
          bar(p.width, 0.07, m.oakLight, x, 0.94);
          for (let i = 0.25; i < p.width; i += 0.3) bar(0.03, 0.74, m.oakLight, x - p.width / 2 + i, 0.46);
        } else {
          const n = Math.max(1, Math.round(p.width / 1.2));
          const cell = p.width / n;
          for (let i = 0; i < n; i++) {
            const cx = x - p.width / 2 + cell * (i + 0.5);
            [[0.2, 0.9], [1.1, p.height - 0.3]].forEach(([y0, y1]) => {
              bar(cell - 0.2, 0.035, m.trim, cx, y0);
              bar(cell - 0.2, 0.035, m.trim, cx, y1);
              [-1, 1].forEach((e) => bar(0.035, y1 - y0, m.trim, cx + (e * (cell - 0.2)) / 2, (y0 + y1) / 2));
            });
          }
        }
      });
    });
    return g;
  };

  /* ---------- Gắn vào nhà ---------- */
  const rebuildHouse = P.rebuildHouse;
  P.rebuildHouse = function () {
    rebuildHouse.call(this);
    if (!BUILD[style]) return;
    const floors = this.data.floors.map((f) => this.floorGroups[f.id]);
    const groups = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
    BUILD[style]({ f1: groups[0], f2: groups[1], top: groups[2], m: this.mats });
    [0, 1].forEach((i) => {
      groups[i].name = "styleDecor";
      floors[i].add(groups[i]);
      // Hiện đại, tân cổ điển thay lam gỗ bằng mặt tiền riêng
      if (style === "hien-dai" || style === "tan-co-dien") {
        floors[i].children.forEach((c) => { if (c.name === "louver") c.visible = false; });
      }
    });
    this.roofGroup.add(groups[2]);
  };

  const applyViewMode = P.applyViewMode;
  P.applyViewMode = function () {
    applyViewMode.apply(this, arguments);
    Object.values(this.floorGroups).forEach((fg) => {
      fg.children.forEach((c) => {
        if (c.name === "styleDecor") c.visible = this.viewMode !== "cutaway-all";
      });
    });
  };

  /* ---------- Ô chọn trên thanh công cụ ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    const app = window.__houseApp;
    const before = document.getElementById("btn-style-picker");
    if (!app || !app.model3d || !before) return;
    const model = app.model3d;
    const select = document.createElement("select");
    select.id = "theme-select";
    select.className = "btn btn-xs btn-outline";
    select.title = "Phong cách kiến trúc (giữ nguyên mặt bằng và đồ đạc)";
    select.setAttribute("aria-label", "Phong cách kiến trúc");
    select.innerHTML = STYLES.map(([id, name]) => `<option value="${id}">🏡 ${name}</option>`).join("");
    select.value = style;
    before.parentNode.insertBefore(select, before);

    // Góc nhìn mặt tiền, lùi đủ xa để thấy cả mái
    function frameFacade() {
      const cam = model.camera, tgt = model.controls.target;
      model.setCameraPreset("front", true);
      cam.position.sub(tgt).multiplyScalar(1.3).add(tgt);
      cam.position.y += 1.2;
      tgt.y += 0.8;
      model.controls.update();
      model.wakeRender(30);
    }

    select.addEventListener("change", () => {
      style = select.value;
      try { localStorage.setItem(KEY, style); } catch (_) {}
      if (model.walk.active) model.setWalkMode(false);
      if (model.tour.active) model.stopAutoTour(false);
      model.rebuildHouse();
      model.applyViewMode();
      // Chuyển sang mặt tiền để thấy ngay thay đổi
      document.querySelector('[data-view3d="full-roof"]').click();
      frameFacade();
      model.requestShadowUpdate();
    });
  });
})();
