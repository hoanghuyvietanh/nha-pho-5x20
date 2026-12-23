/**
 * ============================================================================
 * BẢN VẼ MẶT BẰNG 2D SVG ĐÚNG TỶ LỆ (ĐỌC TRỰC TIẾP TỪ HOUSE_DATA)
 * ============================================================================
 */
(function () {
  const SVG_NS = "http://www.w3.org/2000/svg";
  const SCALE = 44; // 1m = 44px trong hệ tọa độ SVG -> đúng tỷ lệ 100%
  const PAD = { top: 64, right: 86, bottom: 78, left: 72 };

  function el(tag, attrs = {}, text = null) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) node.setAttribute(k, String(v));
    }
    if (text !== null) node.textContent = text;
    return node;
  }

  class Plan2DRenderer {
    constructor(container, options = {}) {
      this.container = container;
      this.onSelectRoom = options.onSelectRoom || (() => {});
      this.floorFilter = "both"; // 'both' | 'floor-1' | 'floor-2'
      this.showAirflow = true;
      this.showFurniture = true;
      this.selectedRoomId = null;
      this.data = null;
    }

    setData(data) {
      this.data = data;
      this.render();
    }

    setFloorFilter(filter) {
      this.floorFilter = filter;
      this.render();
    }

    setShowAirflow(val) {
      this.showAirflow = val;
      this.render();
    }

    setShowFurniture(val) {
      this.showFurniture = val;
      this.render();
    }

    setSelectedRoom(roomId) {
      this.selectedRoomId = roomId;
      this.container.querySelectorAll(".svg-room-group").forEach((g) => {
        g.classList.toggle("selected", g.dataset.roomId === roomId);
      });
    }

    render() {
      if (!this.data) return;
      this.container.innerHTML = "";

      const floors = this.data.floors.filter(
        (f) => this.floorFilter === "both" || f.id === this.floorFilter
      );

      floors.forEach((floor) => {
        const svg = this.buildFloorSvg(floor);
        this.container.appendChild(svg);
      });
    }

    buildFloorSvg(floor) {
      const lotL = this.data.meta.lotLength;
      const lotW = this.data.meta.lotWidth;
      const planW = lotL * SCALE;
      const planH = lotW * SCALE;
      const totalW = PAD.left + planW + PAD.right;
      const totalH = PAD.top + planH + PAD.bottom;

      const svg = el("svg", {
        class: "plan-svg",
        viewBox: `0 0 ${totalW} ${totalH}`,
        xmlns: SVG_NS,
        "data-floor-id": floor.id
      });

      // Defs: patterns & markers
      const defs = el("defs");
      defs.appendChild(this.createPatternVoid(floor.id));
      defs.appendChild(this.createPatternOak(floor.id));
      defs.appendChild(this.createPatternTile(floor.id));
      defs.appendChild(this.createPatternPebble(floor.id));
      defs.appendChild(this.createArrowMarker(`air-arrow-${floor.id}`, "#1f7a8c"));
      defs.appendChild(this.createArrowMarker(`sun-arrow-${floor.id}`, "#d97724"));
      svg.appendChild(defs);

      // Background
      svg.appendChild(el("rect", { x: 0, y: 0, width: totalW, height: totalH, fill: "#ffffff" }));

      // Header title inside blueprint
      const builtArea = floor.rooms
        .filter((r) => !r.isVoid)
        .reduce((s, r) => s + r.w * r.d, 0);

      svg.appendChild(
        el(
          "text",
          {
            x: PAD.left,
            y: 26,
            fill: "#2c241d",
            "font-size": 15,
            "font-weight": 700,
            "font-family": "'Be Vietnam Pro', sans-serif"
          },
          `MẶT BẰNG ${floor.name.toUpperCase()} — QUY MÔ ${lotW.toFixed(1)} × ${lotL.toFixed(1)}m`
        )
      );
      svg.appendChild(
        el(
          "text",
          {
            x: PAD.left,
            y: 44,
            fill: "#7a6a58",
            "font-size": 11,
            "font-weight": 500,
            "font-family": "'Be Vietnam Pro', sans-serif"
          },
          `Tỷ lệ chuẩn 1m = ${SCALE}px • Diện tích sử dụng: ${builtArea.toFixed(1)} m² • Mặt tiền hướng ${this.data.meta.orientation} (${this.data.meta.location})`
        )
      );

      // Compass rose (top-right)
      svg.appendChild(this.buildCompass(totalW - 44, 30));

      // Main translated plan group (origin = (0,0) in meters)
      const gPlan = el("g", { transform: `translate(${PAD.left}, ${PAD.top})` });
      svg.appendChild(gPlan);

      // 1m subtle reference grid
      const gGrid = el("g", { opacity: 0.25 });
      for (let x = 0; x <= lotL; x += 1) {
        gGrid.appendChild(
          el("line", {
            x1: x * SCALE, y1: 0, x2: x * SCALE, y2: planH,
            stroke: "#c9baa4", "stroke-width": x % 5 === 0 ? 1 : 0.5,
            "stroke-dasharray": "2,3"
          })
        );
      }
      for (let z = 0; z <= lotW; z += 1) {
        gGrid.appendChild(
          el("line", {
            x1: 0, y1: z * SCALE, x2: planW, y2: z * SCALE,
            stroke: "#c9baa4", "stroke-width": 0.5, "stroke-dasharray": "2,3"
          })
        );
      }
      gPlan.appendChild(gGrid);

      // 1. ROOMS
      const gRooms = el("g", { class: "layer-rooms" });
      floor.rooms.forEach((room) => {
        gRooms.appendChild(this.buildRoomGroup(floor, room));
      });
      gPlan.appendChild(gRooms);

      // 2. STAIRCASE & SKYLIGHT VOID
      if (floor.staircase) {
        gPlan.appendChild(this.buildStaircase2D(floor.staircase, floor.id));
      }
      if (floor.skylightVoid) {
        gPlan.appendChild(this.buildSkylightVoid2D(floor.skylightVoid));
      }

      // 3. FURNITURE (optional toggle)
      if (this.showFurniture && floor.furniture) {
        const gFurn = el("g", { class: "layer-furniture", "pointer-events": "none" });
        floor.furniture.forEach((item) => {
          gFurn.appendChild(this.buildFurniture2D(item));
        });
        gPlan.appendChild(gFurn);
      }

      // 4. WALLS & OPENINGS (doors, windows, sliding doors, wood screens)
      const gWalls = el("g", { class: "layer-walls", "pointer-events": "none" });
      (floor.walls || []).forEach((w) => {
        gWalls.appendChild(this.buildWall2D(w));
      });
      // Sun louvers (lam gỗ chắn nắng Tây Nam)
      (floor.sunLouvers || []).forEach((lv) => {
        gWalls.appendChild(this.buildSunLouvers2D(lv));
      });
      gPlan.appendChild(gWalls);

      // 5. ROOM LABELS (on top of furniture so always crystal clear!)
      const gLabels = el("g", { class: "layer-labels", "pointer-events": "none" });
      floor.rooms.forEach((room) => {
        gLabels.appendChild(this.buildRoomLabel(room));
      });
      gPlan.appendChild(gLabels);

      // 6. NATURAL VENTILATION & SOUTHWEST SUN OVERLAY
      if (this.showAirflow) {
        gPlan.appendChild(this.buildAirflowAndSun2D(floor));
      }

      // 7. ARCHITECTURAL DIMENSION CHAINS (exact scale)
      svg.appendChild(this.buildDimensions2D(floor, planW, planH));

      // 8. LIVE WALKER MARKER LAYER (for First-Person Walk Mode)
      const gWalker = el("g", { class: "layer-walker", "data-walker-floor": floor.id, "pointer-events": "none" });
      gPlan.appendChild(gWalker);

      return svg;
    }

    updateWalkerMarker(state) {
      this.container.querySelectorAll(".layer-walker").forEach((layer) => {
        layer.innerHTML = "";
        if (!state || !state.active) return;
        const floorId = layer.getAttribute("data-walker-floor");
        const onF2 = state.feetY >= 1.8;
        const shouldShow = (onF2 && floorId === "floor-2") || (!onF2 && floorId === "floor-1");
        if (!shouldShow) return;

        const px = state.x * SCALE;
        const pz = state.z * SCALE;
        const deg = (state.yaw * 180) / Math.PI;
        const g = el("g", { transform: `translate(${px}, ${pz}) rotate(${deg})` });

        // 60-degree vision cone facing +X at yaw = 0
        g.appendChild(
          el("path", {
            d: "M 0 0 L 42 -21 A 47 47 0 0 1 42 21 Z",
            fill: "rgba(217, 119, 36, 0.28)",
            stroke: "rgba(217, 119, 36, 0.7)",
            "stroke-width": 1
          })
        );
        // Outer pulse ring
        g.appendChild(el("circle", { cx: 0, cy: 0, r: 9.5, fill: "rgba(217, 119, 36, 0.22)" }));
        // Walker core dot
        g.appendChild(el("circle", { cx: 0, cy: 0, r: 5.5, fill: "#d97724", stroke: "#ffffff", "stroke-width": 2 }));
        layer.appendChild(g);
      });
    }

    buildRoomGroup(floor, room) {
      const rx = room.x * SCALE;
      const rz = room.z * SCALE;
      const rw = room.w * SCALE;
      const rd = room.d * SCALE;

      const g = el("g", {
        class: `svg-room-group${this.selectedRoomId === room.id ? " selected" : ""}`,
        "data-room-id": room.id
      });

      // Base color fill
      g.appendChild(
        el("rect", {
          class: "room-fill",
          x: rx, y: rz, width: rw, height: rd,
          fill: room.isVoid ? `url(#pat-void-${floor.id})` : (room.color2d || "#f4e6d2"),
          stroke: room.isVoid ? "#b9ae9e" : "#d9cbb7",
          "stroke-width": room.isVoid ? 1.2 : 0.8,
          "stroke-dasharray": room.isVoid ? "5,4" : null
        })
      );

      // Subtle architectural floor texture overlay
      if (!room.isVoid) {
        let patId = null;
        if (room.floorType === "oak" || room.floorType === "wood-deck") patId = `pat-oak-${floor.id}`;
        else if (room.floorType === "tile" || room.floorType === "stone") patId = `pat-tile-${floor.id}`;
        if (patId) {
          g.appendChild(
            el("rect", {
              x: rx, y: rz, width: rw, height: rd,
              fill: `url(#${patId})`,
              opacity: 0.42,
              "pointer-events": "none"
            })
          );
        }
      }

      // Dry garden pit under central skylight (Tầng 1)
      if (room.hasDryGarden) {
        const dg = room.hasDryGarden;
        g.appendChild(
          el("rect", {
            x: dg.x * SCALE, y: dg.z * SCALE,
            width: dg.w * SCALE, height: dg.d * SCALE,
            rx: 4,
            fill: `url(#pat-pebble-${floor.id})`,
            stroke: "#6f8f5c",
            "stroke-width": 1.3
          })
        );
      }

      g.addEventListener("click", (e) => {
        e.stopPropagation();
        this.onSelectRoom(room, floor);
      });

      return g;
    }

    buildRoomLabel(room) {
      const cx = (room.x + room.w / 2) * SCALE;
      const cy = (room.z + room.d / 2) * SCALE;
      const area = room.w * room.d;
      const narrow = room.w < 1.5 || room.d < 1.5;
      const tiny = room.w < 1.2 && room.d < 2.5;

      const g = el("g", { class: "room-label-badge" });

      // Semi-opaque pill backdrop for guaranteed readability over furniture
      const titleText = narrow ? (room.shortName || room.name) : room.name.toUpperCase();
      const dimLine = `${room.w.toFixed(1)}×${room.d.toFixed(1)}m`;
      const areaLine = `${area.toFixed(1)}m²`;
      const dimText = `${dimLine} • ${areaLine}`;

      const fontSizeTitle = tiny ? 7.2 : narrow ? 8.2 : 9.4;
      const fontSizeSub = tiny ? 6.8 : 8.0;

      // Offset slightly for rooms with beds/cars so label sits in open floor space
      let labelY = cy;
      if (room.type === "living") labelY = cy + 10;
      if (room.type === "yard") labelY = (room.z + 1.65) * SCALE;
      if (room.type === "atrium") labelY = (room.z + 4.35) * SCALE;
      if (room.id === "f2-master") labelY = (room.z + 3.25) * SCALE;
      if (room.id === "f1-bed1" || room.id === "f2-bed3" || room.id === "f2-bed4") {
        labelY = (room.z + 2.85) * SCALE;
      }

      if (tiny) {
        const boxW = Math.max(room.w * SCALE - 6, 32);
        const boxH = 31;
        g.appendChild(
          el("rect", {
            x: cx - boxW / 2,
            y: labelY - boxH / 2,
            width: boxW,
            height: boxH,
            rx: 4,
            fill: "rgba(255, 252, 246, 0.9)",
            stroke: "rgba(184, 111, 52, 0.25)",
            "stroke-width": 0.7
          })
        );
        g.appendChild(el("text", { x: cx, y: labelY - 6, "text-anchor": "middle", fill: "#2c241d", "font-size": fontSizeTitle, "font-weight": 700, "font-family": "'Be Vietnam Pro', sans-serif" }, titleText));
        g.appendChild(el("text", { x: cx, y: labelY + 3.5, "text-anchor": "middle", fill: "#6e6154", "font-size": fontSizeSub, "font-weight": 600, "font-family": "'Be Vietnam Pro', sans-serif" }, dimLine));
        g.appendChild(el("text", { x: cx, y: labelY + 12, "text-anchor": "middle", fill: "#8c5323", "font-size": fontSizeSub, "font-weight": 700, "font-family": "'Be Vietnam Pro', sans-serif" }, areaLine));
        return g;
      }

      const estW = Math.max(titleText.length * fontSizeTitle * 0.56, dimText.length * fontSizeSub * 0.54) + 12;
      const boxW = Math.min(estW, Math.max(room.w * SCALE - 4, 42));
      const boxH = 26;

      g.appendChild(
        el("rect", {
          x: cx - boxW / 2,
          y: labelY - boxH / 2,
          width: boxW,
          height: boxH,
          rx: 4,
          fill: room.isVoid ? "rgba(255,255,255,0.84)" : "rgba(255, 252, 246, 0.9)",
          stroke: "rgba(184, 111, 52, 0.25)",
          "stroke-width": 0.7
        })
      );

      g.appendChild(
        el(
          "text",
          {
            x: cx,
            y: labelY - 2,
            "text-anchor": "middle",
            fill: "#2c241d",
            "font-size": fontSizeTitle,
            "font-weight": 700,
            "font-family": "'Be Vietnam Pro', sans-serif"
          },
          titleText
        )
      );

      g.appendChild(
        el(
          "text",
          {
            x: cx,
            y: labelY + 9,
            "text-anchor": "middle",
            fill: "#8c5323",
            "font-size": fontSizeSub,
            "font-weight": 600,
            "font-family": "'Be Vietnam Pro', sans-serif"
          },
          dimText
        )
      );

      return g;
    }

    buildStaircase2D(st, floorId) {
      const g = el("g", { class: "staircase-2d", "pointer-events": "none" });
      const sx = st.x * SCALE;
      const sz = st.z * SCALE;
      const sw = st.w * SCALE;
      const sd = st.d * SCALE;
      const well = st.well;

      // Left flight (going up toward z=0)
      const flightW = (well.x - st.x) * SCALE;
      const treadsPerSide = 8;
      const treadStep = (well.d * SCALE) / treadsPerSide;
      for (let i = 0; i <= treadsPerSide; i++) {
        const y = (well.z * SCALE) + i * treadStep;
        // Left run
        g.appendChild(el("line", { x1: sx, y1: y, x2: sx + flightW, y2: y, stroke: "#8c5c34", "stroke-width": 1.1 }));
        // Right run
        g.appendChild(el("line", { x1: (well.x + well.w) * SCALE, y1: y, x2: sx + sw, y2: y, stroke: "#8c5c34", "stroke-width": 1.1 }));
      }

      // Top landing (z: 0.15 -> well.z)
      g.appendChild(
        el("rect", {
          x: sx, y: sz, width: sw, height: (well.z - st.z) * SCALE,
          fill: "rgba(197, 150, 99, 0.25)", stroke: "#8c5c34", "stroke-width": 1.1
        })
      );
      // Mid divider on landing
      g.appendChild(el("line", { x1: sx + sw / 2, y1: sz, x2: sx + sw / 2, y2: well.z * SCALE, stroke: "#8c5c34", "stroke-width": 1 }));

      // Direction arrow (UP)
      const arrowX = sx + flightW / 2;
      g.appendChild(
        el("path", {
          d: `M ${arrowX} ${(well.z + well.d) * SCALE - 6} L ${arrowX} ${(well.z) * SCALE - 12} L ${(well.x + well.w) * SCALE + flightW / 2} ${(well.z) * SCALE - 12} L ${(well.x + well.w) * SCALE + flightW / 2} ${(well.z + well.d) * SCALE - 10}`,
          fill: "none",
          stroke: "#8c4d1e",
          "stroke-width": 1.4,
          "marker-end": `url(#sun-arrow-${floorId})`
        })
      );

      return g;
    }

    buildSkylightVoid2D(v) {
      const g = el("g", { class: "skylight-void-2d", "pointer-events": "none" });
      const x = v.x * SCALE;
      const y = v.z * SCALE;
      const w = v.w * SCALE;
      const h = v.d * SCALE;

      g.appendChild(
        el("rect", {
          x, y, width: w, height: h,
          fill: "rgba(155, 208, 226, 0.22)",
          stroke: "#2f6d8c",
          "stroke-width": 1.6,
          "stroke-dasharray": "4,3"
        })
      );
      // Architectural void cross X
      g.appendChild(el("line", { x1: x, y1: y, x2: x + w, y2: y + h, stroke: "#2f6d8c", "stroke-width": 0.9, opacity: 0.65 }));
      g.appendChild(el("line", { x1: x + w, y1: y, x2: x, y2: y + h, stroke: "#2f6d8c", "stroke-width": 0.9, opacity: 0.65 }));
      g.appendChild(
        el("text", {
          x: x + w / 2, y: y + h / 2 + 3,
          "text-anchor": "middle", fill: "#1f5a75",
          "font-size": 8, "font-weight": 700
        }, "THÔNG TẦNG")
      );
      return g;
    }

    buildWall2D(wall) {
      const g = el("g");
      const dx = wall.x2 - wall.x1;
      const dz = wall.z2 - wall.z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.001) return g;
      const ux = dx / len;
      const uz = dz / len;
      const thick = (wall.thickness || 0.14) * SCALE;

      // Special glass railing or wood screen
      if (wall.isGlassRailing) {
        g.appendChild(
          el("line", {
            x1: wall.x1 * SCALE, y1: wall.z1 * SCALE,
            x2: wall.x2 * SCALE, y2: wall.z2 * SCALE,
            stroke: "#489fb5", "stroke-width": 3.5, "stroke-linecap": "butt"
          })
        );
        return g;
      }

      if (wall.isWoodScreen) {
        const count = Math.max(4, Math.round(len / 0.22));
        for (let i = 0; i <= count; i++) {
          const t = i / count;
          const px = (wall.x1 + dx * t) * SCALE;
          const pz = (wall.z1 + dz * t) * SCALE;
          g.appendChild(el("rect", { x: px - 2.2, y: pz - 2.2, width: 4.4, height: 4.4, fill: "#8c5c34", rx: 0.8 }));
        }
        return g;
      }

      const openings = (wall.openings || []).slice().sort((a, b) => a.offset - b.offset);
      let cursor = 0;
      const wallStroke = wall.exterior ? "#3d332a" : "#5e5044";

      openings.forEach((op) => {
        if (op.offset > cursor) {
          this.drawWallSegment2D(g, wall, ux, uz, cursor, op.offset, thick, wallStroke);
        }
        this.drawOpening2D(g, wall, ux, uz, op, thick);
        cursor = op.offset + op.length;
      });

      if (cursor < len) {
        this.drawWallSegment2D(g, wall, ux, uz, cursor, len, thick, wallStroke);
      }

      return g;
    }

    drawWallSegment2D(g, wall, ux, uz, a, b, thick, color) {
      g.appendChild(
        el("line", {
          x1: (wall.x1 + ux * a) * SCALE,
          y1: (wall.z1 + uz * a) * SCALE,
          x2: (wall.x1 + ux * b) * SCALE,
          y2: (wall.z1 + uz * b) * SCALE,
          stroke: color,
          "stroke-width": Math.max(thick, 3.2),
          "stroke-linecap": "square"
        })
      );
    }

    drawOpening2D(g, wall, ux, uz, op, thick) {
      const ax = (wall.x1 + ux * op.offset) * SCALE;
      const ay = (wall.z1 + uz * op.offset) * SCALE;
      const bx = (wall.x1 + ux * (op.offset + op.length)) * SCALE;
      const by = (wall.z1 + uz * (op.offset + op.length)) * SCALE;
      const nx = -uz;
      const ny = ux;
      const opLenPx = op.length * SCALE;

      if (op.type === "sliding-door" || op.type === "window" || op.type === "louver-window") {
        // White gap
        g.appendChild(el("line", { x1: ax, y1: ay, x2: bx, y2: by, stroke: "#ffffff", "stroke-width": thick + 1 }));
        // Double glass/louver lines
        const col = op.type === "louver-window" ? "#3f7045" : "#2f80a3";
        g.appendChild(el("line", { x1: ax + nx * 2, y1: ay + ny * 2, x2: bx + nx * 2, y2: by + ny * 2, stroke: col, "stroke-width": 1.6 }));
        g.appendChild(el("line", { x1: ax - nx * 2, y1: ay - ny * 2, x2: bx - nx * 2, y2: by - ny * 2, stroke: col, "stroke-width": 1.6 }));
        if (op.type === "sliding-door") {
          const mx = (ax + bx) / 2;
          const my = (ay + by) / 2;
          g.appendChild(el("circle", { cx: mx, cy: my, r: 2.2, fill: col }));
        }
      } else if (op.type === "door") {
        const swing = op.swing || 1;
        // Door leaf open at 90 deg
        const lx = ax + nx * swing * opLenPx;
        const ly = ay + ny * swing * opLenPx;
        g.appendChild(el("line", { x1: ax, y1: ay, x2: lx, y2: ly, stroke: "#8c5c34", "stroke-width": 2.2 }));
        // Swing arc
        const sweep = swing > 0 ? 0 : 1;
        g.appendChild(
          el("path", {
            d: `M ${bx} ${by} A ${opLenPx} ${opLenPx} 0 0 ${sweep} ${lx} ${ly}`,
            fill: "none",
            stroke: "#a58362",
            "stroke-width": 1,
            "stroke-dasharray": "3,2"
          })
        );
      } else if (op.type === "gate" || op.type === "gate-small") {
        g.appendChild(
          el("line", {
            x1: ax, y1: ay, x2: bx, y2: by,
            stroke: "#8c5c34", "stroke-width": 4, "stroke-dasharray": "6,4"
          })
        );
      } else if (op.type === "arch") {
        g.appendChild(
          el("line", {
            x1: ax, y1: ay, x2: bx, y2: by,
            stroke: "#b89c7c", "stroke-width": 1.5, "stroke-dasharray": "3,3"
          })
        );
      }
    }

    buildSunLouvers2D(lv) {
      const g = el("g");
      const x = lv.x * SCALE;
      const step = (lv.zEnd - lv.zStart) / (lv.slats - 1);
      for (let i = 0; i < lv.slats; i++) {
        const y = (lv.zStart + i * step) * SCALE;
        g.appendChild(
          el("rect", {
            x: x - 3, y: y - 2, width: 6, height: 4,
            fill: "#a05e28", stroke: "#5e3614", "stroke-width": 0.5, rx: 0.8
          })
        );
      }
      return g;
    }

    buildFurniture2D(item) {
      const g = el("g", { opacity: 0.9 });
      const x = item.x * SCALE;
      const y = item.z * SCALE;
      const w = item.w * SCALE;
      const h = item.d * SCALE;

      switch (item.type) {
        case "car": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 14, fill: "#f7f5f0", stroke: "#5c5750", "stroke-width": 1.5 }));
          g.appendChild(el("rect", { x: x + w * 0.22, y: y + 6, width: w * 0.52, height: h - 12, rx: 8, fill: "#d9e4ea", stroke: "#7b8a92", "stroke-width": 1 }));
          g.appendChild(el("rect", { x: x + w * 0.34, y: y + 9, width: w * 0.3, height: h - 18, rx: 4, fill: "#f0eee9" }));
          break;
        }
        case "motorbike": {
          g.appendChild(el("rect", { x: x + 4, y: y + h * 0.25, width: w - 8, height: h * 0.5, rx: 6, fill: "#c26c5c", stroke: "#69382e", "stroke-width": 1.1 }));
          g.appendChild(el("line", { x1: x + w * 0.2, y1: y + 2, x2: x + w * 0.2, y2: y + h - 2, stroke: "#4a433d", "stroke-width": 2 }));
          break;
        }
        case "planter": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 4, fill: "#d5e3cd", stroke: "#5f8252", "stroke-width": 1.1 }));
          const n = Math.max(2, Math.floor(Math.max(w, h) / 26));
          for (let i = 0; i < n; i++) {
            const cx = w > h ? x + (i + 0.5) * (w / n) : x + w / 2;
            const cy = w > h ? y + h / 2 : y + (i + 0.5) * (h / n);
            g.appendChild(el("circle", { cx, cy, r: Math.min(w, h) * 0.34, fill: "#699659", opacity: 0.8 }));
          }
          break;
        }
        case "plant":
        case "atrium-tree": {
          const r = Math.min(w, h) * 0.46;
          g.appendChild(el("circle", { cx: x + w / 2, cy: y + h / 2, r, fill: "#5f8e51", stroke: "#3b5e32", "stroke-width": 1.1, opacity: 0.85 }));
          g.appendChild(el("circle", { cx: x + w / 2 - r * 0.25, cy: y + h / 2 - r * 0.2, r: r * 0.55, fill: "#79ab68", opacity: 0.8 }));
          break;
        }
        case "rug": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 3, fill: "#e6d7c3", stroke: "#cbb499", "stroke-width": 0.9, opacity: 0.55 }));
          break;
        }
        case "sofa-l": {
          const arm = 24;
          g.appendChild(el("path", {
            d: `M ${x} ${y} H ${x + w} V ${y + arm} H ${x + arm + 8} V ${y + h} H ${x} Z`,
            fill: "#efe5d5", stroke: "#8f7a63", "stroke-width": 1.3
          }));
          // Backrest lines
          g.appendChild(el("rect", { x: x + 2, y: y + 2, width: w - 4, height: 7, rx: 2, fill: "#ded0bc" }));
          g.appendChild(el("rect", { x: x + 2, y: y + 2, width: 7, height: h - 4, rx: 2, fill: "#ded0bc" }));
          break;
        }
        case "coffee-table":
        case "tv-console":
        case "desk":
        case "wardrobe": {
          const fill = item.type === "wardrobe" ? "#c9a075" : "#d8b48c";
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 2, fill, stroke: "#7a5330", "stroke-width": 1.1 }));
          if (item.type === "wardrobe") {
            g.appendChild(el("line", { x1: x, y1: y, x2: x + w, y2: y + h, stroke: "#8c613b", "stroke-width": 0.6, opacity: 0.5 }));
          }
          break;
        }
        case "armchair": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 6, fill: "#efe5d5", stroke: "#8f7a63", "stroke-width": 1.1 }));
          break;
        }
        case "kitchen-l": {
          const counter = 24;
          g.appendChild(el("path", {
            d: `M ${x} ${y} H ${x + w} V ${y + counter} H ${x + counter} V ${y + h} H ${x} Z`,
            fill: "#efe8dc", stroke: "#7a5b3e", "stroke-width": 1.2
          }));
          // Sink
          g.appendChild(el("rect", { x: x + w * 0.48, y: y + 4, width: 24, height: 15, rx: 2, fill: "#dbe5ea", stroke: "#6c7f88", "stroke-width": 0.9 }));
          // Stove burners
          g.appendChild(el("circle", { cx: x + 12, cy: y + h * 0.58, r: 5, fill: "none", stroke: "#4a433d", "stroke-width": 1.1 }));
          g.appendChild(el("circle", { cx: x + 12, cy: y + h * 0.78, r: 5, fill: "none", stroke: "#4a433d", "stroke-width": 1.1 }));
          break;
        }
        case "fridge": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 2, fill: "#dfe4e8", stroke: "#68737b", "stroke-width": 1.1 }));
          break;
        }
        case "dining-table": {
          // Chairs around table
          const chairR = 6;
          [0.2, 0.5, 0.8].forEach((t) => {
            g.appendChild(el("rect", { x: x + w * t - chairR, y: y - 8, width: chairR * 2, height: 6, rx: 2, fill: "#c9a075", stroke: "#7a5330", "stroke-width": 0.8 }));
            g.appendChild(el("rect", { x: x + w * t - chairR, y: y + h + 2, width: chairR * 2, height: 6, rx: 2, fill: "#c9a075", stroke: "#7a5330", "stroke-width": 0.8 }));
          });
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 3, fill: "#d5aa7c", stroke: "#7a5330", "stroke-width": 1.2 }));
          break;
        }
        case "bed": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 3, fill: "#fbf7f0", stroke: "#8a684a", "stroke-width": 1.2 }));
          if (item.orientation === "left") {
            // Pillows on left
            g.appendChild(el("rect", { x: x + 4, y: y + 6, width: 14, height: h / 2 - 9, rx: 3, fill: "#e8dac8", stroke: "#9e8368", "stroke-width": 0.8 }));
            g.appendChild(el("rect", { x: x + 4, y: y + h / 2 + 3, width: 14, height: h / 2 - 9, rx: 3, fill: "#e8dac8", stroke: "#9e8368", "stroke-width": 0.8 }));
            g.appendChild(el("rect", { x: x + w * 0.42, y: y + 1, width: w * 0.57, height: h - 2, rx: 2, fill: "#e2cab0", opacity: 0.75 }));
          } else {
            // Pillows at top
            g.appendChild(el("rect", { x: x + 5, y: y + 4, width: w / 2 - 8, height: 14, rx: 3, fill: "#e8dac8", stroke: "#9e8368", "stroke-width": 0.8 }));
            g.appendChild(el("rect", { x: x + w / 2 + 3, y: y + 4, width: w / 2 - 8, height: 14, rx: 3, fill: "#e8dac8", stroke: "#9e8368", "stroke-width": 0.8 }));
            g.appendChild(el("rect", { x: x + 1, y: y + h * 0.4, width: w - 2, height: h * 0.59, rx: 2, fill: "#e2cab0", opacity: 0.75 }));
          }
          break;
        }
        case "altar": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 2, fill: "#a36a3c", stroke: "#5c3718", "stroke-width": 1.3 }));
          g.appendChild(el("circle", { cx: x + w / 2, cy: y + h / 2, r: 4.5, fill: "#e3b768", stroke: "#7a531a", "stroke-width": 0.8 }));
          break;
        }
        case "lavabo": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 2, fill: "#f2f5f6", stroke: "#7b8d94", "stroke-width": 1 }));
          g.appendChild(el("ellipse", { cx: x + w / 2, cy: y + h / 2, rx: w * 0.32, ry: Math.min(h * 0.28, 12), fill: "#d5e4ea", stroke: "#69828d", "stroke-width": 0.9 }));
          break;
        }
        case "shower": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 2, fill: "rgba(155, 208, 226, 0.25)", stroke: "#5f8c9e", "stroke-width": 0.9, "stroke-dasharray": "3,2" }));
          g.appendChild(el("circle", { cx: x + w / 2, cy: y + h / 2, r: 4, fill: "none", stroke: "#487687", "stroke-width": 1.2 }));
          break;
        }
        case "toilet": {
          g.appendChild(el("ellipse", { cx: x + w / 2, cy: y + h / 2, rx: w * 0.38, ry: h * 0.36, fill: "#ffffff", stroke: "#75858c", "stroke-width": 1.1 }));
          break;
        }
        case "washer": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 3, fill: "#eef2f4", stroke: "#6f7f87", "stroke-width": 1.1 }));
          g.appendChild(el("circle", { cx: x + w / 2, cy: y + h / 2, r: Math.min(w, h) * 0.28, fill: "#d0dce2", stroke: "#6f7f87", "stroke-width": 0.9 }));
          break;
        }
        case "drying-rack": {
          g.appendChild(el("rect", { x, y, width: w, height: h, rx: 2, fill: "none", stroke: "#7c8c84", "stroke-width": 1, "stroke-dasharray": "4,3" }));
          for (let i = 1; i <= 3; i++) {
            const lx = x + (w * i) / 4;
            g.appendChild(el("line", { x1: lx, y1: y + 4, x2: lx, y2: y + h - 4, stroke: "#6b7c74", "stroke-width": 1 }));
          }
          break;
        }
      }
      return g;
    }

    buildAirflowAndSun2D(floor) {
      const g = el("g", { class: "layer-airflow", "pointer-events": "none" });
      const lotW = this.data.meta.lotWidth;

      // Southwest Sun Rays on the left facade (x = 0)
      const sunG = el("g", { opacity: 0.92 });
      [1.0, 2.5, 4.0].forEach((z) => {
        sunG.appendChild(
          el("line", {
            x1: -44, y1: z * SCALE - 8,
            x2: -8, y2: z * SCALE + 4,
            stroke: "#d97724", "stroke-width": 2,
            "marker-end": `url(#sun-arrow-${floor.id})`
          })
        );
      });
      sunG.appendChild(
        el("text", {
          x: -54, y: (lotW * SCALE) / 2,
          fill: "#b85d12", "font-size": 9, "font-weight": 700,
          "text-anchor": "middle",
          transform: `rotate(-90, -54, ${(lotW * SCALE) / 2})`
        }, "NẮNG TÂY NAM")
      );
      g.appendChild(sunG);

      // Airflow paths
      (floor.airflowPaths || []).forEach((path) => {
        const pts = path.points.map(([px, pz]) => `${px * SCALE},${pz * SCALE}`).join(" L ");
        g.appendChild(
          el("path", {
            class: "airflow-line",
            d: `M ${pts}`,
            fill: "none",
            stroke: "#1f7a8c",
            "stroke-width": 2.4,
            "stroke-dasharray": "8,6",
            "stroke-linecap": "round",
            "marker-end": `url(#air-arrow-${floor.id})`,
            opacity: 0.85
          })
        );
      });

      return g;
    }

    buildDimensions2D(floor, planW, planH) {
      const g = el("g", { class: "layer-dims", "pointer-events": "none" });
      const dimColor = "#5c5045";

      // Bottom segment dimension chain
      const ySeg = PAD.top + planH + 22;
      const yTot = PAD.top + planH + 46;

      (floor.dimSegmentsX || []).forEach((seg) => {
        const x1 = PAD.left + seg.from * SCALE;
        const x2 = PAD.left + seg.to * SCALE;
        const xm = (x1 + x2) / 2;

        // Tick marks
        g.appendChild(el("line", { x1, y1: PAD.top + planH + 5, x2: x1, y2: ySeg + 5, stroke: dimColor, "stroke-width": 0.8 }));
        g.appendChild(el("line", { x1: x2, y1: PAD.top + planH + 5, x2: x2, y2: ySeg + 5, stroke: dimColor, "stroke-width": 0.8 }));
        // Span line
        g.appendChild(el("line", { x1, y1: ySeg, x2, y2: ySeg, stroke: dimColor, "stroke-width": 1 }));
        // Diagonal architectural tick
        g.appendChild(el("line", { x1: x1 - 3, y1: ySeg + 3, x2: x1 + 3, y2: ySeg - 3, stroke: dimColor, "stroke-width": 1.2 }));
        g.appendChild(el("line", { x1: x2 - 3, y1: ySeg + 3, x2: x2 + 3, y2: ySeg - 3, stroke: dimColor, "stroke-width": 1.2 }));

        g.appendChild(
          el("text", {
            x: xm, y: ySeg - 5,
            "text-anchor": "middle", fill: "#2c241d",
            "font-size": 9.5, "font-weight": 600
          }, seg.label)
        );
      });

      // Total length dimension (20.0m)
      g.appendChild(el("line", { x1: PAD.left, y1: yTot, x2: PAD.left + planW, y2: yTot, stroke: "#2c241d", "stroke-width": 1.2 }));
      g.appendChild(el("line", { x1: PAD.left, y1: ySeg + 6, x2: PAD.left, y2: yTot + 5, stroke: "#2c241d", "stroke-width": 1 }));
      g.appendChild(el("line", { x1: PAD.left + planW, y1: ySeg + 6, x2: PAD.left + planW, y2: yTot + 5, stroke: "#2c241d", "stroke-width": 1 }));
      g.appendChild(
        el("rect", { x: PAD.left + planW / 2 - 74, y: yTot - 9, width: 148, height: 17, fill: "#ffffff" })
      );
      g.appendChild(
        el("text", {
          x: PAD.left + planW / 2, y: yTot + 3.5,
          "text-anchor": "middle", fill: "#2c241d",
          "font-size": 10.5, "font-weight": 700
        }, `TỔNG CHIỀU DÀI: ${this.data.meta.lotLength.toFixed(1)}m`)
      );

      // Right side width dimensions (3.8m + 1.2m & Total 5.0m)
      const xSplit = PAD.left + planW + 20;
      const xTot = PAD.left + planW + 50;
      const y38 = PAD.top + 3.8 * SCALE;

      // 3.8m & 1.2m corridor split
      g.appendChild(el("line", { x1: xSplit, y1: PAD.top, x2: xSplit, y2: PAD.top + planH, stroke: dimColor, "stroke-width": 0.9 }));
      [PAD.top, y38, PAD.top + planH].forEach((yy) => {
        g.appendChild(el("line", { x1: PAD.left + planW + 4, y1: yy, x2: xSplit + 5, y2: yy, stroke: dimColor, "stroke-width": 0.8 }));
      });
      g.appendChild(el("text", { x: xSplit + 12, y: PAD.top + (3.8 * SCALE) / 2, "text-anchor": "middle", fill: dimColor, "font-size": 8.5, "font-weight": 600, transform: `rotate(-90, ${xSplit + 12}, ${PAD.top + (3.8 * SCALE) / 2})` }, "3.8m"));
      g.appendChild(el("text", { x: xSplit + 12, y: y38 + (1.2 * SCALE) / 2, "text-anchor": "middle", fill: dimColor, "font-size": 8.5, "font-weight": 600, transform: `rotate(-90, ${xSplit + 12}, ${y38 + (1.2 * SCALE) / 2})` }, "1.2m"));

      // Total 5.0m
      g.appendChild(el("line", { x1: xTot, y1: PAD.top, x2: xTot, y2: PAD.top + planH, stroke: "#2c241d", "stroke-width": 1.2 }));
      g.appendChild(el("line", { x1: xTot - 5, y1: PAD.top, x2: xTot + 5, y2: PAD.top, stroke: "#2c241d", "stroke-width": 1 }));
      g.appendChild(el("line", { x1: xTot - 5, y1: PAD.top + planH, x2: xTot + 5, y2: PAD.top + planH, stroke: "#2c241d", "stroke-width": 1 }));
      g.appendChild(
        el("text", {
          x: xTot + 14, y: PAD.top + planH / 2,
          "text-anchor": "middle", fill: "#2c241d",
          "font-size": 10.5, "font-weight": 700,
          transform: `rotate(-90, ${xTot + 14}, ${PAD.top + planH / 2})`
        }, `CHIỀU RỘNG: ${this.data.meta.lotWidth.toFixed(1)}m`)
      );

      return g;
    }

    buildCompass(cx, cy) {
      const g = el("g", { transform: `translate(${cx}, ${cy})` });
      g.appendChild(el("circle", { cx: 0, cy: 0, r: 19, fill: "#faf6ef", stroke: "#b89c7c", "stroke-width": 1.2 }));
      // Since Left (-X) = SW (225°), North (0°) is +135° clockwise from Left -> Bottom-Right? Wait:
      // Left=SW(225°), Up=NW(315°), Right=NE(45°), Down=SE(135°).
      // So North (0°) is halfway between Up (315°) and Right (45°) => Top-Right (-45° in SVG)!
      g.appendChild(el("polygon", { points: "0,-15 4,0 -4,0", fill: "#b84a27", transform: "rotate(45)" }));
      g.appendChild(el("polygon", { points: "0,15 4,0 -4,0", fill: "#a89d91", transform: "rotate(45)" }));
      g.appendChild(el("text", { x: 11, y: -9, "font-size": 8, "font-weight": 700, fill: "#b84a27" }, "B"));
      g.appendChild(el("text", { x: -33, y: 3, "font-size": 7.5, "font-weight": 700, fill: "#8c5323" }, "TN"));
      return g;
    }

    createPatternVoid(id) {
      const p = el("pattern", { id: `pat-void-${id}`, width: 10, height: 10, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
      p.appendChild(el("line", { x1: 0, y1: 0, x2: 0, y2: 10, stroke: "#d6cec2", "stroke-width": 1.5 }));
      return p;
    }

    createPatternOak(id) {
      const p = el("pattern", { id: `pat-oak-${id}`, width: 32, height: 10, patternUnits: "userSpaceOnUse" });
      p.appendChild(el("line", { x1: 0, y1: 0, x2: 32, y2: 0, stroke: "#c49c6e", "stroke-width": 0.7 }));
      p.appendChild(el("line", { x1: 16, y1: 0, x2: 16, y2: 10, stroke: "#c49c6e", "stroke-width": 0.5 }));
      return p;
    }

    createPatternTile(id) {
      const p = el("pattern", { id: `pat-tile-${id}`, width: 16, height: 16, patternUnits: "userSpaceOnUse" });
      p.appendChild(el("rect", { x: 0, y: 0, width: 16, height: 16, fill: "none", stroke: "#b7b2a8", "stroke-width": 0.6 }));
      return p;
    }

    createPatternPebble(id) {
      const p = el("pattern", { id: `pat-pebble-${id}`, width: 12, height: 12, patternUnits: "userSpaceOnUse" });
      p.appendChild(el("rect", { x: 0, y: 0, width: 12, height: 12, fill: "#ece8e0" }));
      p.appendChild(el("circle", { cx: 3, cy: 3, r: 1.5, fill: "#c7c0b4" }));
      p.appendChild(el("circle", { cx: 9, cy: 8, r: 1.8, fill: "#d4cec3" }));
      return p;
    }

    createArrowMarker(id, color) {
      const m = el("marker", { id, markerWidth: 7, markerHeight: 7, refX: 5, refY: 3.5, orient: "auto" });
      m.appendChild(el("polygon", { points: "0,0.5 6.5,3.5 0,6.5", fill: color }));
      return m;
    }

    exportSvgString() {
      const svgs = Array.from(this.container.querySelectorAll("svg"));
      if (svgs.length === 0) return "";
      if (svgs.length === 1) return svgs[0].outerHTML;

      // Combine both floors vertically into one clean downloadable SVG
      const vb = svgs[0].getAttribute("viewBox").split(" ").map(Number);
      const w = vb[2];
      const h = vb[3];
      const gap = 16;
      const totalH = h * svgs.length + gap * (svgs.length - 1);
      const inner = svgs
        .map((s, idx) => `<g transform="translate(0, ${idx * (h + gap)})">${s.innerHTML}</g>`)
        .join("\n");
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${totalH}" width="${w}" height="${totalH}">${inner}</svg>`;
    }
  }

  window.Plan2DRenderer = Plan2DRenderer;
})();
