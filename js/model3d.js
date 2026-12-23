/**
 * ============================================================================
 * MÔ HÌNH 3D THREE.JS TƯƠNG TÁC + MÔ PHỎNG NẮNG GIÓ (ĐỌC TỪ HOUSE_DATA)
 * ============================================================================
 * - Dùng chung 100% tọa độ (x, z, w, d) từ window.HOUSE_DATA với Mặt bằng 2D.
 * - Phong cách ấm cúng hiện đại (gỗ sồi ấm, tường kem, đá tự nhiên, cây xanh).
 * - Xem từng tầng, bóc mái, đóng mái, tách tầng (Exploded), xoay/zoom tự do.
 * - Mô phỏng góc chiếu mặt trời thực tế tại TP. Thanh Hóa (19.81°N) theo mặt tiền Tây Nam (225°).
 */
(function () {
  class Model3DRenderer {
    constructor(container, options = {}) {
      this.container = container;
      this.onSelectRoom = options.onSelectRoom || (() => {});
      this.viewMode = "cutaway-all"; // 'cutaway-all' | 'full-roof' | 'floor-1' | 'floor-2' | 'exploded'
      this.showAirflow = false;
      this.sunHour = 15.5;
      this.sunSeason = "summer";
      this.data = null;

      this.floorGroups = {};
      this.roofGroup = null;
      this.airflowGroup = null;
      this.airflowParticles = [];
      this.pickables = [];
      this.highlightMesh = null;
      this.selectedRoomId = null;
      this.animatedDoors = [];
      this.animatedSliders = [];

      // Step 1: First-Person Walk Mode state (eye height 1.6m, collisions, stairs, mobile joystick)
      this.walk = {
        active: false,
        prevViewMode: "cutaway-all",
        x: 3.1,
        feetY: 0.0,
        z: 2.25,
        yaw: 0.0,
        pitch: -0.02,
        bobPhase: 0,
        keys: {},
        joyX: 0,
        joyY: 0,
        turnBtn: 0,
        isDraggingLook: false,
        lastLookX: 0,
        lastLookY: 0,
        colliders: [],
        wallCores: [],
        hitWallTimer: 0,
        lastRoomId: null
      };
      this.onWalkUpdate = options.onWalkUpdate || (() => {});
      this.onTourUpdate = options.onTourUpdate || (() => {});
      this.onViewModeChange = options.onViewModeChange || (() => {});

      // Step 2: Smooth camera fly-to animation & Guided Auto Tour state
      this.flyAnim = null;
      this.tour = {
        active: false,
        paused: false,
        index: 0,
        elapsed: 0,
        stops: []
      };

      // Step 4: Night Mode & Live Material Customization state
      this.nightMode = false;
      this.nightLightGroups = [];
      this.emissiveLampMats = [];
      this.starField = null;

      // Performance: Pause 3D completely when hidden (Budget/2D tab) & on-demand rendering when idle
      this.paused = false;
      this._rafId = null;
      this._renderFramesLeft = 60;
      this._clock = new THREE.Clock();

      this.initThree();
      this.createMaterials();
      this.initWalkInputs();
      this.startLoop();
    }

    initThree() {
      const w = this.container.clientWidth || 720;
      const h = this.container.clientHeight || 560;

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color(0xe9eff3);
      this.scene.fog = new THREE.Fog(0xe9eff3, 42, 95);

      this.camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 160);
      this.camera.position.set(10, 17, 22);

      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.shadowMap.autoUpdate = false;
      this.renderer.shadowMap.needsUpdate = true;
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.94;

      this.container.insertBefore(this.renderer.domElement, this.container.firstChild);

      this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.06;
      this.controls.maxPolarAngle = Math.PI * 0.49;
      this.controls.minDistance = 1.2;
      this.controls.maxDistance = 48;
      this.controls.target.set(10, 2.2, 2.5);
      this.controls.update();

      // Cancel camera fly-to immediately if the user grabs the camera manually
      this.controls.addEventListener("start", () => {
        this.wakeRender(50);
        this.planFramed = false;
        if (this.flyAnim) this.flyAnim = null;
        if (this.tour.active && !this.tour.paused) {
          this.tour.paused = true;
          this.emitTourState();
        }
      });
      this.controls.addEventListener("change", () => {
        this.wakeRender(25);
      });

      // Lighting (Day + Soft Shadows + Warm Interior Bounce Fill)
      this.hemiLight = new THREE.HemisphereLight(0xf6f9fc, 0xcabaa5, 0.62);
      this.scene.add(this.hemiLight);

      this.ambientLight = new THREE.AmbientLight(0xfff5e8, 0.22);
      this.scene.add(this.ambientLight);

      // Gentle shadowless bounce fill light from opposite angle so walls have crisp 3D depth
      this.fillLight = new THREE.DirectionalLight(0xffe7cc, 0.28);
      this.fillLight.position.set(22, 10, -12);
      this.scene.add(this.fillLight);

      this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.38);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.radius = 3.5;
      this.sunLight.shadow.camera.near = 2;
      this.sunLight.shadow.camera.far = 62;
      const d = 14;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0003;
      this.sunLight.shadow.normalBias = 0.025;
      this.sunLight.target.position.set(10, 1.5, 2.5);
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      // Visible Sun / Moon indicator orb
      this.sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 18, 18),
        new THREE.MeshBasicMaterial({ color: 0xffc65c })
      );
      this.scene.add(this.sunOrb);

      // Night Mode Star Field Dome (hidden during day)
      const starCount = 420;
      const starPos = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.42;
        const r = 68 + Math.random() * 14;
        starPos[i * 3] = 10 + r * Math.sin(phi) * Math.cos(theta);
        starPos[i * 3 + 1] = Math.max(8, r * Math.cos(phi));
        starPos[i * 3 + 2] = 2.5 + r * Math.sin(phi) * Math.sin(theta);
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
      this.starField = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xf4f7ff, size: 0.42, transparent: true, opacity: 0.85 })
      );
      this.starField.visible = false;
      this.scene.add(this.starField);

      // Ground context plane + neighborhood sidewalk
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(110, 110),
        new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(10, -0.06, 2.5);
      ground.receiveShadow = true;
      this.scene.add(ground);

      // Street & Sidewalk in front of Southwest facade (x < 0)
      const sidewalk = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 0.08, 18),
        new THREE.MeshStandardMaterial({ color: 0xd5cec4, roughness: 0.9 })
      );
      sidewalk.position.set(-1.1, -0.02, 2.5);
      sidewalk.receiveShadow = true;
      this.scene.add(sidewalk);

      const road = new THREE.Mesh(
        new THREE.BoxGeometry(6.0, 0.04, 24),
        new THREE.MeshStandardMaterial({ color: 0x6f7175, roughness: 0.92 })
      );
      road.position.set(-5.1, -0.04, 2.5);
      road.receiveShadow = true;
      this.scene.add(road);

      // House root group
      this.houseGroup = new THREE.Group();
      this.scene.add(this.houseGroup);

      // Highlight outline
      const hlGeo = new THREE.BoxGeometry(1, 0.08, 1);
      const hlMat = new THREE.MeshBasicMaterial({
        color: 0xd97724,
        transparent: true,
        opacity: 0.32,
        depthWrite: false
      });
      this.highlightMesh = new THREE.Mesh(hlGeo, hlMat);
      this.highlightMesh.visible = false;
      this.scene.add(this.highlightMesh);

      // Raycasting for clicking rooms in 3D
      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();
      this._downPos = { x: 0, y: 0 };

      this.renderer.domElement.addEventListener("pointerdown", (e) => {
        this._downPos = { x: e.clientX, y: e.clientY };
      });
      this.renderer.domElement.addEventListener("pointerup", (e) => {
        if (this.walk && this.walk.active) return;
        const dist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
        if (dist < 5) this.handleClick(e);
      });

      window.addEventListener("resize", () => this.resize());
      if (window.ResizeObserver) {
        this._ro = new ResizeObserver(() => {
          requestAnimationFrame(() => this.resize());
        });
        this._ro.observe(this.container);
      }
    }

    makeCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1, isLinear = false) {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      drawFn(c.getContext("2d"), w, h);
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
      tex.encoding = isLinear ? THREE.LinearEncoding : THREE.sRGBEncoding;
      return tex;
    }

    buildFloorTexturePair(kind, baseHex, grainHex) {
      const hexToRgb = (hex) => {
        const clean = hex.replace("#", "");
        return [
          parseInt(clean.substring(0, 2), 16),
          parseInt(clean.substring(2, 4), 16),
          parseInt(clean.substring(4, 6), 16)
        ];
      };
      const [br, bg, bb] = hexToRgb(baseHex);

      if (kind === "tile") {
        const map = this.makeCanvasTex(512, 512, (ctx, w, h) => {
          ctx.fillStyle = baseHex;
          ctx.fillRect(0, 0, w, h);
          const step = 128;
          for (let y = 0; y < h; y += step) {
            for (let x = 0; x < w; x += step) {
              const v = ((x * 5 + y * 11) % 10) - 5;
              ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, br + v))},${Math.min(255, Math.max(0, bg + v))},${Math.min(255, Math.max(0, bb + v))})`;
              ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
              // Subtle marble/stone veining
              ctx.strokeStyle = grainHex;
              ctx.globalAlpha = 0.22;
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.moveTo(x + 12, y + 25 + ((x + y) % 40));
              ctx.bezierCurveTo(x + 48, y + 18, x + 78, y + 95, x + step - 10, y + 80);
              ctx.stroke();
              ctx.globalAlpha = 1;
            }
          }
          ctx.strokeStyle = grainHex;
          ctx.lineWidth = 3;
          for (let i = 0; i <= 4; i++) {
            ctx.beginPath(); ctx.moveTo(i * step, 0); ctx.lineTo(i * step, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * step); ctx.lineTo(w, i * step); ctx.stroke();
          }
        }, 2, 2);

        const bump = this.makeCanvasTex(256, 256, (ctx, w, h) => {
          ctx.fillStyle = "#e6e6e6";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#444444";
          ctx.lineWidth = 2;
          for (let i = 0; i <= 4; i++) {
            ctx.beginPath(); ctx.moveTo(i * 64, 0); ctx.lineTo(i * 64, h); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(0, i * 64); ctx.lineTo(w, i * 64); ctx.stroke();
          }
        }, 2, 2, true);
        return { map, bump, roughness: 0.28 };
      }

      // Rich procedural wood planks + bump map
      const map = this.makeCanvasTex(512, 512, (ctx, w, h) => {
        ctx.fillStyle = baseHex;
        ctx.fillRect(0, 0, w, h);
        const rows = 8;
        const rh = h / rows;
        for (let i = 0; i < rows; i++) {
          const shade = ((i * 7) % 5 - 2) * 6;
          ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, br + shade))}, ${Math.min(255, Math.max(0, bg + shade))}, ${Math.min(255, Math.max(0, bb + shade))})`;
          ctx.fillRect(0, i * rh, w, rh - 1.5);
          // Fine wood grain fibers
          ctx.strokeStyle = grainHex;
          ctx.globalAlpha = 0.22;
          ctx.lineWidth = 1.1;
          for (let g = 0; g < 6; g++) {
            const gy = i * rh + ((g + 0.5) * rh) / 6;
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.bezierCurveTo(w * 0.3, gy + (g % 2 ? 2.2 : -2.2), w * 0.7, gy + (g % 2 ? -1.8 : 1.8), w, gy);
            ctx.stroke();
          }
          // Subtle wood knot
          ctx.globalAlpha = 0.16;
          ctx.beginPath();
          ctx.ellipse(((i * 197 + 80) % (w - 40)) + 20, i * rh + rh * 0.52, 9, 3.2, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          // Staggered plank seam
          const seam = (i * 179 + 64) % w;
          ctx.strokeStyle = "rgba(65, 38, 16, 0.34)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(seam, i * rh);
          ctx.lineTo(seam, (i + 1) * rh);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i * rh);
          ctx.lineTo(w, i * rh);
          ctx.stroke();
        }
      }, 3, 2);

      const bump = this.makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#d8d8d8";
        ctx.fillRect(0, 0, w, h);
        const rh = h / 8;
        ctx.strokeStyle = "#555555";
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath(); ctx.moveTo(0, i * rh); ctx.lineTo(w, i * rh); ctx.stroke();
          const seam = (i * 89 + 32) % w;
          ctx.beginPath(); ctx.moveTo(seam, i * rh); ctx.lineTo(seam, (i + 1) * rh); ctx.stroke();
        }
      }, 3, 2, true);
      return { map, bump, roughness: 0.48 };
    }

    createMaterials() {
      const makeCanvasTex = (w, h, fn, rx, ry, lin) => this.makeCanvasTex(w, h, fn, rx, ry, lin);

      // Default warm oak floor pair
      const oakPair = this.buildFloorTexturePair("wood", "#c99a68", "#8f5d32");

      // Dark walnut wood texture (stairs, louvers, cabinetry)
      const walnutTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#8a5a32";
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(48, 26, 10, 0.25)";
        for (let y = 4; y < h; y += 9) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + ((y % 18) - 9) * 0.2); ctx.stroke();
        }
      }, 2, 2);

      // Subtle architectural plaster bump for painted walls
      const plasterBump = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#808080";
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 1800; i++) {
          const v = 115 + (i * 37) % 28;
          ctx.fillStyle = `rgb(${v},${v},${v})`;
          ctx.fillRect((i * 53) % w, (i * 97) % h, 2, 2);
        }
      }, 4, 2, true);

      // Warm architectural brick texture (front yard low walls & pillars)
      const brickTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#d9d1c5";
        ctx.fillRect(0, 0, w, h);
        const bh = 32, bw = 64;
        for (let row = 0; row < 8; row++) {
          const offset = (row % 2) * (bw / 2);
          for (let col = -1; col < 5; col++) {
            const shade = ((row * 5 + col * 11) % 16) - 8;
            ctx.fillStyle = `rgb(${182 + shade}, ${118 + shade}, ${84 + shade})`;
            ctx.fillRect(col * bw + offset + 2, row * bh + 2, bw - 4, bh - 4);
          }
        }
      }, 4, 2);

      // Natural granite stone yard paving + bump
      const stoneTex = makeCanvasTex(512, 512, (ctx, w, h) => {
        ctx.fillStyle = "#bab4ab";
        ctx.fillRect(0, 0, w, h);
        const step = 64;
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const v = ((x * 7 + y * 13) % 18) - 9;
            ctx.fillStyle = `rgb(${198 + v}, ${194 + v}, ${186 + v})`;
            ctx.fillRect(x + 2.5, y + 2.5, step - 5, step - 5);
            // Speckle
            ctx.fillStyle = "rgba(90,85,80,0.14)";
            for (let s = 0; s < 14; s++) {
              ctx.fillRect(x + 5 + ((s * 23 + y) % 52), y + 5 + ((s * 17 + x) % 52), 2, 2);
            }
          }
        }
      }, 2, 2);

      // Ceramic tile texture (WC & laundry)
      const tilePair = this.buildFloorTexturePair("tile", "#e6e2da", "#c3bdb1");

      // Wood deck texture (balcony)
      const deckTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#a37042";
        ctx.fillRect(0, 0, w, h);
        for (let x = 0; x < w; x += 24) {
          ctx.fillStyle = "#704723";
          ctx.fillRect(x, 0, 3, h);
          ctx.fillStyle = "rgba(255,230,200,0.08)";
          ctx.fillRect(x + 4, 0, 6, h);
        }
      }, 2, 2);

      // White pebble zen garden texture
      const pebbleTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = "#dcd8cf";
        ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) {
          const px = (i * 47) % w;
          const py = (i * 89) % h;
          const r = 3 + (i % 4);
          ctx.fillStyle = i % 3 === 0 ? "#f2efe9" : i % 3 === 1 ? "#cfc9be" : "#e3dfd6";
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }, 2, 3);

      this.mats = {
        wallInt: new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.86, bumpMap: plasterBump, bumpScale: 0.006 }),
        wallExt: new THREE.MeshStandardMaterial({ color: 0xeae0d0, roughness: 0.88, bumpMap: plasterBump, bumpScale: 0.008 }),
        wallBrick: new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 }),
        wallCap: new THREE.MeshStandardMaterial({ color: 0xd6cab8, roughness: 0.9 }),
        slabSide: new THREE.MeshStandardMaterial({ color: 0xdcd4c6, roughness: 0.88 }),
        oak: new THREE.MeshStandardMaterial({ map: oakPair.map, bumpMap: oakPair.bump, bumpScale: 0.015, roughness: oakPair.roughness }),
        oakDark: new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.52 }),
        oakLight: new THREE.MeshStandardMaterial({ color: 0xd5aa7a, roughness: 0.55 }),
        stone: new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.84 }),
        tile: new THREE.MeshStandardMaterial({ map: tilePair.map, bumpMap: tilePair.bump, bumpScale: 0.01, roughness: tilePair.roughness }),
        deck: new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.68 }),
        pebble: new THREE.MeshStandardMaterial({ map: pebbleTex, roughness: 0.92 }),
        glass: new THREE.MeshPhysicalMaterial({
          color: 0xa4d7ea, transparent: true, opacity: 0.30,
          roughness: 0.06, metalness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.04, side: THREE.DoubleSide
        }),
        mirror: new THREE.MeshStandardMaterial({ color: 0xdbeaf0, roughness: 0.06, metalness: 0.88 }),
        frameDark: new THREE.MeshStandardMaterial({ color: 0x35302c, roughness: 0.42, metalness: 0.45 }),
        fabricCream: new THREE.MeshStandardMaterial({ color: 0xf3eadc, roughness: 0.92 }),
        fabricWarm: new THREE.MeshStandardMaterial({ color: 0xd6b490, roughness: 0.9 }),
        fabricAccent: new THREE.MeshStandardMaterial({ color: 0xc27644, roughness: 0.88 }),
        ceramic: new THREE.MeshStandardMaterial({ color: 0xfcfcfb, roughness: 0.2, metalness: 0.05 }),
        metal: new THREE.MeshStandardMaterial({ color: 0xc4ccd1, roughness: 0.28, metalness: 0.78 }),
        brass: new THREE.MeshStandardMaterial({ color: 0xd6a449, roughness: 0.3, metalness: 0.8 }),
        foliage: new THREE.MeshStandardMaterial({ color: 0x4b7c42, roughness: 0.8 }),
        foliageLight: new THREE.MeshStandardMaterial({ color: 0x6ea35c, roughness: 0.78 }),
        foliageDark: new THREE.MeshStandardMaterial({ color: 0x365c30, roughness: 0.84 }),
        soil: new THREE.MeshStandardMaterial({ color: 0x564130, roughness: 0.96 }),
        carBody: new THREE.MeshStandardMaterial({ color: 0xf7f6f2, roughness: 0.22, metalness: 0.35 }),
        carRed: new THREE.MeshStandardMaterial({ color: 0xcc3328, roughness: 0.3, emissive: 0x330804 }),
        tire: new THREE.MeshStandardMaterial({ color: 0x242424, roughness: 0.88 }),
        skin: new THREE.MeshStandardMaterial({ color: 0xe6bfa0, roughness: 0.75 }),
        lampShade: new THREE.MeshStandardMaterial({ color: 0xfff5dc, roughness: 0.4, emissive: 0xffc970, emissiveIntensity: 0.08 })
      };
    }

    applyPaintColors(wallHex, extHex) {
      if (!this.mats) return;
      this.mats.wallInt.color.set(wallHex);
      if (extHex) this.mats.wallExt.color.set(extHex);
      else {
        const c = new THREE.Color(wallHex);
        c.offsetHSL(0, 0, -0.04);
        this.mats.wallExt.color.copy(c);
      }
      this.wakeRender(6);
    }

    applyFloorPreset(preset) {
      if (!this.mats || !preset) return;
      const pair = this.buildFloorTexturePair(preset.kind || "wood", preset.color, preset.grain || "#8f5d32");
      if (this.mats.oak.map) this.mats.oak.map.dispose();
      if (this.mats.oak.bumpMap) this.mats.oak.bumpMap.dispose();
      this.mats.oak.map = pair.map;
      this.mats.oak.bumpMap = pair.bump;
      this.mats.oak.roughness = pair.roughness;
      this.mats.oak.needsUpdate = true;
      this.wakeRender(6);
    }

    requestShadowUpdate() {
      if (this.renderer && this.renderer.shadowMap) {
        this.renderer.shadowMap.needsUpdate = true;
      }
      this.wakeRender(8);
    }

    wakeRender(frames = 30) {
      this._renderFramesLeft = Math.max(this._renderFramesLeft || 0, frames);
    }

    setPaused(paused) {
      const next = !!paused;
      if (this.paused === next) return;
      this.paused = next;
      if (next) {
        if (this._rafId) {
          cancelAnimationFrame(this._rafId);
          this._rafId = null;
        }
      } else {
        this._clock.getDelta();
        this.wakeRender(30);
        if (!this._rafId) this.startLoop();
      }
    }

    setData(data) {
      this.data = data;
      this.rebuildHouse();
      this.applyViewMode();
      if (this.nightMode) {
        this.setNightMode(true);
      } else {
        this.updateSun(this.sunHour, this.sunSeason);
      }
    }

    clearGroup(group) {
      const sharedMats = new Set(Object.values(this.mats || {}));
      group.traverse((obj) => {
        if (obj.geometry && !obj.geometry.userData?.shared) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((mat) => {
            if (!mat || sharedMats.has(mat) || mat.userData?.shared) return;
            if (mat.map) mat.map.dispose();
            if (mat.bumpMap) mat.bumpMap.dispose();
            mat.dispose();
          });
        }
      });
      while (group.children.length > 0) {
        group.remove(group.children[0]);
      }
    }

    rebuildHouse() {
      if (!this.data) return;
      this.clearGroup(this.houseGroup);
      this.floorGroups = {};
      this.pickables = [];
      this.airflowParticles = [];
      this.animatedDoors = [];
      this.animatedSliders = [];
      this.nightLightGroups = [];

      // Apply active paint/floor presets from HOUSE_DATA
      if (this.data.palette) {
        this.applyPaintColors(this.data.palette.wall || "#f5efe6", this.data.palette.wallExterior || "#eae0d0");
      }
      if (this.data.materialPresets) {
        const activeFl = (this.data.materialPresets.floors || []).find(
          (f) => f.id === this.data.materialPresets.activeFloor
        );
        if (activeFl) this.applyFloorPreset(activeFl);
      }

      // Build each floor from shared HOUSE_DATA
      this.data.floors.forEach((floor) => {
        const fg = this.buildFloor3D(floor);
        this.floorGroups[floor.id] = fg;
        this.houseGroup.add(fg);
      });

      // Build Roof with real skylight cutout & ventilated glass canopy
      this.roofGroup = this.buildRoof3D();
      this.houseGroup.add(this.roofGroup);

      // Build 3D Natural Ventilation Airflow Streamlines
      this.airflowGroup = this.buildAirflow3D();
      this.airflowGroup.visible = this.showAirflow;
      this.houseGroup.add(this.airflowGroup);

      // Build Wall & Railing Colliders directly from HOUSE_DATA (single source of truth)
      this.buildWalkColliders();

      // Refresh selection highlight if active
      if (this.selectedRoomId) {
        this.highlightRoomById(this.selectedRoomId);
      }
      this.requestShadowUpdate();
    }

    buildFloor3D(floor) {
      const group = new THREE.Group();
      group.position.y = floor.elevation;
      group.userData = { floorId: floor.id, baseElevation: floor.elevation };

      // 1. Structural Slab with real cutout for skylightVoid
      if (floor.slab) {
        const slabMesh = this.createSlabWithHole(floor.slab, floor.skylightVoid, 0.18, this.mats.slabSide);
        slabMesh.position.y = -0.18;
        slabMesh.receiveShadow = true;
        slabMesh.castShadow = true;
        group.add(slabMesh);
      }

      // 2. Room Floor Finishes (each clickable & synced with 2D!)
      floor.rooms.forEach((room) => {
        if (room.isVoid) return;

        // If this room contains the skylightVoid on Floor 2, skip the hole region visually using shape
        const mat = this.getFloorMat(room.floorType);
        const hasVoidOverlap =
          floor.skylightVoid &&
          room.x < floor.skylightVoid.x + floor.skylightVoid.w &&
          room.x + room.w > floor.skylightVoid.x &&
          room.z < floor.skylightVoid.z + floor.skylightVoid.d &&
          room.z + room.d > floor.skylightVoid.z;

        let mesh;
        if (hasVoidOverlap) {
          // Use 4 crisp box strips around the skylight opening so oak UVs match neighboring rooms seamlessly
          const v = floor.skylightVoid;
          mesh = new THREE.Group();
          const addStrip = (sx, sz, sw, sd) => {
            if (sw <= 0.01 || sd <= 0.01) return;
            const part = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.03, sd), mat);
            part.position.set(sx + sw / 2, 0.015, sz + sd / 2);
            part.receiveShadow = true;
            part.userData = { roomId: room.id, room, floor };
            this.pickables.push(part);
            mesh.add(part);
          };
          addStrip(room.x, room.z, room.w, v.z - room.z); // top strip
          addStrip(room.x, v.z + v.d, room.w, room.z + room.d - (v.z + v.d)); // bottom strip
          addStrip(room.x, v.z, v.x - room.x, v.d); // left strip
          addStrip(v.x + v.w, v.z, room.x + room.w - (v.x + v.w), v.d); // right strip
          group.add(mesh);
        } else {
          mesh = new THREE.Mesh(new THREE.BoxGeometry(room.w, 0.03, room.d), mat);
          mesh.position.set(room.x + room.w / 2, 0.015, room.z + room.d / 2);
          mesh.receiveShadow = true;
          mesh.userData = { roomId: room.id, room, floor };
          this.pickables.push(mesh);
          group.add(mesh);
        }

        // Dry pebble garden pit in Floor 1 central atrium
        if (room.hasDryGarden) {
          const dg = room.hasDryGarden;
          const border = new THREE.Mesh(new THREE.BoxGeometry(dg.w + 0.1, 0.07, dg.d + 0.1), this.mats.oakDark);
          border.position.set(dg.x + dg.w / 2, 0.035, dg.z + dg.d / 2);
          group.add(border);
          const peb = new THREE.Mesh(new THREE.BoxGeometry(dg.w, 0.08, dg.d), this.mats.pebble);
          peb.position.set(dg.x + dg.w / 2, 0.04, dg.z + dg.d / 2);
          peb.receiveShadow = true;
          group.add(peb);
        }
      });

      // 3. Skylight glass safety railing on Floor 2
      if (floor.skylightVoid) {
        const v = floor.skylightVoid;
        const railH = 1.02;
        const addRail = (x, z, w, d) => {
          const pane = new THREE.Mesh(new THREE.BoxGeometry(w, railH, d), this.mats.glass);
          pane.position.set(x, railH / 2, z);
          group.add(pane);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.05, d + 0.02), this.mats.oakDark);
          cap.position.set(x, railH, z);
          group.add(cap);
        };
        addRail(v.x + v.w / 2, v.z + v.d, v.w, 0.04); // bottom edge
        addRail(v.x, v.z + v.d / 2, 0.04, v.d);       // left edge
        addRail(v.x + v.w, v.z + v.d / 2, 0.04, v.d); // right edge
      }

      // 4. Walls & Openings
      const wallGroup = new THREE.Group();
      wallGroup.name = "walls";
      (floor.walls || []).forEach((w) => {
        wallGroup.add(this.buildWall3D(w, floor.height));
      });
      group.add(wallGroup);

      // Nhãn tên phòng và tên tầng
      floor.rooms.forEach((room) => {
        if (room.isVoid || room.w * room.d < 3.5) return;
        const label = this.makeLabel(room.shortName || room.name, 0.42, "rgba(255,255,255,0.9)", "#3a2a1c");
        label.name = "label";
        label.position.set(room.x + room.w / 2, 1.5, room.z + room.d / 2);
        group.add(label);
      });
      const title = this.makeLabel((floor.shortName || floor.name).toUpperCase(), 0.66, "#a85f2c", "#ffffff");
      title.name = "floorTitle";
      title.position.set(10, 1.5, -0.55);
      group.add(title);

      // 5. Southwest Sun-Breaker Louvers (lam gỗ chắn nắng Tây Nam)
      (floor.sunLouvers || []).forEach((lv) => {
        const step = (lv.zEnd - lv.zStart) / (lv.slats - 1);
        for (let i = 0; i < lv.slats; i++) {
          const slat = new THREE.Mesh(
            new THREE.BoxGeometry(lv.depth, floor.height - 0.15, lv.slatWidth),
            this.mats.oakDark
          );
          slat.position.set(lv.x, (floor.height - 0.15) / 2, lv.zStart + i * step);
          slat.castShadow = true;
          slat.receiveShadow = true;
          slat.name = "louver";
          slat.userData.fullY = slat.position.y;
          group.add(slat);
        }
      });

      // 6. Staircase 3D
      if (floor.staircase) {
        group.add(this.buildStaircase3D(floor.staircase));
      }

      // 7. Detailed Warm-Modern Furniture
      (floor.furniture || []).forEach((item) => {
        const fm = this.buildFurniture3D(item);
        if (fm) group.add(fm);
      });

      // 8. True-Scale 1.65m Human Figures (Step 3 - read from HOUSE_DATA.floors[].people)
      (floor.people || []).forEach((person) => {
        group.add(this.buildPerson3D(person));
      });

      // 9. Warm 3000K Nighttime Interior Lighting Group (Step 4)
      const nGroup = this.buildFloorNightLights(floor);
      nGroup.visible = this.nightMode;
      this.nightLightGroups.push(nGroup);
      group.add(nGroup);

      return group;
    }

    /**
     * Dựng mô hình người tỷ lệ chuẩn 1,65 m (Step 3) trực tiếp từ HOUSE_DATA
     */
    buildPerson3D(p) {
      const g = new THREE.Group();
      const scale = (p.height || 1.65) / 1.65;
      g.position.set(p.x, 0.03, p.z);
      g.rotation.y = p.rotation || 0;
      g.scale.set(scale, scale, scale);

      const shirtMat = new THREE.MeshStandardMaterial({ color: p.shirt || "#b86b43", roughness: 0.82 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: p.pants || "#3e4652", roughness: 0.85 });
      const hairMat = new THREE.MeshStandardMaterial({ color: p.hair || "#261f1a", roughness: 0.9 });
      const shoeMat = new THREE.MeshStandardMaterial({ color: 0x3b3530, roughness: 0.7 });

      // Shoes (0.00 -> 0.06m)
      [-0.085, 0.085].forEach((ox) => {
        const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.06, 0.21), shoeMat);
        shoe.position.set(ox, 0.03, 0.03);
        shoe.castShadow = true;
        g.add(shoe);
        // Legs (0.06 -> 0.84m)
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.048, 0.78, 10), pantsMat);
        leg.position.set(ox, 0.45, 0);
        leg.castShadow = true;
        g.add(leg);
      });

      // Hips & Torso (0.84 -> 1.34m)
      const hips = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.14, 0.14, 12), pantsMat);
      hips.scale.set(1.1, 1, 0.72);
      hips.position.set(0, 0.87, 0);
      hips.castShadow = true;
      g.add(hips);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.14, 0.44, 12), shirtMat);
      torso.scale.set(1.15, 1, 0.68);
      torso.position.set(0, 1.14, 0);
      torso.castShadow = true;
      g.add(torso);

      // Shoulders & Arms
      [-0.215, 0.215].forEach((ox, idx) => {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.52, 8), shirtMat);
        arm.position.set(ox, 1.07, 0.01);
        arm.rotation.z = idx === 0 ? 0.12 : -0.12;
        arm.castShadow = true;
        g.add(arm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), this.mats.skin);
        hand.position.set(ox * 1.12, 0.79, 0.02);
        g.add(hand);
      });

      // Neck (1.34 -> 1.40m)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.07, 10), this.mats.skin);
      neck.position.set(0, 1.385, 0);
      g.add(neck);

      // Head (1.40 -> 1.62m)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), this.mats.skin);
      head.scale.set(0.92, 1.05, 0.96);
      head.position.set(0, 1.515, 0);
      head.castShadow = true;
      g.add(head);

      // Hair crown (reaching exact 1.65m!)
      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.116, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
      hair.scale.set(0.94, 1.04, 0.98);
      hair.position.set(0, 1.53, -0.01);
      g.add(hair);

      return g;
    }

    /**
     * Hệ thống đèn nội thất ánh sáng vàng ấm 3000K cho Chế độ Ban đêm (Step 4)
     */
    buildFloorNightLights(floor) {
      const g = new THREE.Group();
      const ceilY = floor.height - 0.12;
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4a8 });

      // Key warm point lights (selected main rooms to keep WebGL silky 60fps!)
      const keyRooms =
        floor.level === 1
          ? [
              { x: 2.5, y: 2.8, z: 2.5, int: 1.0, dist: 8.5, color: 0xffd28c },   // Sân ô tô
              { x: 6.8, y: ceilY - 0.3, z: 2.4, int: 1.5, dist: 9.0, color: 0xffd699 },  // Phòng khách
              { x: 9.8, y: 2.2, z: 2.2, int: 1.35, dist: 8.5, color: 0xffc878 },  // Đèn rọi cây giếng trời
              { x: 12.8, y: ceilY - 0.3, z: 2.5, int: 1.45, dist: 8.5, color: 0xffd89e }, // Bếp & ăn
              { x: 16.2, y: ceilY - 0.3, z: 2.2, int: 1.15, dist: 7.5, color: 0xffcc88 }  // Phòng ngủ 1
            ]
          : [
              { x: 2.0, y: ceilY - 0.3, z: 2.5, int: 0.95, dist: 7.5, color: 0xffca7a },  // Đèn ban công Tây Nam
              { x: 4.1, y: ceilY - 0.3, z: 2.4, int: 1.4, dist: 8.5, color: 0xffd394 },   // Phòng ngủ Master
              { x: 7.5, y: ceilY - 0.3, z: 2.0, int: 1.1, dist: 7.0, color: 0xffb85c },   // Ánh vàng ấm Phòng thờ
              { x: 13.7, y: ceilY - 0.3, z: 2.3, int: 1.35, dist: 9.0, color: 0xffd599 }  // PN 3 & PN 4
            ];

      keyRooms.forEach((cfg) => {
        const pl = new THREE.PointLight(cfg.color, cfg.int, cfg.dist, 1.7);
        pl.position.set(cfg.x, cfg.y, cfg.z);
        g.add(pl);

        // Visible glowing warm downlight puck
        const fixture = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.04, 14), bulbMat);
        fixture.position.set(cfg.x, Math.min(cfg.y + 0.22, floor.height - 0.05), cfg.z);
        g.add(fixture);
      });

      return g;
    }

    setNightMode(enabled) {
      this.nightMode = enabled;
      if (this.starField) this.starField.visible = enabled;
      this.nightLightGroups.forEach((ng) => {
        ng.visible = enabled;
      });
      if (this.mats && this.mats.lampShade) {
        this.mats.lampShade.emissiveIntensity = enabled ? 0.95 : 0.08;
      }

      if (enabled) {
        // Cozy midnight architectural sky + cool silver moonlight
        this.scene.background.setHex(0x0f182a);
        this.scene.fog.color.setHex(0x0f182a);
        this.hemiLight.color.setHex(0x3a5482);
        this.hemiLight.groundColor.setHex(0x1f1a16);
        this.hemiLight.intensity = 0.16;
        this.ambientLight.intensity = 0.07;
        if (this.fillLight) this.fillLight.intensity = 0.08;

        this.sunLight.color.setHex(0x8db4e8);
        this.sunLight.intensity = 0.14;
        this.sunLight.position.set(-8, 19, 16);
        this.sunOrb.position.set(-6, 16, 14);
        this.sunOrb.material.color.setHex(0xe8f1ff);
        this.renderer.toneMappingExposure = 0.92;
      } else {
        this.hemiLight.color.setHex(0xf6f9fc);
        this.hemiLight.groundColor.setHex(0xcabaa5);
        this.hemiLight.intensity = 0.62;
        this.ambientLight.intensity = 0.22;
        if (this.fillLight) this.fillLight.intensity = 0.28;
        this.sunOrb.material.color.setHex(0xffc65c);
        this.renderer.toneMappingExposure = 0.94;
        this.updateSun(this.sunHour, this.sunSeason);
      }
      this.requestShadowUpdate();
    }

    createSlabWithHole(bounds, hole, thickness, material) {
      // Shape in 2D (X, Y) then rotated -PI/2 around X so shape.Y maps to -Z!
      // Therefore shapeY = -z
      const shape = new THREE.Shape();
      const x1 = bounds.x;
      const x2 = bounds.x + bounds.w;
      const y1 = -bounds.z;
      const y2 = -(bounds.z + bounds.d);

      shape.moveTo(x1, y2);
      shape.lineTo(x2, y2);
      shape.lineTo(x2, y1);
      shape.lineTo(x1, y1);
      shape.closePath();

      if (hole) {
        const hx1 = Math.max(bounds.x + 0.02, hole.x);
        const hx2 = Math.min(bounds.x + bounds.w - 0.02, hole.x + hole.w);
        const hy1 = -Math.max(bounds.z + 0.02, hole.z);
        const hy2 = -Math.min(bounds.z + bounds.d - 0.02, hole.z + hole.d);
        if (hx2 > hx1 && hy1 > hy2) {
          const path = new THREE.Path();
          // Clockwise winding for clean hole triangulation
          path.moveTo(hx1, hy1);
          path.lineTo(hx2, hy1);
          path.lineTo(hx2, hy2);
          path.lineTo(hx1, hy2);
          path.closePath();
          shape.holes.push(path);
        }
      }

      const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      return new THREE.Mesh(geo, material);
    }

    buildWall3D(wall, defaultHeight) {
      const g = new THREE.Group();
      const dx = wall.x2 - wall.x1;
      const dz = wall.z2 - wall.z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.001) return g;

      const angle = Math.atan2(-dz, dx);
      const wallH = wall.height || defaultHeight;
      const thick = wall.thickness || 0.14;

      g.position.set(wall.x1, 0, wall.z1);
      g.rotation.y = angle;

      // Glass balcony railing
      if (wall.isGlassRailing) {
        const glass = new THREE.Mesh(new THREE.BoxGeometry(len, wallH - 0.06, 0.04), this.mats.glass);
        glass.position.set(len / 2, (wallH - 0.06) / 2, 0);
        g.add(glass);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.08), this.mats.oakDark);
        rail.position.set(len / 2, wallH - 0.03, 0);
        rail.castShadow = true;
        g.add(rail);
        return g;
      }

      // Vertical timber screen (Phòng thờ <-> Giếng trời)
      if (wall.isWoodScreen) {
        const count = Math.max(6, Math.round(len / 0.2));
        for (let i = 0; i <= count; i++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(0.05, wallH, 0.09), this.mats.oakDark);
          slat.position.set((i / count) * len, wallH / 2, 0);
          slat.castShadow = true;
          g.add(slat);
        }
        return g;
      }

      // Use warm architectural brick on front yard low perimeter wall for rich masonry texture
      const mat = wall.isGateWall || (wall.exterior && (wall.height || defaultHeight) <= 2.1)
        ? this.mats.wallBrick
        : (wall.exterior ? this.mats.wallExt : this.mats.wallInt);
      const openings = (wall.openings || []).slice().sort((a, b) => a.offset - b.offset);
      let cursor = 0;

      const addWallBox = (startX, segLen, yBottom, segH) => {
        if (segLen <= 0.01 || segH <= 0.01) return;
        const m = new THREE.Mesh(new THREE.BoxGeometry(segLen, segH, thick), mat);
        m.position.set(startX + segLen / 2, yBottom + segH / 2, 0);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        // Architectural dark-wood baseboard on floor-level segments so walls read clearly in Walk Mode
        if (yBottom < 0.05 && segH > 0.5 && !wall.isGateWall) {
          const base = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.085, thick + 0.018), this.mats.oakDark);
          base.position.set(startX + segLen / 2, 0.042, 0);
          g.add(base);
        }
      };

      openings.forEach((op) => {
        // Left solid pier
        if (op.offset > cursor) {
          addWallBox(cursor, op.offset - cursor, 0, wallH);
        }
        // Sill below opening
        if ((op.sill || 0) > 0.01) {
          addWallBox(op.offset, op.length, 0, op.sill);
        }
        // Header lintel above opening
        const topOfOp = (op.sill || 0) + (op.height || 2.2);
        if (topOfOp < wallH - 0.01) {
          addWallBox(op.offset, op.length, topOfOp, wallH - topOfOp);
        }
        // Opening fixture (glass / door / louver / gate)
        this.addOpening3D(g, op, thick);
        cursor = op.offset + op.length;
      });

      if (cursor < len) {
        addWallBox(cursor, len - cursor, 0, wallH);
      }

      // Rear laundry air screen bars above low wall (x = 20 on Floor 2)
      if (wall.isAirScreenWall) {
        const topH = defaultHeight - wallH;
        const bars = 18;
        for (let i = 1; i < bars; i++) {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.04, topH, 0.04), this.mats.frameDark);
          bar.position.set((i / bars) * len, wallH + topH / 2, 0);
          bar.castShadow = true;
          g.add(bar);
        }
      }

      return g;
    }

    addOpening3D(parent, op, thick) {
      const cx = op.offset + op.length / 2;
      const sill = op.sill || 0;
      const h = op.height || 2.2;
      const cy = sill + h / 2;

      if (op.type === "sliding-door") {
        // Outer dark aluminum frame
        const frameT = 0.05;
        const topF = new THREE.Mesh(new THREE.BoxGeometry(op.length, frameT, thick * 0.7), this.mats.frameDark);
        topF.position.set(cx, sill + h - frameT / 2, 0);
        parent.add(topF);
        const botF = new THREE.Mesh(new THREE.BoxGeometry(op.length, 0.025, thick * 0.7), this.mats.frameDark);
        botF.position.set(cx, sill + 0.012, 0);
        parent.add(botF);
        // Side jambs
        [op.offset, op.offset + op.length].forEach((px) => {
          const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, thick * 0.7), this.mats.frameDark);
          jamb.position.set(px, cy, 0);
          parent.add(jamb);
        });
        // Two sliding glass leaves that slide open to the sides in Walk Mode!
        const leafW = op.length * 0.48;
        const makeLeaf = (xClosed, xOpen) => {
          const leaf = new THREE.Group();
          leaf.position.set(xClosed, cy, 0);
          const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW, h - 0.08, 0.025), this.mats.glass);
          leaf.add(pane);
          const borderL = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - 0.06, 0.05), this.mats.frameDark);
          borderL.position.x = -leafW / 2;
          leaf.add(borderL);
          const borderR = new THREE.Mesh(new THREE.BoxGeometry(0.04, h - 0.06, 0.05), this.mats.frameDark);
          borderR.position.x = leafW / 2;
          leaf.add(borderR);
          parent.add(leaf);
          this.animatedSliders.push({ mesh: leaf, xClosed, xOpen });
        };
        makeLeaf(op.offset + leafW * 0.52, op.offset + leafW * 0.14);
        makeLeaf(op.offset + op.length - leafW * 0.52, op.offset + op.length - leafW * 0.14);
      } else if (op.type === "window") {
        const frameT = 0.05;
        const topF = new THREE.Mesh(new THREE.BoxGeometry(op.length, frameT, thick * 0.7), this.mats.frameDark);
        topF.position.set(cx, sill + h - frameT / 2, 0);
        parent.add(topF);
        const botF = new THREE.Mesh(new THREE.BoxGeometry(op.length, frameT, thick * 0.7), this.mats.frameDark);
        botF.position.set(cx, sill + frameT / 2, 0);
        parent.add(botF);
        const panels = op.length > 3 ? 4 : 2;
        for (let i = 0; i <= panels; i++) {
          const mul = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, thick * 0.65), this.mats.frameDark);
          mul.position.set(op.offset + (i / panels) * op.length, cy, 0);
          parent.add(mul);
        }
        const glass = new THREE.Mesh(new THREE.BoxGeometry(op.length - 0.06, h - 0.08, 0.025), this.mats.glass);
        glass.position.set(cx, cy, 0);
        parent.add(glass);
      } else if (op.type === "louver-window") {
        const slats = Math.max(4, Math.round(h / 0.14));
        for (let i = 0; i < slats; i++) {
          const sl = new THREE.Mesh(new THREE.BoxGeometry(op.length - 0.04, 0.025, thick * 0.75), this.mats.frameDark);
          sl.position.set(cx, sill + ((i + 0.5) / slats) * h, 0);
          sl.rotation.x = 0.45;
          parent.add(sl);
        }
      } else if (op.type === "door") {
        // Warm oak interior door: 30° ajar in Orbit view, swings wide open (82°) in Walk Mode!
        const pivot = new THREE.Group();
        pivot.position.set(op.offset, sill, 0);
        const closedAng = (op.swing || 1) * 0.48;
        const openAng = (op.swing || 1) * 1.42;
        pivot.rotation.y = this.walk && this.walk.active ? openAng : closedAng;
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(op.length - 0.04, h - 0.04, 0.045), this.mats.oakLight);
        leaf.position.set((op.length - 0.04) / 2, (h - 0.04) / 2, 0);
        leaf.castShadow = true;
        pivot.add(leaf);
        // Door handle
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.03, 0.09), this.mats.frameDark);
        handle.position.set(op.length - 0.14, 1.0, 0);
        pivot.add(handle);
        parent.add(pivot);
        this.animatedDoors.push({ pivot, closedAng, openAng });
      } else if (op.type === "gate" || op.type === "gate-small") {
        // Modern warm-wood & black-steel slatted gate
        const slats = Math.max(5, Math.round(op.length / 0.22));
        for (let i = 0; i < slats; i++) {
          const sl = new THREE.Mesh(new THREE.BoxGeometry(0.11, h - 0.14, 0.04), this.mats.oakDark);
          sl.position.set(op.offset + ((i + 0.5) / slats) * op.length, cy, 0);
          sl.castShadow = true;
          parent.add(sl);
        }
        const barTop = new THREE.Mesh(new THREE.BoxGeometry(op.length, 0.06, 0.06), this.mats.frameDark);
        barTop.position.set(cx, sill + h - 0.06, 0);
        parent.add(barTop);
      }
    }

    buildStaircase3D(st) {
      const g = new THREE.Group();
      const well = st.well;
      const flightW = well.x - st.x;
      const stepsPerFlight = 8;
      const landingSteps = 3;
      const totalSteps = stepsPerFlight * 2 + landingSteps;
      const stepH = st.riseTo / totalSteps;
      const treadD = well.d / stepsPerFlight;

      // Flight 1 (left side, ascending from z = well.z+well.d toward z = well.z)
      for (let i = 0; i < stepsPerFlight; i++) {
        const y = (i + 1) * stepH;
        const z = (well.z + well.d) - (i + 0.5) * treadD;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(flightW - 0.04, 0.06, treadD - 0.02), this.mats.oakDark);
        tread.position.set(st.x + flightW / 2, y, z);
        tread.castShadow = true;
        tread.receiveShadow = true;
        g.add(tread);
      }

      // Top intermediate landing (z: st.z -> well.z)
      const landY = (stepsPerFlight + 1) * stepH;
      const landD = well.z - st.z;
      const landing = new THREE.Mesh(new THREE.BoxGeometry(st.w, 0.1, landD), this.mats.oakDark);
      landing.position.set(st.x + st.w / 2, landY, st.z + landD / 2);
      landing.castShadow = true;
      landing.receiveShadow = true;
      g.add(landing);

      // Flight 2 (right side, ascending from z = well.z toward z = well.z+well.d)
      for (let i = 0; i < stepsPerFlight; i++) {
        const y = (stepsPerFlight + landingSteps + i + 1) * stepH;
        const z = well.z + (i + 0.5) * treadD;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(flightW - 0.04, 0.06, treadD - 0.02), this.mats.oakDark);
        tread.position.set(well.x + well.w + flightW / 2, Math.min(y, st.riseTo - 0.05), z);
        tread.castShadow = true;
        tread.receiveShadow = true;
        g.add(tread);
      }

      return g;
    }

    buildRoof3D() {
      const g = new THREE.Group();
      const f2 = this.data.floors[this.data.floors.length - 1];
      const roofY = f2.elevation + f2.height;

      // Main concrete roof slab over enclosed house (x: 1.4 -> 18.3) with real skylight hole!
      const mainRoof = this.createSlabWithHole(
        { x: 1.4, z: 0.0, w: 16.9, d: 5.0 },
        f2.skylightVoid,
        0.22,
        this.mats.wallExt
      );
      mainRoof.position.y = roofY;
      mainRoof.castShadow = true;
      mainRoof.receiveShadow = true;
      g.add(mainRoof);

      // Modern parapet rim around roof
      const addParapet = (x, z, w, d) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.45, d), this.mats.wallExt);
        p.position.set(x, roofY + 0.44, z);
        p.castShadow = true;
        g.add(p);
      };
      addParapet(1.5, 2.5, 0.2, 5.0);
      addParapet(9.85, 0.1, 16.9, 0.2);
      addParapet(9.85, 4.9, 16.9, 0.2);

      // Raised Ventilated Glass Skylight Canopy (Mái kính giếng trời có khe thoát khí nóng!)
      if (f2.skylightVoid) {
        const v = f2.skylightVoid;
        const skH = 0.72;
        const cx = v.x + v.w / 2;
        const cz = v.z + v.d / 2;

        // 4 corner steel posts leaving open ventilation gap on sides
        [[v.x, v.z], [v.x + v.w, v.z], [v.x, v.z + v.d], [v.x + v.w, v.z + v.d]].forEach(([px, pz]) => {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, skH, 0.07), this.mats.frameDark);
          post.position.set(px, roofY + 0.22 + skH / 2, pz);
          g.add(post);
        });
        // Overhanging tempered glass skylight roof
        const skGlass = new THREE.Mesh(new THREE.BoxGeometry(v.w + 0.5, 0.05, v.d + 0.5), this.mats.glass);
        skGlass.position.set(cx, roofY + 0.22 + skH, cz);
        g.add(skGlass);
        const skFrame = new THREE.Mesh(new THREE.BoxGeometry(v.w + 0.54, 0.06, 0.06), this.mats.frameDark);
        skFrame.position.set(cx, roofY + 0.22 + skH, v.z - 0.25);
        g.add(skFrame);
      }

      // Translucent polycarbonate rain canopy over rear drying yard (x: 18.3 -> 20.0)
      const polyRoof = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.05, 5.0), this.mats.glass);
      polyRoof.position.set(19.15, roofY + 0.18, 2.5);
      g.add(polyRoof);

      return g;
    }

    buildFurniture3D(item) {
      const g = new THREE.Group();
      const cx = item.x + item.w / 2;
      const cz = item.z + item.d / 2;

      const box = (w, h, d, mat, x, y, z) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        m.receiveShadow = true;
        g.add(m);
        return m;
      };

      switch (item.type) {
        case "car": {
          // True-scale modern white sedan/crossover (~4.0×1.85×1.45m)
          box(item.w * 0.96, 0.48, item.d * 0.92, this.mats.carBody, cx, 0.44, cz);
          box(item.w * 0.50, 0.50, item.d * 0.78, this.mats.carBody, cx + 0.14, 0.91, cz);
          box(item.w * 0.53, 0.38, item.d * 0.70, this.mats.frameDark, cx + 0.14, 0.90, cz);
          // Headlights & Taillights
          [-0.62, 0.62].forEach((oz) => {
            box(0.06, 0.14, 0.28, this.mats.lampShade, item.x + 0.08, 0.5, cz + oz);
            box(0.06, 0.12, 0.3, this.mats.carRed, item.x + item.w - 0.08, 0.52, cz + oz);
          });
          // 4 wheels with metallic alloy rims
          const wheelGeo = new THREE.CylinderGeometry(0.31, 0.31, 0.22, 18);
          wheelGeo.rotateX(Math.PI / 2);
          const rimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.24, 12);
          rimGeo.rotateX(Math.PI / 2);
          [[-1.22, -0.82], [1.22, -0.82], [-1.22, 0.82], [1.22, 0.82]].forEach(([ox, oz]) => {
            const wh = new THREE.Mesh(wheelGeo, this.mats.tire);
            wh.position.set(cx + ox, 0.31, cz + oz);
            wh.castShadow = true;
            g.add(wh);
            const rim = new THREE.Mesh(rimGeo, this.mats.metal);
            rim.position.set(cx + ox, 0.31, cz + oz);
            g.add(rim);
          });
          break;
        }
        case "motorbike": {
          box(item.w * 0.74, 0.44, 0.34, this.mats.fabricAccent, cx, 0.48, cz);
          box(item.w * 0.42, 0.12, 0.32, this.mats.frameDark, cx + 0.12, 0.73, cz);
          box(0.1, 0.68, 0.56, this.mats.frameDark, item.x + 0.28, 0.76, cz);
          const whG = new THREE.CylinderGeometry(0.24, 0.24, 0.1, 14);
          whG.rotateX(Math.PI / 2);
          [-0.5, 0.5].forEach((ox) => {
            const wh = new THREE.Mesh(whG, this.mats.tire);
            wh.position.set(cx + ox, 0.24, cz);
            g.add(wh);
          });
          break;
        }
        case "planter": {
          box(item.w, 0.4, item.d, this.mats.wallExt, cx, 0.2, cz);
          box(item.w - 0.1, 0.06, item.d - 0.1, this.mats.soil, cx, 0.38, cz);
          const count = Math.max(3, Math.floor(Math.max(item.w, item.d) / 0.55));
          const leafMats = [this.mats.foliage, this.mats.foliageLight, this.mats.foliageDark];
          for (let i = 0; i < count; i++) {
            const px = item.w > item.d ? item.x + ((i + 0.5) / count) * item.w : cx;
            const pz = item.w > item.d ? cz : item.z + ((i + 0.5) / count) * item.d;
            // Multi-layered lush shrub cluster + vertical decorative stems
            const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.5 + (i % 3) * 0.18, 6), this.mats.oakDark);
            stem.position.set(px, 0.58, pz);
            g.add(stem);
            for (let k = 0; k < 3; k++) {
              const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + (k % 2) * 0.07, 1), leafMats[(i + k) % 3]);
              bush.position.set(px + (k - 1) * 0.11, 0.65 + k * 0.16 + (i % 2) * 0.08, pz + ((i + k) % 2 - 0.5) * 0.12);
              bush.castShadow = true;
              g.add(bush);
            }
          }
          break;
        }
        case "plant": {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.14, 0.38, 14), this.mats.ceramic);
          pot.position.set(cx, 0.19, cz);
          pot.castShadow = true;
          g.add(pot);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.65, 6), this.mats.oakDark);
          stem.position.set(cx, 0.6, cz);
          g.add(stem);
          [[0, 0.92, 0, 0.24], [-0.14, 0.72, 0.1, 0.18], [0.15, 0.76, -0.08, 0.19], [0.02, 0.66, -0.13, 0.16]].forEach(([ox, oy, oz, r], idx) => {
            const f = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), idx % 2 === 0 ? this.mats.foliage : this.mats.foliageLight);
            f.position.set(cx + ox, oy, cz + oz);
            f.castShadow = true;
            g.add(f);
          });
          break;
        }
        case "atrium-tree": {
          // Lush multi-branch architectural indoor tree rising ~2.85m into the central skylight void!
          const mainTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.085, 1.8, 10), this.mats.oakDark);
          mainTrunk.position.set(cx, 0.92, cz);
          mainTrunk.castShadow = true;
          g.add(mainTrunk);
          // 3 graceful forked branches
          [[-0.22, 2.05, 0.16, 0.42, 0.3], [0.24, 2.15, -0.18, -0.38, -0.25], [0.05, 2.35, 0.08, 0.1, 0.12]].forEach(([ox, oy, oz, rz, rx]) => {
            const br = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.04, 1.05, 8), this.mats.oakDark);
            br.position.set(cx + ox * 0.5, oy - 0.25, cz + oz * 0.5);
            br.rotation.set(rx, 0, rz);
            br.castShadow = true;
            g.add(br);
          });
          // Rich layered foliage crown (10 varied-green clusters)
          const leafMats = [this.mats.foliage, this.mats.foliageLight, this.mats.foliageDark];
          [
            [0.0, 2.68, 0.0, 0.44], [-0.34, 2.32, 0.22, 0.36], [0.36, 2.38, -0.24, 0.38],
            [-0.24, 2.52, -0.26, 0.33], [0.28, 2.48, 0.26, 0.34], [0.0, 2.18, 0.36, 0.30],
            [0.04, 2.14, -0.36, 0.30], [-0.42, 1.98, 0.0, 0.26], [0.42, 2.02, 0.05, 0.27],
            [0.05, 2.88, -0.05, 0.28]
          ].forEach(([ox, oy, oz, r], idx) => {
            const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMats[idx % 3]);
            leaf.position.set(cx + ox, oy, cz + oz);
            leaf.castShadow = true;
            leaf.receiveShadow = true;
            g.add(leaf);
          });
          // Stepping stones & river rocks in pebble garden around trunk
          [[-0.28, -0.55], [0.22, 0.58], [-0.18, 0.68]].forEach(([ox, oz]) => {
            const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 1), this.mats.stone);
            rock.scale.set(1.3, 0.55, 1.1);
            rock.position.set(cx + ox, 0.12, cz + oz);
            g.add(rock);
          });
          break;
        }
        case "rug": {
          box(item.w, 0.02, item.d, this.mats.fabricWarm, cx, 0.035, cz);
          break;
        }
        case "sofa-l": {
          const seatD = 0.85;
          // Raised oak base frame + tapered legs
          box(item.w, 0.12, seatD, this.mats.oakDark, cx, 0.14, item.z + seatD / 2);
          box(seatD, 0.12, item.d, this.mats.oakDark, item.x + seatD / 2, 0.14, cz);
          // Segmented plush seat cushions (0.42m seat height)
          box(item.w - 0.04, 0.22, seatD - 0.04, this.mats.fabricCream, cx, 0.31, item.z + seatD / 2);
          box(seatD - 0.04, 0.22, item.d - 0.04, this.mats.fabricCream, item.x + seatD / 2, 0.31, cz);
          // Backrests & armrests
          box(item.w, 0.44, 0.22, this.mats.fabricCream, cx, 0.62, item.z + 0.11);
          box(0.22, 0.44, item.d, this.mats.fabricCream, item.x + 0.11, 0.62, cz);
          box(0.18, 0.34, seatD, this.mats.fabricCream, item.x + item.w - 0.09, 0.48, item.z + seatD / 2);
          // Warm accent throw pillows
          box(0.34, 0.30, 0.14, this.mats.fabricAccent, item.x + 0.65, 0.56, item.z + 0.30);
          box(0.34, 0.30, 0.14, this.mats.fabricWarm, item.x + 1.55, 0.56, item.z + 0.30);
          box(0.30, 0.28, 0.14, this.mats.fabricAccent, item.x + 2.15, 0.55, item.z + 0.30);
          break;
        }
        case "coffee-table": {
          box(item.w, 0.06, item.d, this.mats.oakLight, cx, 0.39, cz);
          box(item.w - 0.14, 0.04, item.d - 0.14, this.mats.oakDark, cx, 0.20, cz);
          [[-item.w * 0.42, -item.d * 0.38], [item.w * 0.42, -item.d * 0.38], [-item.w * 0.42, item.d * 0.38], [item.w * 0.42, item.d * 0.38]].forEach(([ox, oz]) => {
            box(0.05, 0.36, 0.05, this.mats.oakDark, cx + ox, 0.18, cz + oz);
          });
          // Decorative tray & vase on table
          box(0.34, 0.03, 0.24, this.mats.ceramic, cx - 0.12, 0.435, cz);
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 10), this.mats.fabricAccent);
          cup.position.set(cx + 0.22, 0.47, cz + 0.05);
          g.add(cup);
          break;
        }
        case "armchair": {
          box(item.w, 0.10, item.d, this.mats.oakDark, cx, 0.15, cz);
          box(item.w - 0.04, 0.22, item.d - 0.04, this.mats.fabricCream, cx, 0.31, cz);
          box(item.w, 0.42, 0.18, this.mats.fabricCream, cx, 0.58, item.z + item.d - 0.09);
          box(0.28, 0.24, 0.12, this.mats.fabricAccent, cx, 0.54, item.z + item.d - 0.25);
          break;
        }
        case "tv-console": {
          // Floating warm oak credenza + decorative wood slat wall feature + 65" TV
          box(item.w, 0.42, item.d, this.mats.oakDark, cx, 0.26, cz);
          box(item.w + 0.04, 0.04, item.d + 0.02, this.mats.ceramic, cx, 0.48, cz);
          // Accent vertical timber slats behind TV
          for (let i = 0; i < 10; i++) {
            box(0.045, 2.3, 0.04, this.mats.oakLight, item.x + 0.1 + i * 0.1, 1.45, cz + 0.18);
          }
          // Thin-bezel 65" TV screen
          box(item.w * 0.64, 0.84, 0.045, this.mats.frameDark, cx + 0.12, 1.24, cz + 0.12);
          break;
        }
        case "kitchen-l": {
          const depth = 0.62;
          // Along z = 0: oak lower cabinets + white quartz countertop + stainless sink + faucet
          box(item.w, 0.82, depth, this.mats.oakLight, cx, 0.41, item.z + depth / 2);
          box(item.w + 0.02, 0.05, depth + 0.02, this.mats.ceramic, cx, 0.845, item.z + depth / 2);
          // Stainless sink basin & arched chrome faucet
          box(0.72, 0.02, 0.42, this.mats.metal, item.x + item.w * 0.55, 0.875, item.z + 0.32);
          const faucet = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 8), this.mats.metal);
          faucet.position.set(item.x + item.w * 0.55, 1.0, item.z + 0.12);
          g.add(faucet);
          // Upper cream cabinets + warm LED strip underneath
          box(item.w * 0.76, 0.74, 0.36, this.mats.fabricCream, item.x + item.w * 0.42, 2.02, item.z + 0.18);
          box(item.w * 0.72, 0.02, 0.04, this.mats.lampShade, item.x + item.w * 0.42, 1.64, item.z + 0.32);
          // Along x = item.x: lower cabinets + induction cooktop + range hood
          box(depth, 0.82, item.d, this.mats.oakLight, item.x + depth / 2, 0.41, cz);
          box(depth + 0.02, 0.05, item.d + 0.02, this.mats.ceramic, item.x + depth / 2, 0.845, cz);
          box(0.46, 0.02, 0.68, this.mats.frameDark, item.x + 0.32, 0.875, item.z + item.d * 0.68);
          box(0.48, 0.55, 0.72, this.mats.metal, item.x + 0.28, 2.05, item.z + item.d * 0.68);
          break;
        }
        case "fridge": {
          box(item.w, 1.88, item.d, this.mats.metal, cx, 0.94, cz);
          box(0.02, 0.9, 0.04, this.mats.frameDark, cx - 0.04, 1.25, item.z + item.d + 0.01);
          break;
        }
        case "dining-table": {
          // 0.75m standard dining table height + centerpiece vase + 6 ergonomic chairs
          box(item.w, 0.06, item.d, this.mats.oakLight, cx, 0.75, cz);
          [[-item.w * 0.42, -item.d * 0.38], [item.w * 0.42, -item.d * 0.38], [-item.w * 0.42, item.d * 0.38], [item.w * 0.42, item.d * 0.38]].forEach(([ox, oz]) => {
            box(0.06, 0.72, 0.06, this.mats.oakDark, cx + ox, 0.36, cz + oz);
          });
          // Centerpiece ceramic vase
          const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.22, 12), this.mats.ceramic);
          vase.position.set(cx, 0.89, cz);
          g.add(vase);
          const sprig = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 1), this.mats.foliageLight);
          sprig.position.set(cx, 1.05, cz);
          g.add(sprig);
          // 6 chairs
          [-0.55, 0, 0.55].forEach((ox) => {
            [-item.d / 2 - 0.22, item.d / 2 + 0.22].forEach((oz) => {
              box(0.42, 0.06, 0.42, this.mats.fabricCream, cx + ox, 0.45, cz + oz);
              box(0.38, 0.42, 0.38, this.mats.oakDark, cx + ox, 0.21, cz + oz);
              box(0.42, 0.38, 0.06, this.mats.oakDark, cx + ox, 0.66, cz + oz + (oz > 0 ? 0.19 : -0.19));
            });
          });
          break;
        }
        case "bed": {
          // True-scale oak bed + upholstered headboard + layered mattress/duvet + bedside nightstand & warm lamp
          box(item.w, 0.26, item.d, this.mats.oakDark, cx, 0.13, cz);
          box(item.w - 0.08, 0.22, item.d - 0.08, this.mats.fabricCream, cx, 0.37, cz);
          if (item.orientation === "left") {
            box(0.11, 1.02, item.d + 0.06, this.mats.oakDark, item.x + 0.05, 0.51, cz);
            box(0.05, 0.55, item.d - 0.12, this.mats.fabricWarm, item.x + 0.12, 0.72, cz);
            box(item.w * 0.62, 0.09, item.d - 0.04, this.mats.fabricWarm, item.x + item.w * 0.68, 0.50, cz);
            box(0.36, 0.15, item.d * 0.38, this.mats.fabricCream, item.x + 0.34, 0.54, item.z + item.d * 0.27);
            box(0.36, 0.15, item.d * 0.38, this.mats.fabricCream, item.x + 0.34, 0.54, item.z + item.d * 0.73);
          } else {
            box(item.w + 0.06, 1.02, 0.11, this.mats.oakDark, cx, 0.51, item.z + 0.05);
            box(item.w - 0.12, 0.55, 0.05, this.mats.fabricWarm, cx, 0.72, item.z + 0.12);
            box(item.w - 0.04, 0.09, item.d * 0.60, this.mats.fabricWarm, cx, 0.50, item.z + item.d * 0.68);
            box(item.w - 0.02, 0.05, 0.34, this.mats.fabricAccent, cx, 0.54, item.z + item.d * 0.84);
            box(item.w * 0.38, 0.15, 0.36, this.mats.fabricCream, item.x + item.w * 0.27, 0.54, item.z + 0.34);
            box(item.w * 0.38, 0.15, 0.36, this.mats.fabricCream, item.x + item.w * 0.73, 0.54, item.z + 0.34);
            // Compact nightstand + warm glowing bedside lamp
            const nsX = item.x + item.w + 0.24;
            box(0.36, 0.46, 0.36, this.mats.oakLight, nsX, 0.23, item.z + 0.24);
            const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.18, 12), this.mats.lampShade);
            lamp.position.set(nsX, 0.58, item.z + 0.24);
            g.add(lamp);
          }
          break;
        }
        case "wardrobe": {
          box(item.w, 2.45, item.d, this.mats.oakLight, cx, 1.225, cz);
          // Recessed vertical door grooves & brass handles
          const isWideX = item.w > item.d;
          const panels = Math.max(2, Math.round(Math.max(item.w, item.d) / 0.52));
          for (let i = 1; i < panels; i++) {
            if (isWideX) {
              box(0.015, 2.36, item.d + 0.01, this.mats.oakDark, item.x + (i / panels) * item.w, 1.22, cz);
            } else {
              box(item.w + 0.01, 2.36, 0.015, this.mats.oakDark, cx, 1.22, item.z + (i / panels) * item.d);
            }
          }
          break;
        }
        case "desk": {
          box(item.w, 0.05, item.d, this.mats.oakLight, cx, 0.75, cz);
          box(item.w, 0.73, 0.05, this.mats.oakDark, cx, 0.365, item.z + 0.03);
          box(item.w, 0.73, 0.05, this.mats.oakDark, cx, 0.365, item.z + item.d - 0.03);
          // Laptop on desk + desk chair
          box(0.24, 0.02, 0.34, this.mats.frameDark, cx, 0.79, cz);
          box(0.02, 0.22, 0.34, this.mats.frameDark, cx + 0.11, 0.89, cz);
          box(0.42, 0.44, 0.42, this.mats.fabricWarm, item.x - 0.32, 0.22, cz);
          break;
        }
        case "altar": {
          // 1.27m traditional walnut altar + ornate backdrop + brass incense bowl & twin warm lamps
          box(item.w, 1.24, item.d, this.mats.oakDark, cx, 0.62, cz);
          box(item.w + 0.08, 0.06, item.d + 0.06, this.mats.oakDark, cx, 1.25, cz);
          box(item.w + 0.28, 2.35, 0.06, this.mats.oakDark, cx, 1.18, item.z + 0.03);
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.15, 14), this.mats.brass);
          bowl.position.set(cx, 1.35, cz);
          g.add(bowl);
          [-0.48, 0.48].forEach((ox) => {
            const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.22, 10), this.mats.lampShade);
            candle.position.set(cx + ox, 1.38, cz - 0.06);
            g.add(candle);
          });
          break;
        }
        case "lavabo": {
          box(item.w, 0.48, item.d, this.mats.oakLight, cx, 0.56, cz);
          box(item.w + 0.03, 0.05, item.d + 0.03, this.mats.ceramic, cx, 0.82, cz);
          // Vessel sink basin + chrome faucet + real reflective mirror
          const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.12, 16), this.mats.ceramic);
          basin.position.set(cx, 0.89, cz);
          g.add(basin);
          box(0.04, 0.92, item.d * 0.85, this.mats.mirror, item.orientation === "left" ? item.x + item.w - 0.02 : item.x + 0.02, 1.52, cz);
          break;
        }
        case "shower": {
          const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2.05, 8), this.mats.metal);
          pipe.position.set(cx, 1.05, item.z + 0.08);
          g.add(pipe);
          const head = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 14), this.mats.metal);
          head.position.set(cx, 2.08, item.z + 0.32);
          g.add(head);
          // Frameless tempered glass splash panel
          box(item.w, 1.95, 0.025, this.mats.glass, cx, 0.98, item.z + item.d);
          break;
        }
        case "toilet": {
          box(0.42, 0.72, 0.22, this.mats.ceramic, cx, 0.36, item.orientation === "top" ? item.z + 0.12 : cz);
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.42, 14), this.mats.ceramic);
          bowl.position.set(item.orientation === "left" ? cx - 0.1 : cx, 0.21, item.orientation === "top" ? cz + 0.15 : cz);
          g.add(bowl);
          break;
        }
        case "washer": {
          box(item.w, 0.85, item.d, this.mats.ceramic, cx, 0.425, cz);
          const door = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 18), this.mats.frameDark);
          door.rotation.x = Math.PI / 2;
          door.position.set(cx, 0.44, item.z - 0.01);
          g.add(door);
          break;
        }
        case "drying-rack": {
          const h = 1.88;
          box(0.04, h, 0.04, this.mats.metal, cx, h / 2, item.z + 0.1);
          box(0.04, h, 0.04, this.mats.metal, cx, h / 2, item.z + item.d - 0.1);
          box(0.05, 0.05, item.d, this.mats.metal, cx, h, cz);
          for (let i = 0; i < 4; i++) {
            box(0.32, 0.58, 0.04, i % 2 === 0 ? this.mats.fabricCream : this.mats.fabricWarm, cx, h - 0.35, item.z + 0.4 + i * 0.52);
          }
          break;
        }
      }

      return g;
    }

    buildAirflow3D() {
      const g = new THREE.Group();
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x1f8ea8, transparent: true, opacity: 0.42
      });
      const beadMat = new THREE.MeshBasicMaterial({ color: 0x38d0eb });
      const beadGeo = new THREE.SphereGeometry(0.13, 10, 10);

      // Stream 1: SW Front yard -> Living -> Rising UP through central skylight (Stack ventilation!)
      const curves = [
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.4, 1.4, 3.0),
          new THREE.Vector3(4.8, 1.4, 2.5),
          new THREE.Vector3(9.6, 1.5, 2.2),
          new THREE.Vector3(9.8, 4.4, 2.2),
          new THREE.Vector3(9.8, 7.6, 2.2)
        ]),
        // Stream 2: Floor 1 corridor -> Rear NE louver exhaust
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(9.8, 1.8, 4.2),
          new THREE.Vector3(14.5, 1.8, 4.4),
          new THREE.Vector3(18.2, 2.0, 4.2),
          new THREE.Vector3(20.4, 2.3, 3.6)
        ]),
        // Stream 3: Floor 2 Balcony louvers -> Master/Corridor -> Rising out skylight
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(1.2, 5.0, 3.2),
          new THREE.Vector3(5.6, 5.0, 4.3),
          new THREE.Vector3(9.7, 5.2, 2.5),
          new THREE.Vector3(9.8, 7.8, 2.3)
        ]),
        // Stream 4: Floor 2 Atrium -> Rear Corridor -> Open Drying Terrace NE
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(10.2, 5.1, 4.4),
          new THREE.Vector3(14.8, 5.1, 4.4),
          new THREE.Vector3(19.6, 5.3, 2.6)
        ])
      ];

      curves.forEach((curve, idx) => {
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 36, 0.045, 8, false), tubeMat);
        g.add(tube);

        for (let b = 0; b < 3; b++) {
          const bead = new THREE.Mesh(beadGeo, beadMat);
          g.add(bead);
          this.airflowParticles.push({ mesh: bead, curve, t: (b / 3 + idx * 0.17) % 1, speed: 0.18 });
        }
      });

      return g;
    }

    getFloorMat(type) {
      if (type === "stone") return this.mats.stone;
      if (type === "tile") return this.mats.tile;
      if (type === "wood-deck") return this.mats.deck;
      return this.mats.oak;
    }

    setViewMode(mode) {
      this.viewMode = mode;
      this.applyViewMode();
    }

    applyViewMode() {
      const f1 = this.floorGroups["floor-1"];
      const f2 = this.floorGroups["floor-2"];
      if (!f1 || !f2 || !this.roofGroup) return;

      const isPlan = this.viewMode === "cutaway-all";
      // Toàn cảnh: đặt 2 tầng cạnh nhau và hạ thấp tường để thấy rõ từng phòng
      f1.position.z = 0;
      f2.position.z = isPlan ? 6.6 : 0;
      [f1, f2].forEach((fg) => {
        fg.children.forEach((c) => {
          if (c.name === "walls") c.scale.y = isPlan ? 0.42 : 1;
          if (c.name === "louver") {
            c.scale.y = isPlan ? 0.42 : 1;
            c.position.y = c.userData.fullY * c.scale.y;
          }
          if (c.name === "label") c.visible = !this.walk.active && /^(cutaway-all|floor-1|floor-2)$/.test(this.viewMode);
          if (c.name === "floorTitle") c.visible = isPlan;
        });
      });
      if (this.airflowGroup) this.airflowGroup.visible = this.showAirflow && !isPlan && !this.walk.active;

      // Reset elevations
      f1.position.y = f1.userData.baseElevation;
      f2.position.y = f2.userData.baseElevation;

      if (this.viewMode === "cutaway-all") {
        f1.visible = true;
        f2.visible = true;
        f2.position.y = 0;
        this.roofGroup.visible = false;
      } else if (this.viewMode === "full-roof") {
        f1.visible = true;
        f2.visible = true;
        this.roofGroup.visible = true;
      } else if (this.viewMode === "floor-1") {
        f1.visible = true;
        f2.visible = false;
        this.roofGroup.visible = false;
      } else if (this.viewMode === "floor-2") {
        f1.visible = false;
        f2.visible = true;
        this.roofGroup.visible = false;
      } else if (this.viewMode === "exploded") {
        f1.visible = true;
        f2.visible = true;
        f2.position.y = f2.userData.baseElevation + 2.9;
        this.roofGroup.visible = false;
      }

      if (this.selectedRoomId) this.highlightRoomById(this.selectedRoomId);
      // Căn lại vùng bóng đổ phủ kín cả 2 tầng khi đặt song song ở chế độ Toàn cảnh 2 tầng
      this.syncShadowBounds(isPlan);
      this.requestShadowUpdate();
      if (isPlan && this.lastViewMode !== "cutaway-all") this.framePlan(true);
      this.planFramed = isPlan && this.planFramed;
      this.lastViewMode = this.viewMode;
    }

    syncShadowBounds(isPlan) {
      if (!this.sunLight) return;
      const targetZ = isPlan ? 5.8 : 2.5;
      const targetY = isPlan ? 0.8 : 1.5;
      const d = isPlan ? 17.5 : 14.0;
      const cam = this.sunLight.shadow.camera;
      const changed = Math.abs(this.sunLight.target.position.z - targetZ) > 0.05 || Math.abs(cam.right - d) > 0.05;
      if (!changed) return;

      this.sunLight.target.position.set(10, targetY, targetZ);
      cam.left = -d;
      cam.right = d;
      cam.top = d;
      cam.bottom = -d;
      cam.updateProjectionMatrix();

      if (this.nightMode) {
        this.sunLight.position.set(-8, 19, targetZ + 13.5);
      } else {
        this.updateSun(this.sunHour, this.sunSeason);
      }
    }

    /** Đặt camera nhìn từ trên xuống, vừa khít 2 mặt bằng (màn hình dọc thì xoay 90°) */
    framePlan(instant) {
      const aspect = this.camera.aspect || 1.6;
      const portrait = aspect < 1;
      const spanW = portrait ? 12.8 : 21.5;
      const spanH = portrait ? 27 : 14.4;
      const tan = Math.tan((this.camera.fov * Math.PI) / 360);
      const dist = Math.max(spanH / 2 / tan, spanW / 2 / (tan * aspect)) * 1.06;
      this.controls.maxDistance = Math.max(48, dist + 8);
      this.scene.fog.near = dist + 14;
      this.scene.fog.far = dist + 70;
      const tgt = portrait ? new THREE.Vector3(7.8, 0, 5.8) : new THREE.Vector3(10, 0, 6.3);
      const tilt = 0.32; // nghiêng nhẹ để vẫn thấy chiều cao đồ đạc
      const off = portrait
        ? new THREE.Vector3(-Math.sin(tilt), Math.cos(tilt), 0)
        : new THREE.Vector3(0, Math.cos(tilt), Math.sin(tilt));
      const pos = off.multiplyScalar(dist).add(tgt);
      this.planFramed = true;
      if (instant) {
        this.flyAnim = null;
        this.camera.position.copy(pos);
        this.controls.target.copy(tgt);
        this.controls.update();
      } else {
        this.flyToPose(pos, tgt, 0.9);
      }
    }

    /** Nhãn chữ luôn quay về phía người xem */
    makeLabel(text, height, bg, fg) {
      const cv = document.createElement("canvas");
      const ctx = cv.getContext("2d");
      const font = "600 46px 'Be Vietnam Pro', sans-serif";
      ctx.font = font;
      cv.width = Math.ceil(ctx.measureText(text).width) + 36;
      cv.height = 72;
      ctx.font = font;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.fillStyle = fg;
      ctx.textBaseline = "middle";
      ctx.fillText(text, 18, 38);
      const tex = new THREE.CanvasTexture(cv);
      tex.encoding = THREE.sRGBEncoding;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, toneMapped: false, fog: false }));
      sp.scale.set((height * cv.width) / cv.height, height, 1);
      sp.renderOrder = 10;
      return sp;
    }

    setShowAirflow(val) {
      this.showAirflow = val;
      if (this.airflowGroup) this.airflowGroup.visible = val && this.viewMode !== "cutaway-all" && !this.walk.active;
      this.wakeRender(10);
    }

    /**
     * Tính toán vị trí mặt trời thực tế tại TP. Thanh Hóa (19.81°N)
     * với trục mặt tiền ngôi nhà (-X) hướng Tây Nam (225°).
     */
    updateSun(hour, season) {
      this.sunHour = hour;
      this.sunSeason = season;
      if (this.nightMode) {
        return { elevDeg: 0, azDeg: 0 };
      }

      const latRad = ((this.data?.meta?.latitude || 19.81) * Math.PI) / 180;
      const declDeg = season === "summer" ? 21.5 : -20.5;
      const declRad = (declDeg * Math.PI) / 180;

      // Hour angle: 0 at 12:00, -15°/hr morning, +15°/hr afternoon
      const haRad = ((hour - 12) * 15 * Math.PI) / 180;

      const sinElev =
        Math.sin(latRad) * Math.sin(declRad) +
        Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
      const elevRad = Math.max(0.08, Math.asin(Math.max(-1, Math.min(1, sinElev))));

      // Solar azimuth (0=North, 90=East, 180=South, 270=West)
      let cosAz =
        (Math.sin(declRad) - Math.sin(elevRad) * Math.sin(latRad)) /
        (Math.cos(elevRad) * Math.cos(latRad));
      cosAz = Math.max(-1, Math.min(1, cosAz));
      let azRad = Math.acos(cosAz);
      if (hour > 12) azRad = 2 * Math.PI - azRad;

      // Map compass azimuth onto house local axes where (-X) = orientationDeg (225° SW)
      const orientRad = (((this.data?.meta?.orientationDeg || 225) * Math.PI) / 180);
      const rel = azRad - orientRad;

      const dist = 28;
      const dirX = -Math.cos(rel) * Math.cos(elevRad);
      const dirZ = -Math.sin(rel) * Math.cos(elevRad);
      const dirY = Math.sin(elevRad);

      const cx = this.sunLight.target.position.x || 10;
      const cz = this.sunLight.target.position.z || 2.5;
      this.sunLight.position.set(cx + dirX * dist, dirY * dist, cz + dirZ * dist);
      this.sunOrb.position.set(cx + dirX * 22, Math.max(1.2, dirY * 22), cz + dirZ * 22);

      // Warm afternoon lighting color & sky mood
      const elevDeg = (elevRad * 180) / Math.PI;
      const azDeg = ((azRad * 180) / Math.PI + 360) % 360;

      if (elevDeg < 22) {
        this.sunLight.color.setHex(0xffc078);
        this.sunLight.intensity = 1.05;
        this.scene.background.setHex(0xeadfce);
        this.scene.fog.color.setHex(0xeadfce);
      } else if (hour >= 13.5 && hour <= 17) {
        this.sunLight.color.setHex(0xffe4b8);
        this.sunLight.intensity = 1.45;
        this.scene.background.setHex(0xe8eff2);
        this.scene.fog.color.setHex(0xe8eff2);
      } else {
        this.sunLight.color.setHex(0xfff7e6);
        this.sunLight.intensity = 1.32;
        this.scene.background.setHex(0xe4eef4);
        this.scene.fog.color.setHex(0xe4eef4);
      }

      this.requestShadowUpdate();
      return { elevDeg, azDeg };
    }

    setCameraPreset(preset, instant = false) {
      if (this.walk.active) this.setWalkMode(false);
      if (this.tour.active) this.stopAutoTour(false);

      let pos = new THREE.Vector3(1.5, 14.5, 19.5);
      let tgt = new THREE.Vector3(10.2, 2.0, 2.5);

      if (this.viewMode === "cutaway-all") {
        if (preset === "iso" || preset === "top") {
          this.framePlan(!!instant);
          return;
        }
        this.viewMode = preset === "front" ? "full-roof" : "exploded";
        this.applyViewMode();
        this.onViewModeChange(this.viewMode);
      }

      if (preset === "iso") {
        pos.set(1.5, 14.5, 19.5);
        tgt.set(10.2, 2.0, 2.5);
      } else if (preset === "top") {
        pos.set(10.0, 24.5, 8.2);
        tgt.set(10.0, 1.5, 2.5);
      } else if (preset === "front") {
        pos.set(-10.5, 6.2, 8.2);
        tgt.set(4.5, 3.0, 2.5);
      } else if (preset === "atrium") {
        pos.set(9.8, 12.2, 11.2);
        tgt.set(9.8, 2.4, 2.3);
      }

      if (instant) {
        this.flyAnim = null;
        this.camera.position.copy(pos);
        this.controls.target.copy(tgt);
        this.controls.update();
      } else {
        this.flyToPose(pos, tgt, 0.9);
      }
    }

    // ========================================================================
    // BƯỚC 2: CAMERA BAY MƯỢT VÀO PHÒNG & CHẾ ĐỘ THAM QUAN TỰ ĐỘNG
    // ========================================================================
    flyToPose(toPos, toTarget, duration = 1.05, arcHeight = 0.9) {
      this.wakeRender(90);
      this.flyAnim = {
        fromPos: this.camera.position.clone(),
        toPos: toPos.clone(),
        fromTarget: this.controls.target.clone(),
        toTarget: toTarget.clone(),
        elapsed: 0,
        duration: Math.max(0.25, duration),
        arcHeight
      };
    }

    computeRoomCameraPose(room, floor) {
      const cx = room.x + room.w / 2;
      const cz = room.z + room.d / 2;
      const fy = floor.elevation;

      // Exterior / open-front / open-rear zones
      if (room.id === "f1-yard") {
        return { pos: new THREE.Vector3(-2.4, fy + 3.4, 5.4), target: new THREE.Vector3(2.8, fy + 0.9, 2.5) };
      }
      if (room.id === "f2-balcony") {
        return { pos: new THREE.Vector3(-1.6, fy + 2.35, 4.9), target: new THREE.Vector3(2.3, fy + 1.15, 2.2) };
      }
      if (room.id === "f1-living") {
        return { pos: new THREE.Vector3(5.3, fy + 2.05, 4.25), target: new THREE.Vector3(8.2, fy + 1.0, 1.7) };
      }
      if (room.type === "atrium") {
        return { pos: new THREE.Vector3(7.5, fy + 2.45, 4.35), target: new THREE.Vector3(cx, fy + 1.15, 1.95) };
      }
      if (room.id === "f1-kitchen") {
        return { pos: new THREE.Vector3(10.55, fy + 2.15, 4.35), target: new THREE.Vector3(13.1, fy + 0.95, 1.8) };
      }
      if (room.id === "f2-master") {
        return { pos: new THREE.Vector3(3.05, fy + 2.05, 4.45), target: new THREE.Vector3(4.15, fy + 0.85, 1.35) };
      }
      if (room.id === "f2-altar") {
        return { pos: new THREE.Vector3(7.5, fy + 2.0, 3.55), target: new THREE.Vector3(7.5, fy + 1.05, 0.7) };
      }
      if (room.type === "laundry") {
        return { pos: new THREE.Vector3(21.4, fy + 3.4, 4.4), target: new THREE.Vector3(cx, fy + 0.85, 2.3) };
      }

      // Interior rooms large enough to fly right INSIDE cleanly (centered at doorway runway so wardrobe never blocks!)
      if (room.w >= 2.1 && room.d >= 3.0) {
        return {
          pos: new THREE.Vector3(cx, fy + 2.05, room.z + room.d - 0.30),
          target: new THREE.Vector3(cx, fy + 0.78, room.z + room.d * 0.32)
        };
      }

      // Compact/narrow rooms (WC compartments, corridors, closets): unobstructed overhead cutaway angle
      return {
        pos: new THREE.Vector3(Math.max(0.5, cx - 1.1), fy + 5.1, Math.min(4.55, cz + 1.7)),
        target: new THREE.Vector3(cx, fy + 0.65, cz)
      };
    }

    flyToRoom(room, floor, options = {}) {
      if (!room || !floor || room.isVoid) return;
      if (this.walk.active) this.setWalkMode(false);
      if (!options.fromTour && this.tour.active) this.stopAutoTour(false);

      // Automatically reveal the room's floor cleanly so upper slab never blocks Floor 1 rooms
      const desiredMode = floor.id === "floor-1" ? "floor-1" : "floor-2";
      if (this.viewMode !== desiredMode) {
        this.viewMode = desiredMode;
        this.applyViewMode();
        this.onViewModeChange(desiredMode);
      }

      const { pos, target } = this.computeRoomCameraPose(room, floor);
      this.highlightRoomById(room.id);
      this.flyToPose(pos, target, options.duration || 1.05, options.arcHeight ?? 0.85);
    }

    findRoomAndFloorById(roomId) {
      if (!this.data) return null;
      for (const floor of this.data.floors) {
        const room = floor.rooms.find((r) => r.id === roomId);
        if (room) return { room, floor };
      }
      return null;
    }

    startAutoTour() {
      if (!this.data) return;
      if (this.walk.active) this.setWalkMode(false);

      const rawStops = this.data.meta?.tourStops || [];
      const resolved = rawStops
        .map((s) => {
          const found = this.findRoomAndFloorById(s.roomId);
          return found ? { ...s, room: found.room, floor: found.floor } : null;
        })
        .filter(Boolean);

      if (resolved.length === 0) return;

      this.tour.active = true;
      this.tour.paused = false;
      this.tour.stops = resolved;
      this.tour.index = 0;
      this.tour.elapsed = 0;
      this.goToTourStop(0);
    }

    goToTourStop(idx) {
      if (!this.tour.active || this.tour.stops.length === 0) return;
      const total = this.tour.stops.length;
      const safeIdx = ((idx % total) + total) % total;
      this.tour.index = safeIdx;
      this.tour.elapsed = 0;

      const stop = this.tour.stops[safeIdx];
      this.flyToRoom(stop.room, stop.floor, { fromTour: true, duration: 1.15, arcHeight: 1.1 });
      this.emitTourState();
    }

    stepAutoTour(delta) {
      if (!this.tour.active) return;
      this.tour.paused = false;
      this.goToTourStop(this.tour.index + delta);
    }

    togglePauseAutoTour() {
      if (!this.tour.active) return;
      this.tour.paused = !this.tour.paused;
      this.emitTourState();
    }

    stopAutoTour(resetOverview = true) {
      if (!this.tour.active) return;
      this.tour.active = false;
      this.tour.paused = false;
      this.flyAnim = null;
      this.emitTourState();

      if (resetOverview) {
        this.viewMode = "cutaway-all";
        this.applyViewMode();
        this.onViewModeChange("cutaway-all");
        this.setCameraPreset("iso");
      }
    }

    emitTourState() {
      const stop = this.tour.stops[this.tour.index] || null;
      const dur = stop ? (stop.duration || 3.4) : 3.4;
      this.onTourUpdate({
        active: this.tour.active,
        paused: this.tour.paused,
        index: this.tour.index,
        total: this.tour.stops.length,
        progress: Math.min(1, this.tour.elapsed / dur),
        stop
      });
    }

    updateFlyAndTour(dt) {
      // 1. Smooth cubic ease-in-out camera flight
      if (this.flyAnim) {
        const a = this.flyAnim;
        a.elapsed += dt;
        const t = Math.min(1, a.elapsed / a.duration);
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        this.camera.position.lerpVectors(a.fromPos, a.toPos, ease);
        // Subtle vertical arc so transitions glide cleanly over walls
        this.camera.position.y += Math.sin(Math.PI * t) * a.arcHeight;
        this.controls.target.lerpVectors(a.fromTarget, a.toTarget, ease);
        this.controls.update();

        if (t >= 1) {
          this.flyAnim = null;
        }
      }

      // 2. Guided Auto Tour progression + gentle cinematic orbit drift
      if (this.tour.active && !this.tour.paused) {
        const stop = this.tour.stops[this.tour.index];
        if (!stop) return;
        const dur = stop.duration || 3.4;
        this.tour.elapsed += dt;

        // Gentle safe cinematic pan inside the room once arrival flight finishes (never clips walls!)
        if (!this.flyAnim) {
          const dwellT = Math.max(0, this.tour.elapsed - 1.15);
          const sway = Math.sin(dwellT * 1.15) * 0.16;
          this.controls.target.x += sway * dt * 0.9;
          this.controls.update();
        }

        this.emitTourState();

        if (this.tour.elapsed >= dur) {
          if (this.tour.index + 1 < this.tour.stops.length) {
            this.goToTourStop(this.tour.index + 1);
          } else {
            // Completed all rooms cleanly -> return smoothly to full overview!
            this.stopAutoTour(true);
          }
        }
      }
    }

    highlightRoomById(roomId) {
      this.selectedRoomId = roomId;
      if (!roomId || !this.data) {
        this.highlightMesh.visible = false;
        return;
      }
      for (const floor of this.data.floors) {
        const room = floor.rooms.find((r) => r.id === roomId);
        if (room) {
          const fg = this.floorGroups[floor.id];
          if (!fg || !fg.visible) {
            this.highlightMesh.visible = false;
            return;
          }
          this.highlightMesh.scale.set(room.w, 1, room.d);
          this.highlightMesh.position.set(
            room.x + room.w / 2,
            fg.position.y + 0.06,
            room.z + room.d / 2 + fg.position.z
          );
          this.highlightMesh.visible = true;
          this.wakeRender(6);
          return;
        }
      }
      this.highlightMesh.visible = false;
      this.wakeRender(6);
    }

    handleClick(e) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      this.raycaster.setFromCamera(this.pointer, this.camera);
      const visiblePickables = this.pickables.filter((m) => {
        let p = m;
        while (p) {
          if (!p.visible) return false;
          p = p.parent;
        }
        return true;
      });
      const hits = this.raycaster.intersectObjects(visiblePickables, false);
      if (hits.length > 0) {
        const { room, floor } = hits[0].object.userData;
        if (room) this.onSelectRoom(room, floor);
      }
    }

    resize() {
      if (this.paused) return;
      const w = this.container.clientWidth;
      const h = this.container.clientHeight;
      if (w < 10 || h < 10) return;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      if (this.planFramed && this.viewMode === "cutaway-all" && !this.flyAnim) this.framePlan(true);
      this.wakeRender(10);
    }

    startLoop() {
      if (this._rafId) cancelAnimationFrame(this._rafId);
      const tick = () => {
        if (this.paused) {
          this._rafId = null;
          return;
        }
        this._rafId = requestAnimationFrame(tick);
        const dt = Math.min(this._clock.getDelta(), 0.05);

        const airflowActive = this.showAirflow && this.airflowGroup && this.airflowGroup.visible && this.airflowParticles.length > 0;
        const continuous = (this.walk && this.walk.active) || (this.tour && this.tour.active && !this.tour.paused) || !!this.flyAnim || airflowActive;

        if (!continuous && this._renderFramesLeft <= 0) {
          return; // Idle: 0% GPU draw cost until next interaction!
        }
        if (this._renderFramesLeft > 0) this._renderFramesLeft--;

        if (this.walk && this.walk.active) {
          this.updateWalkMode(dt);
        } else {
          this.updateFlyAndTour(dt);
          this.controls.update();
        }

        // Animate 3D airflow beads along natural ventilation paths
        if (airflowActive) {
          for (const p of this.airflowParticles) {
            p.t = (p.t + dt * p.speed) % 1;
            p.curve.getPointAt(p.t, p.mesh.position);
          }
        }

        // Ẩn nhãn khi camera vào gần (tham quan, xem chi tiết phòng) để không che đồ đạc
        const near = this.camera.position.distanceTo(this.controls.target) < 9;
        Object.values(this.floorGroups).forEach((fg) => {
          fg.children.forEach((c) => {
            if (c.name === "label") c.material.visible = !near;
          });
        });

        this.renderer.render(this.scene, this.camera);
      };
      this._rafId = requestAnimationFrame(tick);
    }

    // ========================================================================
    // BƯỚC 1: CHẾ ĐỘ ĐI BỘ (TẦM MẮT 1,6M, KHÔNG XUYÊN TƯỜNG, LÊN CẦU THANG)
    // ========================================================================
    initWalkInputs() {
      const dom = this.renderer.domElement;

      window.addEventListener("keydown", (e) => {
        if (!this.walk.active) return;
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        const code = e.code;
        if (
          code === "KeyW" || code === "KeyA" || code === "KeyS" || code === "KeyD" ||
          code === "ArrowUp" || code === "ArrowDown" || code === "ArrowLeft" || code === "ArrowRight" ||
          code === "ShiftLeft" || code === "ShiftRight"
        ) {
          this.walk.keys[code] = true;
          e.preventDefault();
        } else if (code === "Escape") {
          this.setWalkMode(false);
        }
      });

      window.addEventListener("keyup", (e) => {
        this.walk.keys[e.code] = false;
      });

      window.addEventListener("blur", () => {
        this.walk.keys = {};
        this.walk.isDraggingLook = false;
      });

      // Mouse / Touch drag-to-look on canvas (works smoothly on both desktop & mobile)
      dom.addEventListener("pointerdown", (e) => {
        if (!this.walk.active) return;
        this.walk.isDraggingLook = true;
        this.walk.lastLookX = e.clientX;
        this.walk.lastLookY = e.clientY;
        dom.style.cursor = "grabbing";
      });

      window.addEventListener("pointermove", (e) => {
        if (!this.walk.active || !this.walk.isDraggingLook) return;
        const dx = e.clientX - this.walk.lastLookX;
        const dy = e.clientY - this.walk.lastLookY;
        this.walk.lastLookX = e.clientX;
        this.walk.lastLookY = e.clientY;
        this.walk.yaw -= dx * 0.0048;
        this.walk.pitch = Math.max(-1.12, Math.min(1.12, this.walk.pitch - dy * 0.0042));
      });

      window.addEventListener("pointerup", () => {
        if (!this.walk.isDraggingLook) return;
        this.walk.isDraggingLook = false;
        if (this.walk.active) dom.style.cursor = "grab";
      });
    }

    setJoystickInput(jx, jy) {
      this.walk.joyX = jx;
      this.walk.joyY = jy;
    }

    setTurnInput(dir) {
      this.walk.turnBtn = dir; // -1 left, 0 none, +1 right
    }

    setDoorsOpenForWalk(open) {
      this.animatedDoors.forEach((d) => {
        d.pivot.rotation.y = open ? d.openAng : d.closedAng;
      });
      this.animatedSliders.forEach((s) => {
        s.mesh.position.x = open ? s.xOpen : s.xClosed;
      });
      this.requestShadowUpdate();
    }

    buildWalkColliders() {
      const cols = [];
      const cores = [];
      if (!this.data) {
        this.walk.colliders = cols;
        this.walk.wallCores = cores;
        return;
      }

      const pushWallSeg = (x1, z1, x2, z2, thick, yMin, yMax) => {
        const half = Math.max(thick * 0.5, 0.05);
        const isHoriz = Math.abs(x2 - x1) >= Math.abs(z2 - z1);
        // Only expand perpendicular to wall so doorway openings preserve 100% of their real clear width!
        const box = {
          minX: Math.min(x1, x2) - (isHoriz ? 0 : half),
          maxX: Math.max(x1, x2) + (isHoriz ? 0 : half),
          minZ: Math.min(z1, z2) - (isHoriz ? half : 0),
          maxZ: Math.max(z1, z2) + (isHoriz ? half : 0),
          yMin,
          yMax,
          isWall: true
        };
        cols.push(box);
        cores.push(box);
      };

      const solidFurnTypes = new Set([
        "car", "motorbike", "planter", "sofa-l", "coffee-table", "tv-console",
        "kitchen-l", "fridge", "dining-table", "bed", "wardrobe", "altar", "washer"
      ]);

      this.data.floors.forEach((floor) => {
        const yMin = floor.elevation;
        const yMax = floor.elevation + floor.height;

        (floor.walls || []).forEach((w) => {
          const dx = w.x2 - w.x1;
          const dz = w.z2 - w.z1;
          const len = Math.hypot(dx, dz);
          if (len < 0.01) return;
          const ux = dx / len;
          const uz = dz / len;
          const thick = w.thickness || 0.14;
          const segTop = yMin + (w.height || floor.height);

          // Glass railing & wood screen are solid barriers
          if (w.isGlassRailing || w.isWoodScreen) {
            pushWallSeg(w.x1, w.z1, w.x2, w.z2, thick, yMin, segTop);
            return;
          }

          // Only walk-through openings (doors, sliding doors, arches, gates) leave gaps!
          const passable = (w.openings || [])
            .filter((op) => (op.sill || 0) <= 0.15 && (op.height || 2.2) >= 1.8)
            .slice()
            .sort((a, b) => a.offset - b.offset);

          let cursor = 0;
          passable.forEach((op) => {
            if (op.offset > cursor + 0.02) {
              pushWallSeg(
                w.x1 + ux * cursor, w.z1 + uz * cursor,
                w.x1 + ux * op.offset, w.z1 + uz * op.offset,
                thick, yMin, segTop
              );
            }
            cursor = Math.max(cursor, op.offset + op.length);
          });
          if (cursor < len - 0.02) {
            pushWallSeg(
              w.x1 + ux * cursor, w.z1 + uz * cursor,
              w.x2, w.z2,
              thick, yMin, segTop
            );
          }
        });

        // Southwest sun louvers on Floor 2 balcony
        (floor.sunLouvers || []).forEach((lv) => {
          pushWallSeg(lv.x, lv.zStart, lv.x, lv.zEnd, lv.depth || 0.16, yMin, yMax);
        });

        // Skylight void safety railings on Floor 2 (strictly inside the void so stair flights stay 100% clear!)
        if (floor.skylightVoid) {
          const v = floor.skylightVoid;
          const b1 = { minX: v.x + 0.02, maxX: v.x + v.w - 0.02, minZ: v.z + v.d - 0.08, maxZ: v.z + v.d, yMin, yMax: yMin + 1.2, isWall: true };
          const b2 = { minX: v.x, maxX: v.x + 0.07, minZ: v.z, maxZ: v.z + v.d, yMin, yMax: yMin + 1.2, isWall: true };
          const b3 = { minX: v.x + v.w - 0.07, maxX: v.x + v.w, minZ: v.z, maxZ: v.z + v.d, yMin, yMax: yMin + 1.2, isWall: true };
          cols.push(b1, b2, b3);
          cores.push(b1, b2, b3);
        }

        // Dry Zen garden pit edge on Floor 1 (inset 5cm so Flight 1 & Flight 2 keep full stair width)
        floor.rooms.forEach((r) => {
          if (r.hasDryGarden) {
            const dg = r.hasDryGarden;
            const box = {
              minX: dg.x + 0.05, maxX: dg.x + dg.w - 0.05,
              minZ: dg.z + 0.04, maxZ: dg.z + dg.d - 0.04,
              yMin: yMin, yMax: yMin + 2.4,
              isWall: true
            };
            cols.push(box);
            cores.push(box);
          }
        });

        // Major furniture colliders (inset slightly by 0.05m so rooms feel easy to navigate)
        (floor.furniture || []).forEach((item) => {
          if (!solidFurnTypes.has(item.type)) return;
          if (item.type === "kitchen-l") {
            // L-shaped kitchen counter: 2 neat arms so you can walk right up to the sink/stove!
            cols.push({ minX: item.x, maxX: item.x + item.w, minZ: item.z, maxZ: item.z + 0.62, yMin, yMax: yMin + 1.2 });
            cols.push({ minX: item.x, maxX: item.x + 0.62, minZ: item.z, maxZ: item.z + item.d, yMin, yMax: yMin + 1.2 });
            return;
          }
          if (item.type === "sofa-l") {
            cols.push({ minX: item.x, maxX: item.x + item.w, minZ: item.z, maxZ: item.z + 0.85, yMin, yMax: yMin + 1.0 });
            cols.push({ minX: item.x, maxX: item.x + 0.85, minZ: item.z, maxZ: item.z + item.d, yMin, yMax: yMin + 1.0 });
            return;
          }
          cols.push({
            minX: item.x + 0.04,
            maxX: item.x + item.w - 0.04,
            minZ: item.z + 0.04,
            maxZ: item.z + item.d - 0.04,
            yMin,
            yMax: yMin + 1.4
          });
        });
      });

      this.walk.colliders = cols;
      this.walk.wallCores = cores;
    }

    /**
     * Kiểm tra đoạn thẳng di chuyển (x1,z1) -> (x2,z2) có cắt xuyên qua lõi bất kỳ bức tường nào không.
     * Đảm bảo 100% không bao giờ bị xuyên tường dù đẩy mạnh vào góc tường chữ T hay đi nhanh!
     */
    segmentIntersectsAABB(x1, z1, x2, z2, b) {
      let t0 = 0;
      let t1 = 1;
      const dx = x2 - x1;
      const dz = z2 - z1;

      const clip = (p, q) => {
        if (Math.abs(p) < 1e-9) return q >= 0;
        const r = q / p;
        if (p < 0) {
          if (r > t1) return false;
          if (r > t0) t0 = r;
        } else {
          if (r < t0) return false;
          if (r < t1) t1 = r;
        }
        return true;
      };

      if (
        clip(-dx, x1 - b.minX) &&
        clip(dx, b.maxX - x1) &&
        clip(-dz, z1 - b.minZ) &&
        clip(dz, b.maxZ - z1)
      ) {
        return t0 <= t1;
      }
      return false;
    }

    crossesAnyWall(oldX, oldZ, newX, newZ, feetY) {
      const bodyLow = feetY + 0.32;
      const bodyHigh = feetY + 1.55;
      for (const c of this.walk.wallCores) {
        if (c.yMax <= bodyLow || c.yMin >= bodyHigh) continue;
        if (this.segmentIntersectsAABB(oldX, oldZ, newX, newZ, c)) {
          return true;
        }
      }
      return false;
    }

    /**
     * Tính cao độ mặt sàn/bậc thang tại tọa độ (x, z) gần với cao độ hiện tại curY.
     * Trả về null nếu vị trí đó là hố sâu hoặc không thể bước tới trực tiếp.
     */
    sampleWalkElevation(x, z, curY) {
      const f1 = this.data.floors[0];
      const f2 = this.data.floors[1];
      const st = f1.staircase;
      const f1Y = f1.elevation;
      const f2Y = f2.elevation;

      if (st) {
        const well = st.well;
        const inStairX = x >= st.x - 0.05 && x <= st.x + st.w + 0.05;
        const inStairZ = z >= st.z - 0.05 && z <= well.z + well.d + 0.08;

        if (inStairX && inStairZ) {
          // 1. Flight 1 (left side: x in [st.x, well.x], z in [well.z, well.z + well.d])
          if (x <= well.x + 0.06 && z >= well.z) {
            const u = Math.max(0, Math.min(1, (well.z + well.d - z) / well.d));
            const h1 = f1Y + u * 1.65;
            if (Math.abs(h1 - curY) <= 0.78) return h1;
            return null;
          }

          // 2. Top intermediate landing (z in [st.z, well.z])
          if (z < well.z) {
            const uL = Math.max(0, Math.min(1, (x - (st.x + 0.32)) / (st.w - 0.64)));
            const hLand = f1Y + 1.65 + uL * 0.40;
            if (Math.abs(hLand - curY) <= 0.78) return hLand;
            return null;
          }

          // 3. Flight 2 (right side: x in [well.x + well.w, st.x + st.w], z in [well.z, well.z + well.d])
          if (x >= well.x + well.w - 0.06 && z >= well.z) {
            const u2 = Math.max(0, Math.min(1, (z - well.z) / well.d));
            const h2 = f1Y + 2.05 + u2 * (f2Y - (f1Y + 2.05));
            if (Math.abs(h2 - curY) <= 0.78) return h2;
            // Under Flight 2 on Floor 1? Disallow walking into low under-stair space cleanly
            return null;
          }

          // Center skylight well
          return null;
        }
      }

      // Outside staircase footprint: snap to Floor 1 or Floor 2 based on current elevation
      if (curY >= (f1Y + f2Y) * 0.5) {
        // On Floor 2: must stay inside Floor 2 slab (x >= 1.45)
        if (x < (f2.slab?.x || 1.4) + 0.05) return null;
        return f2Y;
      }
      return f1Y;
    }

    resolveWalkCollisions(x, z, feetY, radius) {
      let rx = x;
      let rz = z;
      let collided = false;
      const bodyLow = feetY + 0.32;
      const bodyHigh = feetY + 1.55;

      // Clamp to lot exterior bounds
      const lotL = this.data?.meta?.lotLength || 20.0;
      const lotW = this.data?.meta?.lotWidth || 5.0;
      const clX = Math.max(radius + 0.14, Math.min(lotL - radius - 0.14, rx));
      const clZ = Math.max(radius + 0.14, Math.min(lotW - radius - 0.14, rz));
      if (clX !== rx || clZ !== rz) collided = true;
      rx = clX;
      rz = clZ;

      // 4 passes for bulletproof corner sliding
      for (let pass = 0; pass < 4; pass++) {
        for (const c of this.walk.colliders) {
          if (c.yMax <= bodyLow || c.yMin >= bodyHigh) continue;

          const closestX = Math.max(c.minX, Math.min(rx, c.maxX));
          const closestZ = Math.max(c.minZ, Math.min(rz, c.maxZ));
          const dx = rx - closestX;
          const dz = rz - closestZ;
          const distSq = dx * dx + dz * dz;

          if (distSq < radius * radius) {
            collided = true;
            if (distSq > 1e-8) {
              const dist = Math.sqrt(distSq);
              const push = radius - dist + 0.001;
              rx += (dx / dist) * push;
              rz += (dz / dist) * push;
            } else {
              const penLeft = Math.abs(rx - c.minX);
              const penRight = Math.abs(c.maxX - rx);
              const penTop = Math.abs(rz - c.minZ);
              const penBot = Math.abs(c.maxZ - rz);
              const m = Math.min(penLeft, penRight, penTop, penBot);
              if (m === penLeft) rx = c.minX - radius;
              else if (m === penRight) rx = c.maxX + radius;
              else if (m === penTop) rz = c.minZ - radius;
              else rz = c.maxZ + radius;
            }
          }
        }
      }

      return { x: rx, z: rz, collided };
    }

    setWalkMode(enabled, customSpawn = null) {
      if (this.walk.active === enabled && !customSpawn) return;
      this.walk.active = enabled;
      const dom = this.renderer.domElement;

      if (enabled) {
        this.walk.prevViewMode = this.viewMode;
        this.viewMode = "full-roof";
        this.applyViewMode();
        this.setDoorsOpenForWalk(true);

        this.controls.enabled = false;
        this.camera.fov = 62;
        this.camera.near = 0.04;
        this.camera.updateProjectionMatrix();
        dom.style.cursor = "grab";

        const sp = customSpawn || this.data?.meta?.walkConfig?.spawn || { x: 3.1, y: 0.0, z: 2.25, yaw: 0.0, pitch: -0.02 };
        this.walk.x = sp.x;
        this.walk.feetY = sp.y || 0.0;
        this.walk.z = sp.z;
        this.walk.yaw = sp.yaw || 0.0;
        this.walk.pitch = sp.pitch ?? -0.02;
        this.walk.bobPhase = 0;
        this.walk.hitWallTimer = 0;
        this.walk.keys = {};
        this.walk.joyX = 0;
        this.walk.joyY = 0;
        this.walk.turnBtn = 0;

        this.applyWalkCamera();
        this.notifyWalkHUD(true);
      } else {
        this.controls.enabled = true;
        this.camera.fov = 42;
        this.camera.near = 0.1;
        this.camera.updateProjectionMatrix();
        dom.style.cursor = "default";
        this.walk.keys = {};
        this.walk.isDraggingLook = false;
        this.walk.turnBtn = 0;
        this.setDoorsOpenForWalk(false);

        this.viewMode = this.walk.prevViewMode || "cutaway-all";
        this.applyViewMode();
        this.setCameraPreset("iso");
        this.notifyWalkHUD(true);
      }
    }

    teleportWalk(preset) {
      if (!this.walk.active) this.setWalkMode(true);
      if (preset === "yard") {
        this.walk.x = 3.1; this.walk.feetY = 0.0; this.walk.z = 2.25;
        this.walk.yaw = 0.0; this.walk.pitch = -0.02;
      } else if (preset === "stair") {
        this.walk.x = 8.92; this.walk.feetY = 0.0; this.walk.z = 3.75;
        this.walk.yaw = -Math.PI / 2; this.walk.pitch = 0.14;
      } else if (preset === "floor2") {
        this.walk.x = 10.65; this.walk.feetY = 3.6; this.walk.z = 4.32;
        this.walk.yaw = Math.PI; this.walk.pitch = -0.02;
      }
      this.walk.hitWallTimer = 0;
      this.applyWalkCamera();
      this.notifyWalkHUD(true);
    }

    updateWalkMode(dt) {
      const cfg = this.data?.meta?.walkConfig || {};
      const radius = cfg.playerRadius || 0.19;
      const baseSpeed = cfg.moveSpeed || 3.1;
      const sprintSpeed = cfg.sprintSpeed || 4.8;
      const k = this.walk.keys;

      // On-screen turn buttons (Q/E or mobile turn arrows)
      if (this.walk.turnBtn !== 0) {
        this.walk.yaw += this.walk.turnBtn * 1.75 * dt;
      }

      if (this.walk.hitWallTimer > 0) {
        this.walk.hitWallTimer = Math.max(0, this.walk.hitWallTimer - dt);
      }

      let fwd = 0;
      let right = 0;
      if (k["KeyW"] || k["ArrowUp"]) fwd += 1;
      if (k["KeyS"] || k["ArrowDown"]) fwd -= 1;
      if (k["KeyD"] || k["ArrowRight"]) right += 1;
      if (k["KeyA"] || k["ArrowLeft"]) right -= 1;

      // Combine with mobile virtual joystick input
      fwd += -this.walk.joyY;
      right += this.walk.joyX;

      let movedDist = 0;
      const mag = Math.hypot(fwd, right);
      if (mag > 0.01) {
        const clampedMag = Math.min(1, mag);
        const nf = (fwd / mag) * clampedMag;
        const nr = (right / mag) * clampedMag;
        const speed = (k["ShiftLeft"] || k["ShiftRight"]) ? sprintSpeed : baseSpeed;

        const cosY = Math.cos(this.walk.yaw);
        const sinY = Math.sin(this.walk.yaw);
        const moveX = (cosY * nf - sinY * nr) * speed * dt;
        const moveZ = (sinY * nf + cosY * nr) * speed * dt;

        // Fine sub-stepping (max 5cm per step) + swept wall-core crossing check
        const steps = Math.max(1, Math.ceil(Math.hypot(moveX, moveZ) / 0.05));
        const sx = moveX / steps;
        const sz = moveZ / steps;

        const tryAccept = (candX, candZ) => {
          const res = this.resolveWalkCollisions(candX, candZ, this.walk.feetY, radius);
          if (this.crossesAnyWall(this.walk.x, this.walk.z, res.x, res.z, this.walk.feetY)) {
            this.walk.hitWallTimer = 0.55;
            return false;
          }
          const elev = this.sampleWalkElevation(res.x, res.z, this.walk.feetY);
          if (elev === null) {
            this.walk.hitWallTimer = 0.55;
            return false;
          }
          if (res.collided) this.walk.hitWallTimer = 0.45;
          movedDist += Math.hypot(res.x - this.walk.x, res.z - this.walk.z);
          this.walk.x = res.x;
          this.walk.z = res.z;
          this.walk.feetY += (elev - this.walk.feetY) * Math.min(1, dt * 18);
          return true;
        };

        for (let i = 0; i < steps; i++) {
          if (!tryAccept(this.walk.x + sx, this.walk.z + sz)) {
            // Slide along X or Z independently without ever crossing a wall
            if (!tryAccept(this.walk.x + sx, this.walk.z)) {
              tryAccept(this.walk.x, this.walk.z + sz);
            }
          }
        }
      }

      // Subtle natural walking stride head-bob when moving
      if (movedDist > 0.002) {
        this.walk.bobPhase += dt * 10.5;
      } else {
        this.walk.bobPhase = 0;
      }

      this.applyWalkCamera();
      this.notifyWalkHUD(false);
    }

    applyWalkCamera() {
      const eyeH = this.data?.meta?.walkConfig?.eyeHeight || 1.6;
      const bob = this.walk.bobPhase > 0 ? Math.sin(this.walk.bobPhase) * 0.022 : 0;
      const eyeY = this.walk.feetY + eyeH + bob;
      this.camera.position.set(this.walk.x, eyeY, this.walk.z);

      const cp = Math.cos(this.walk.pitch);
      const sp = Math.sin(this.walk.pitch);
      const tx = this.walk.x + cp * Math.cos(this.walk.yaw);
      const ty = eyeY + sp;
      const tz = this.walk.z + cp * Math.sin(this.walk.yaw);
      this.camera.lookAt(tx, ty, tz);
    }

    detectCurrentWalkRoom() {
      if (!this.data) return { floorName: "Tầng 1", roomName: "", roomId: null };
      const f2 = this.data.floors[1];
      const onStairs = this.walk.feetY > 0.25 && this.walk.feetY < f2.elevation - 0.25;
      if (onStairs) {
        return { floorName: "Cầu thang", roomName: "Đang di chuyển giữa Tầng 1 ↔ Tầng 2", roomId: "f1-atrium" };
      }
      const floor = this.walk.feetY >= f2.elevation * 0.5 ? f2 : this.data.floors[0];
      const room = floor.rooms.find(
        (r) => !r.isVoid &&
          this.walk.x >= r.x && this.walk.x <= r.x + r.w &&
          this.walk.z >= r.z && this.walk.z <= r.z + r.d
      );
      return {
        floorName: floor.shortName,
        roomName: room ? room.name : "Hành lang",
        roomId: room ? room.id : null
      };
    }

    notifyWalkHUD(force) {
      const info = this.detectCurrentWalkRoom();
      const eyeH = this.data?.meta?.walkConfig?.eyeHeight || 1.6;
      const posChanged =
        Math.hypot((this._lastHudX || 0) - this.walk.x, (this._lastHudZ || 0) - this.walk.z) > 0.03 ||
        Math.abs((this._lastHudYaw || 0) - this.walk.yaw) > 0.03 ||
        Math.abs((this._lastHudY || 0) - this.walk.feetY) > 0.04 ||
        (this._lastHitWall || false) !== (this.walk.hitWallTimer > 0);

      if (force || info.roomId !== this.walk.lastRoomId || posChanged) {
        this.walk.lastRoomId = info.roomId;
        this._lastHudX = this.walk.x;
        this._lastHudZ = this.walk.z;
        this._lastHudYaw = this.walk.yaw;
        this._lastHudY = this.walk.feetY;
        this._lastHitWall = this.walk.hitWallTimer > 0;
        this.onWalkUpdate({
          active: this.walk.active,
          floorName: info.floorName,
          roomName: info.roomName,
          roomId: info.roomId,
          x: this.walk.x,
          z: this.walk.z,
          yaw: this.walk.yaw,
          feetY: this.walk.feetY,
          eyeHeight: eyeH,
          hitWall: this.walk.hitWallTimer > 0
        });
      }
    }
  }

  window.Model3DRenderer = Model3DRenderer;
})();
