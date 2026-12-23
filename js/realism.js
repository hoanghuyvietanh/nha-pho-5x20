/**
 * LỚP LÀM THẬT CHO MÔ HÌNH 3D
 * Nạp sau model3d.js. Muốn quay về kiểu cũ: bỏ dòng <script src="js/realism.js"> trong index.html.
 * - Ánh sáng phản chiếu môi trường, bóng đổ mịn hơn
 * - Vân gỗ, gạch, đá đúng kích thước thật
 * - Nội thất bo cạnh, lá cây, ô tô, bóng tiếp xúc sàn
 */
(function () {
  const P = window.Model3DRenderer && window.Model3DRenderer.prototype;
  if (!P || !window.THREE) return;
  const TILE = 2.4; // 1 ô hoa văn = 2,4 m ngoài thực tế
  const IS_MOBILE = window.innerWidth <= 768 || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  const TEX_HI = IS_MOBILE ? 512 : 1024;
  const TEX_LO = IS_MOBILE ? 256 : 512;

  // Số ngẫu nhiên cố định để mỗi lần tải trang nhìn giống nhau
  const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  function tex(size, draw, linear) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    draw(c.getContext("2d"), size, rng(size + 7));
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = linear ? THREE.LinearEncoding : THREE.sRGBEncoding;
    t.anisotropy = IS_MOBILE ? 4 : 8;
    return t;
  }

  const shade = (hex, k) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

  function woodDraw(base, grain, planks) {
    return (ctx, S, r) => {
      const rh = S / planks;
      for (let i = 0; i < planks; i++) {
        let x = -r() * S * 0.5;
        while (x < S) {
          const len = S * (0.35 + r() * 0.4);
          ctx.save();
          ctx.beginPath();
          ctx.rect(x, i * rh, len, rh);
          ctx.clip();
          ctx.fillStyle = shade(base, 0.86 + r() * 0.26);
          ctx.fillRect(x, i * rh, len, rh);
          ctx.strokeStyle = grain;
          for (let g = 0; g < 16; g++) {
            const y = i * rh + r() * rh;
            ctx.globalAlpha = 0.08 + r() * 0.22;
            ctx.lineWidth = 0.6 + r() * 1.8;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.bezierCurveTo(x + len * 0.3, y + (r() - 0.5) * 9, x + len * 0.7, y + (r() - 0.5) * 9, x + len, y + (r() - 0.5) * 4);
            ctx.stroke();
          }
          ctx.restore();
          ctx.globalAlpha = 0.45;
          ctx.fillStyle = "#3b2414";
          ctx.fillRect(x, i * rh, 1.5, rh);
          ctx.globalAlpha = 1;
          x += len;
        }
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = "#3b2414";
        ctx.fillRect(0, i * rh, S, 1.5);
        ctx.globalAlpha = 1;
      }
    };
  }

  function tileDraw(base, grout, n, speckle) {
    return (ctx, S, r) => {
      const s = S / n;
      ctx.fillStyle = grout;
      ctx.fillRect(0, 0, S, S);
      for (let y = 0; y < n; y++) {
        for (let x = 0; x < n; x++) {
          ctx.fillStyle = shade(base, 0.95 + r() * 0.09);
          ctx.fillRect(x * s + 2, y * s + 2, s - 4, s - 4);
          for (let k = 0; k < speckle; k++) {
            ctx.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.22)" : "rgba(70,62,55,0.14)";
            ctx.fillRect(x * s + 3 + r() * (s - 8), y * s + 3 + r() * (s - 8), 1 + r() * 2.5, 1 + r() * 2.5);
          }
        }
      }
    };
  }

  P.buildFloorTexturePair = function (kind, baseHex, grainHex) {
    if (kind === "tile") {
      return {
        map: tex(TEX_HI, tileDraw(baseHex, grainHex, 4, IS_MOBILE ? 140 : 260)),
        bump: tex(TEX_LO, tileDraw("#dddddd", "#555555", 4, 0), true),
        roughness: 0.22
      };
    }
    return {
      map: tex(TEX_HI, woodDraw(baseHex, grainHex, 15)),
      bump: tex(TEX_LO, woodDraw("#cccccc", "#777777", 15), true),
      roughness: 0.38
    };
  };

  const createMaterials = P.createMaterials;
  P.createMaterials = function () {
    createMaterials.call(this);
    const m = this.mats;
    const set = (mat, map, rough) => {
      if (mat.map && mat.map !== map) mat.map.dispose();
      mat.map = map;
      mat.color.set(0xffffff);
      mat.roughness = rough;
      mat.needsUpdate = true;
    };
    set(m.oakDark, tex(TEX_LO, woodDraw("#7d4f2c", "#3a2110", 4)), 0.42);
    set(m.oakLight, tex(TEX_LO, woodDraw("#cfa374", "#8a5e36", 3)), 0.44);
    set(m.stone, tex(TEX_HI, tileDraw("#bdb6ac", "#8d877e", 6, IS_MOBILE ? 220 : 420)), 0.7);
    set(m.deck, tex(TEX_HI, woodDraw("#9c6b40", "#4e3018", 20)), 0.6);

    // Vải dệt
    const weave = tex(256, (ctx, S, r) => {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) {
        const v = Math.floor(80 + r() * 100);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(r() * S, r() * S, i % 2 ? 4 : 1, i % 2 ? 1 : 4);
      }
    }, true);
    weave.repeat.set(3, 3);
    [m.fabricCream, m.fabricWarm, m.fabricAccent].forEach((f) => {
      f.bumpMap = weave;
      f.bumpScale = 0.012;
      f.roughness = 0.96;
    });

    Object.assign(m.glass, { opacity: 0.2, metalness: 0.0, roughness: 0.02 });
    m.glass.depthWrite = false;
    m.carBody.roughness = 0.12;
    m.carBody.metalness = 0.5;
    m.metal.roughness = 0.22;
    m.ceramic.roughness = 0.12;
    m.foliage.color.set(0x3f7a32);
    m.foliageLight.color.set(0x5e9a3e);
    m.foliageDark.color.set(0x2c5a26);
    Object.values(m).forEach((mat) => {
      if (!mat.map && mat !== m.glass) mat.color.convertSRGBToLinear();
    });
  };

  const applyPaintColors = P.applyPaintColors;
  P.applyPaintColors = function (wall, ext) {
    applyPaintColors.call(this, wall, ext);
    this.mats.wallInt.color.convertSRGBToLinear();
    this.mats.wallExt.color.convertSRGBToLinear();
  };

  /* ---------- Ánh sáng môi trường ---------- */
  function buildEnvironment(renderer) {
    const scene = new THREE.Scene();
    const geo = new THREE.SphereGeometry(20, 32, 16);
    const pos = geo.attributes.position;
    const colors = [];
    const sky = new THREE.Color(0xbcd6f2), horizon = new THREE.Color(0xfff3e2), ground = new THREE.Color(0x8a7a66);
    for (let i = 0; i < pos.count; i++) {
      const h = pos.getY(i) / 20;
      const c = horizon.clone().lerp(h > 0 ? sky : ground, Math.min(1, Math.abs(h) * 2.2));
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    // Vài mảng sáng giả cửa sổ để kim loại, kính, gạch men có điểm phản chiếu
    [[-12, 8, 6], [10, 10, -9], [3, 15, 4]].forEach(([x, y, z]) => {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.7, 3.3) }));
      panel.position.set(x, y, z);
      panel.lookAt(0, 0, 0);
      scene.add(panel);
    });
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(scene, 0.04).texture;
    pmrem.dispose();
    return env;
  }

  function balanceLight(app) {
    const night = app.nightMode;
    if (!night) {
      app.hemiLight.intensity = 0.24;
      app.ambientLight.intensity = 0.04;
      app.fillLight.intensity = 0.2;
    }
    app.renderer.toneMappingExposure = night ? 0.85 : 0.9;
    (app.groundMeshes || []).forEach((g) => g.material.color.setScalar(night ? 0.12 : 1));
    Object.values(app.mats || {}).forEach((m) => {
      m.envMapIntensity = night ? 0.1 : m === app.mats.glass ? 1.4 : 0.45;
    });
  }

  const initThree = P.initThree;
  P.initThree = function () {
    initThree.call(this);
    if (IS_MOBILE) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    }
    this.scene.environment = buildEnvironment(this.renderer);
    const size = IS_MOBILE ? 1024 : 2048;
    this.sunLight.shadow.mapSize.set(size, size);
    this.sunLight.shadow.radius = 2.5;

    const grass = tex(512, (ctx, S, r) => {
      ctx.fillStyle = "#7f8f5c";
      ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 14000; i++) {
        ctx.fillStyle = shade("#7f8f5c", 0.75 + r() * 0.55);
        ctx.fillRect(r() * S, r() * S, 2, 2 + r() * 4);
      }
    });
    grass.repeat.set(36, 36);
    const paver = tex(512, tileDraw("#b9b1a5", "#80786d", 4, 120));
    paver.repeat.set(1, 9);
    this.scene.children.forEach((o) => {
      const p = o.isMesh && o.geometry.parameters;
      if (!p) return;
      const map = o.geometry.type === "PlaneGeometry" && p.width === 110 ? grass : p.width === 2 && p.depth === 18 ? paver : null;
      if (!map) return;
      o.material.map = map;
      o.material.color.set(0xffffff);
      (this.groundMeshes = this.groundMeshes || []).push(o);
    });
  };

  const setData = P.setData;
  P.setData = function (data) {
    setData.call(this, data);
    balanceLight(this);
  };

  const updateSun = P.updateSun;
  P.updateSun = function (hour, season) {
    const out = updateSun.call(this, hour, season);
    if (!this.nightMode) this.sunLight.intensity *= 1.35; // bóng nắng rõ khối hơn
    return out;
  };

  const setNightMode = P.setNightMode;
  P.setNightMode = function (on) {
    setNightMode.call(this, on);
    balanceLight(this);
  };

  /* ---------- Hoa văn đúng tỷ lệ trên sàn và tường gạch ---------- */
  const buildFloor3D = P.buildFloor3D;
  P.buildFloor3D = function (floor) {
    const group = buildFloor3D.call(this, floor);
    this.pickables.forEach((mesh) => {
      if (mesh.userData.floor !== floor) return;
      const pos = mesh.geometry.attributes.position;
      const uv = mesh.geometry.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + mesh.position.x) / TILE, (pos.getZ(i) + mesh.position.z) / TILE);
      }
      uv.needsUpdate = true;
    });
    return group;
  };

  const buildWall3D = P.buildWall3D;
  P.buildWall3D = function (wall, h) {
    const g = buildWall3D.call(this, wall, h);
    g.children.forEach((m) => {
      if (!m.isMesh || m.material !== this.mats.wallBrick) return;
      m.material.map.repeat.set(1, 1);
      const pos = m.geometry.attributes.position;
      const uv = m.geometry.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + m.position.x + pos.getZ(i)) / 1.2, (pos.getY(i) + m.position.y) / 0.6);
      }
      uv.needsUpdate = true;
    });
    return g;
  };

  /* ---------- Nội thất ---------- */
  function roundedBox(w, h, d, r) {
    const g = new THREE.BoxGeometry(w, h, d, 5, 5, 5);
    const pos = g.attributes.position, nor = g.attributes.normal;
    const v = new THREE.Vector3(), c = new THREE.Vector3();
    const half = [w / 2, h / 2, d / 2];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // dồn các vòng chia vào sát mép để góc tròn đều
      ["x", "y", "z"].forEach((a, k) => {
        const step = Math.round((v[a] / half[k]) * 2.5 + 2.5);
        const edge = half[k] - r;
        v[a] = [-half[k], -edge - r * 0.6, -edge, edge, edge + r * 0.6, half[k]][step];
        c[a] = Math.max(-edge, Math.min(edge, v[a]));
      });
      const n = v.clone().sub(c).normalize();
      v.copy(c).addScaledVector(n, r);
      pos.setXYZ(i, v.x, v.y, v.z);
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    return g;
  }

  let leafGeo, shadowMat;
  function leaves(mesh, seed) {
    if (!leafGeo) {
      const s = new THREE.Shape();
      s.moveTo(0, -0.07);
      s.quadraticCurveTo(0.052, 0, 0, 0.075);
      s.quadraticCurveTo(-0.052, 0, 0, -0.07);
      leafGeo = new THREE.ShapeGeometry(s, 5);
      leafGeo.userData.shared = true;
    }
    const radius = mesh.geometry.parameters.radius;
    const density = IS_MOBILE ? 750 : 1400;
    const maxLeaves = IS_MOBILE ? 110 : 230;
    const count = Math.round(Math.max(IS_MOBILE ? 36 : 60, Math.min(maxLeaves, radius * radius * density)));
    const mat = mesh.material.clone();
    mat.side = THREE.DoubleSide;
    mat.roughness = 0.6;
    const inst = new THREE.InstancedMesh(leafGeo, mat, count);
    const r = rng(seed * 97 + 11), o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      o.position.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(radius * (0.45 + r() * 0.7));
      o.rotation.set(r() * 6.3, r() * 6.3, r() * 6.3);
      o.scale.setScalar(0.7 + r() * 0.7);
      o.updateMatrix();
      inst.setMatrixAt(i, o.matrix);
    }
    inst.position.copy(mesh.position);
    inst.castShadow = true;
    inst.receiveShadow = true;
    return inst;
  }

  function contactShadow(item) {
    if (!shadowMat) {
      const map = tex(128, (ctx, S) => {
        ctx.shadowColor = "rgba(0,0,0,0.9)";
        ctx.shadowBlur = 20;
        ctx.shadowOffsetX = S;
        ctx.fillRect(-S + 22, 22, S - 44, S - 44);
      });
      shadowMat = new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.42, depthWrite: false });
      shadowMat.userData.shared = true;
    }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(item.w * 1.35, item.d * 1.35), shadowMat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(item.x + item.w / 2, 0.048, item.z + item.d / 2);
    return m;
  }

  // Ô tô: thân vát theo dáng sedan, kính tối, bánh có mâm
  function buildCar(mats, item) {
    const g = new THREE.Group();
    const L = item.w, W = item.d * 0.9;
    const glass = new THREE.MeshStandardMaterial({ color: 0x17222c, roughness: 0.04, metalness: 0.85 });
    const extrude = (pts, width, mat, bevel) => {
      const s = new THREE.Shape();
      s.moveTo(pts[0][0] * L, pts[0][1]);
      pts.slice(1).forEach((p) => (p.length === 4 ? s.quadraticCurveTo(p[0] * L, p[1], p[2] * L, p[3]) : s.lineTo(p[0] * L, p[1])));
      const geo = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 12 });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(item.x, 0, item.z + (item.d - width) / 2 + bevel);
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    };
    extrude([[0.04, 0.34], [0.01, 0.5, 0.04, 0.68], [0.12, 0.84, 0.3, 0.9], [0.88, 0.94], [0.99, 0.88, 0.98, 0.62], [0.96, 0.34]], W, mats.carBody, 0.09);
    extrude([[0.29, 0.9], [0.43, 1.37], [0.54, 1.46, 0.68, 1.39], [0.86, 0.93]], W * 0.86, glass, 0.07);
    extrude([[0.43, 1.37], [0.54, 1.5, 0.68, 1.4], [0.55, 1.42, 0.43, 1.37]], W * 0.84, mats.carBody, 0.04);
    const wheel = (x, z) => {
      const tire = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.095, 14, 28), mats.tire);
      tire.position.set(x, 0.33, z);
      tire.castShadow = true;
      g.add(tire);
      const rimGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.14, 24);
      rimGeo.rotateX(Math.PI / 2);
      const rim = new THREE.Mesh(rimGeo, mats.metal);
      rim.position.copy(tire.position);
      g.add(rim);
    };
    const cz = item.z + item.d / 2;
    [0.2, 0.8].forEach((fx) => [-1, 1].forEach((side) => wheel(item.x + fx * L, cz + side * W * 0.49)));
    [-1, 1].forEach((side) => {
      const head = new THREE.Mesh(roundedBox(0.08, 0.1, 0.34, 0.035), mats.lampShade);
      head.position.set(item.x + 0.04, 0.66, cz + side * W * 0.32);
      g.add(head);
      const tail = new THREE.Mesh(roundedBox(0.08, 0.1, 0.34, 0.035), mats.carRed);
      tail.position.set(item.x + L - 0.03, 0.72, cz + side * W * 0.32);
      g.add(tail);
    });
    return g;
  }

  const buildFurniture3D = P.buildFurniture3D;
  P.buildFurniture3D = function (item) {
    const g = item.type === "car" ? buildCar(this.mats, item) : buildFurniture3D.call(this, item);
    if (!g) return g;
    const m = this.mats;
    const soft = [m.fabricCream, m.fabricWarm, m.fabricAccent];
    const foliage = [m.foliage, m.foliageLight, m.foliageDark];
    g.children.slice().forEach((child, i) => {
      if (!child.isMesh || item.type === "car") return;
      const p = child.geometry.parameters;
      if (child.geometry.type === "DodecahedronGeometry" && foliage.includes(child.material)) {
        g.add(leaves(child, i + Math.round(item.x * 10)));
        child.geometry.dispose();
        g.remove(child);
      } else if (child.geometry.type === "BoxGeometry") {
        const min = Math.min(p.width, p.height, p.depth);
        if (min < 0.03 || item.type === "rug") return;
        const r = soft.includes(child.material) ? Math.min(0.08, min * 0.45) : Math.min(0.012, min * 0.3);
        child.geometry.dispose();
        child.geometry = roundedBox(p.width, p.height, p.depth, r);
      }
    });
    if (item.type !== "rug" && item.w && item.d) g.add(contactShadow(item));
    return g;
  };
})();
