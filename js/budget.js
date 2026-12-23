/**
 * ============================================================================
 * MODULE BẢNG DỰ TOÁN CHI PHÍ CHI TIẾT (ĐỒNG BỘ TRỰC TIẾP TỪ HOUSE_DATA)
 * ============================================================================
 * - Tự động lấy diện tích từng khu vực, loại sàn (oak/tile/stone/deck) từ HOUSE_DATA.
 * - Cho phép chọn gói đầu tư (Tiết kiệm / Tiêu chuẩn Ấm cúng / Cao cấp), loại móng,
 *   bật/tắt từng hạng mục, sửa trực tiếp đơn giá, và xuất file CSV (mở bằng Excel).
 */
(function () {
  function fmtVND(amount) {
    return Math.round(amount).toLocaleString("vi-VN") + " đ";
  }

  function fmtMillion(amount) {
    const tr = amount / 1e6;
    if (tr >= 1000) {
      return (tr / 1000).toFixed(2).replace(".", ",") + " tỷ";
    }
    return tr.toFixed(1).replace(".", ",") + " tr";
  }

  class BudgetEstimator {
    constructor(container, options = {}) {
      this.container = container;
      this.onTotalChange = options.onTotalChange || (() => {});
      this.data = null;
      this.packageId = "standard";
      this.foundationId = "strip";
      this.includeInterior = true;
      this.customPrices = {};   // { itemId: number }
      this.excludedItems = {};  // { itemId: boolean }
    }

    setData(data) {
      this.data = data;
      if (data.budgetConfig) {
        if (!this._initialized) {
          this.packageId = data.budgetConfig.defaultPackage || "standard";
          this.foundationId = data.budgetConfig.defaultFoundation || "strip";
          this._initialized = true;
        }
      }
      this.render();
    }

    /**
     * Tính toán diện tích thực tế trực tiếp từ window.HOUSE_DATA
     */
    computeMetrics() {
      const f1 = this.data.floors[0];
      const f2 = this.data.floors[1];

      const sumRooms = (floor, pred) =>
        floor.rooms.filter(pred).reduce((s, r) => s + r.w * r.d, 0);

      const yardArea = sumRooms(f1, (r) => r.type === "yard");
      const f1IndoorArea = sumRooms(f1, (r) => !r.isOutdoor && !r.isVoid);
      const balconyArea = sumRooms(f2, (r) => r.type === "balcony");
      const laundryArea = sumRooms(f2, (r) => r.type === "laundry");
      const f2IndoorArea = sumRooms(f2, (r) => !r.isOutdoor && !r.isVoid);

      const skylightArea = f2.skylightVoid ? f2.skylightVoid.w * f2.skylightVoid.d : 2.75;
      const roofArea = f2IndoorArea + balconyArea; // Mái BTCT che khối nhà chính & ban công

      // Tổng diện tích theo vật liệu sàn (cả 2 tầng)
      let oakArea = 0;
      let tileArea = 0;
      let stoneArea = 0;
      let deckArea = 0;
      this.data.floors.forEach((fl) => {
        fl.rooms.forEach((r) => {
          if (r.isVoid) return;
          const a = r.w * r.d;
          if (r.floorType === "oak") oakArea += a;
          else if (r.floorType === "tile") tileArea += a;
          else if (r.floorType === "stone") stoneArea += a;
          else if (r.floorType === "wood-deck") deckArea += a;
        });
      });

      // Số phòng ngủ & WC thực tế
      const bedroomCount = this.data.floors.reduce(
        (c, fl) => c + fl.rooms.filter((r) => r.type === "bedroom" && r.w * r.d >= 6).length,
        0
      );

      // Quy đổi diện tích xây dựng
      const cfg = this.data.budgetConfig;
      const found = cfg.foundations[this.foundationId] || cfg.foundations.strip;

      const eqFoundation = f1IndoorArea * found.coeff;
      const eqYard = yardArea * 0.5;
      const eqF1 = f1IndoorArea * 1.0;
      const eqF2 = f2IndoorArea * 1.0;
      const eqBalcony = balconyArea * 0.7;
      const eqLaundry = laundryArea * 0.6;
      const eqRoof = roofArea * 0.5;
      const totalEqArea = eqFoundation + eqYard + eqF1 + eqF2 + eqBalcony + eqLaundry + eqRoof;

      // Diện tích tường sơn (ước tính chuẩn nhà phố 2 tầng ~ 3.4 lần diện tích sàn trong nhà)
      const paintArea = (f1IndoorArea + f2IndoorArea) * 3.4;

      return {
        yardArea, f1IndoorArea, f2IndoorArea, balconyArea, laundryArea,
        skylightArea, roofArea, oakArea, tileArea, stoneArea, deckArea,
        bedroomCount, paintArea, found,
        eqFoundation, eqYard, eqF1, eqF2, eqBalcony, eqLaundry, eqRoof, totalEqArea
      };
    }

    /**
     * Xây dựng danh sách hạng mục dự toán chi tiết
     */
    buildCategories(m) {
      const cfg = this.data.budgetConfig;
      const pkg = cfg.packages[this.packageId] || cfg.packages.standard;
      const rPrice = pkg.roughPerM2;
      const fMul = pkg.finishMultiplier;
      const cMul = pkg.climateMultiplier;
      const iMul = pkg.interiorMultiplier;

      const round10k = (v) => Math.round(v / 10000) * 10000;

      const categories = [
        {
          id: "cat-rough",
          roman: "I",
          name: "Phần Thô & Nhân công Hoàn thiện",
          color: "#b86f34",
          desc: "Đào móng, bê tông cốt thép, xây tường, tô trát, chống thấm, điện nước âm tường & nhân công lát gạch/sơn.",
          items: [
            {
              id: "r-found",
              name: `Móng công trình — ${m.found.label}`,
              unit: "m² qđ",
              qty: +m.eqFoundation.toFixed(1),
              basePrice: rPrice,
              note: `${m.f1IndoorArea.toFixed(1)} m² sàn trệt × ${(m.found.coeff * 100).toFixed(0)}%`
            },
            {
              id: "r-yard",
              name: "Sân trước để ô tô, tường rào & trụ cổng",
              unit: "m² qđ",
              qty: +m.eqYard.toFixed(1),
              basePrice: rPrice,
              note: `${m.yardArea.toFixed(1)} m² sân × 50% (nền bê tông, hàng rào, cổng)`
            },
            {
              id: "r-f1",
              name: "Khung sàn, tường xây & nhân công Tầng 1",
              unit: "m²",
              qty: +m.eqF1.toFixed(1),
              basePrice: rPrice,
              note: "Khối nhà chính Tầng 1 × 100%"
            },
            {
              id: "r-f2",
              name: "Khung sàn, tường xây & nhân công Tầng 2",
              unit: "m²",
              qty: +m.eqF2.toFixed(1),
              basePrice: rPrice,
              note: "Khối phòng ở & WC Tầng 2 × 100%"
            },
            {
              id: "r-balcony",
              name: "Ban công xanh & Sân phơi đồ Tầng 2",
              unit: "m² qđ",
              qty: +(m.eqBalcony + m.eqLaundry).toFixed(1),
              basePrice: rPrice,
              note: `Ban công ${m.balconyArea.toFixed(1)}m²×70% + Sân phơi ${m.laundryArea.toFixed(1)}m²×60%`
            },
            {
              id: "r-roof",
              name: "Mái BTCT chống nóng, chống thấm & tường sê-nô",
              unit: "m² qđ",
              qty: +m.eqRoof.toFixed(1),
              basePrice: rPrice,
              note: `${m.roofArea.toFixed(1)} m² mái × 50% (chống thấm Sika/Kova)`
            }
          ]
        },
        {
          id: "cat-finish",
          roman: "II",
          name: "Vật tư Hoàn thiện (Phong cách Ấm cúng Hiện đại)",
          color: "#d68c45",
          desc: "Cung cấp vật tư hoàn thiện đồng bộ tông gỗ sồi, kem ấm, cửa nhôm kính và thiết bị vệ sinh.",
          items: [
            {
              id: "f-oak",
              name: "Sàn gỗ sồi / gạch vân gỗ ấm (Khách, Bếp, 4 PN, Hành lang)",
              unit: "m²",
              qty: +m.oakArea.toFixed(1),
              basePrice: round10k(480000 * fMul),
              note: "Tự động lấy tổng diện tích phòng sàn gỗ từ bản vẽ"
            },
            {
              id: "f-stone",
              name: "Đá tự nhiên chống trượt sân ô tô + Gạch lát WC & Sân phơi",
              unit: "m²",
              qty: +(m.stoneArea + m.tileArea).toFixed(1),
              basePrice: round10k(390000 * fMul),
              note: `Sân ${m.stoneArea.toFixed(1)}m² + WC & Sân phơi ${m.tileArea.toFixed(1)}m² + gạch ốp tường WC`
            },
            {
              id: "f-deck",
              name: "Sàn gỗ nhựa ngoài trời chịu nắng mưa (Ban công T2)",
              unit: "m²",
              qty: +m.deckArea.toFixed(1),
              basePrice: round10k(1150000 * fMul),
              note: "Chịu nhiệt hướng Tây Nam, không cong vênh"
            },
            {
              id: "f-paint",
              name: "Vật tư sơn nước nội/ngoại thất & bột bả (tông kem ấm)",
              unit: "m² tường",
              qty: +m.paintArea.toFixed(0),
              basePrice: round10k(75000 * fMul),
              note: "Sơn lót chống kiềm + 2 lớp phủ Dulux/Jotun chống nóng ngoại thất"
            },
            {
              id: "f-doors-alu",
              name: "Cửa nhôm kính Xingfa (Cửa 4 cánh, Ban công, Giếng trời, Sân phơi)",
              unit: "m² cửa",
              qty: 28,
              basePrice: round10k(2350000 * fMul),
              note: "Kính cường lực 8-10mm, cửa lùa + cửa chớp thông gió hậu nhà"
            },
            {
              id: "f-doors-wood",
              name: "Cửa gỗ công nghiệp chống ẩm (4 Phòng ngủ + 5 cửa WC)",
              unit: "bộ",
              qty: 9,
              basePrice: round10k(4600000 * fMul),
              note: "4 cửa phòng ngủ Composite/gỗ ấm + 5 cửa cụm WC tách biệt"
            },
            {
              id: "f-sanitary",
              name: "Thiết bị vệ sinh & Nước nóng (WC Master + 2 cụm WC 3 ngăn)",
              unit: "cụm",
              qty: 3,
              basePrice: round10k(24000000 * fMul),
              note: "3 bồn cầu, 3 lavabo tủ gỗ, 3 sen tắm đứng, gương đèn LED, bình nóng lạnh"
            },
            {
              id: "f-mep",
              name: "Trần thạch cao giật cấp, đèn LED vàng ấm 3000K, công tắc & aptomat",
              unit: "m² sàn",
              qty: +(m.f1IndoorArea + m.f2IndoorArea).toFixed(1),
              basePrice: round10k(420000 * fMul),
              note: "Trần phẳng/giật cấp, đèn ray/downlight tạo ánh sáng ấm cúng"
            }
          ]
        },
        {
          id: "cat-climate",
          roman: "III",
          name: "Hạng mục Nắng – Gió Tây Nam & Điểm nhấn Kiến trúc",
          color: "#3f7045",
          desc: "Giải pháp vi khí hậu chống nắng chiều Tây Nam tại TP. Thanh Hóa & tăng cường thông gió tự nhiên.",
          items: [
            {
              id: "c-louvers",
              name: "Hệ lam gỗ nhựa ngoài trời chắn nắng Tây Nam (Ban công T2)",
              unit: "m² mặt đứng",
              qty: 6.5,
              basePrice: round10k(2100000 * cMul),
              note: "11 thanh lam đứng lõi thép bọc gỗ nhựa chắn nắng chiều trực diện"
            },
            {
              id: "c-skylight",
              name: "Mái kính cường lực giếng trời có khe thoát khí nóng (hiệu ứng ống khói)",
              unit: "m²",
              qty: +(m.skylightArea + 1.8).toFixed(1),
              basePrice: round10k(3600000 * cMul),
              note: "Khung thép sơn tĩnh điện + kính dán an toàn 10.38mm + lưới chống côn trùng"
            },
            {
              id: "c-stair",
              name: "Hoàn thiện cầu thang mặt bậc gỗ sồi + lan can kính tay vịn gỗ",
              unit: "md",
              qty: 12,
              basePrice: round10k(4400000 * cMul),
              note: "21 bậc gỗ sồi ấm + lan can kính bảo vệ ô thông tầng Tầng 2"
            },
            {
              id: "c-gate",
              name: "Cổng ô tô 4 cánh nan gỗ nhựa khung thép + mái poly sân phơi & khung bảo vệ",
              unit: "gói",
              qty: 1,
              basePrice: round10k(36000000 * cMul),
              note: "Cổng mặt tiền 3.1m + mái lấy sáng sân phơi 8.5m² + lam sắt bảo vệ Đông Bắc"
            },
            {
              id: "c-garden",
              name: "Tiểu cảnh vườn khô sỏi trắng giếng trời + bồn cây xanh sân & ban công",
              unit: "gói",
              qty: 1,
              basePrice: round10k(16000000 * cMul),
              note: "Cây nội thất tán cao giếng trời, sỏi trắng, hệ tưới nhỏ giọt ban công"
            }
          ]
        },
        {
          id: "cat-interior",
          roman: "IV",
          name: "Nội thất Ấm cúng Hiện đại (Gia đình 4 người)",
          color: "#2f6d8c",
          desc: "Thi công nội thất rời & liền tường đồng bộ như bản phối cảnh (có thể tắt nếu chỉ tính phần xây dựng).",
          isInteriorGroup: true,
          items: [
            {
              id: "i-living",
              name: "Nội thất Phòng khách (Sofa chữ L, bàn trà, thảm, kệ TV, vách gỗ)",
              unit: "phòng",
              qty: 1,
              basePrice: round10k(62000000 * iMul),
              note: "Sofa bọc vải kem ấm, kệ TV gỗ sồi kết hợp đèn hắt"
            },
            {
              id: "i-kitchen",
              name: "Tủ bếp chữ L trên-dưới + Đá bếp + Phụ kiện + Bộ bàn ăn 6 ghế",
              unit: "bộ",
              qty: 1,
              basePrice: round10k(78000000 * iMul),
              note: "Thùng chống ẩm An Cường phủ Melamine vân sồi + mặt đá thạch anh"
            },
            {
              id: "i-master",
              name: "Phòng ngủ Master (Giường King, tủ áo kịch trần khu đệm, kệ TV, rèm)",
              unit: "phòng",
              qty: 1,
              basePrice: round10k(58000000 * iMul),
              note: "Tủ áo lớn tách riêng trong hốc 2.6m² gọn gàng"
            },
            {
              id: "i-beds",
              name: "3 Phòng ngủ còn lại (PN 1, PN 3, PN 4: Giường, tủ áo, bàn học/làm việc)",
              unit: "phòng",
              qty: Math.max(1, m.bedroomCount - 1),
              basePrice: round10k(34000000 * iMul),
              note: "Đồng bộ tông gỗ sồi sáng & kem ấm cho 2 con + phòng ngủ tầng 1"
            },
            {
              id: "i-altar",
              name: "Phòng thờ độc lập (Bàn thờ gỗ tự nhiên + Vách lam gỗ thoáng giếng trời)",
              unit: "phòng",
              qty: 1,
              basePrice: round10k(28000000 * iMul),
              note: "Gỗ sồi / gõ đỏ sơn nâu ấm trang nghiêm"
            },
            {
              id: "i-appliances",
              name: "Điều hòa (4 máy Inverter), bếp từ, hút mùi, máy giặt & giàn phơi thông minh",
              unit: "gói",
              qty: 1,
              basePrice: round10k(72000000 * iMul),
              note: "Dự trù thiết bị điện máy cơ bản cho gia đình 4 người"
            }
          ]
        },
        {
          id: "cat-soft",
          roman: "V",
          name: "Thiết kế, Pháp lý & Dự phòng phát sinh",
          color: "#7a6a58",
          desc: "Hồ sơ kỹ thuật thi công, giấy phép xây dựng tại TP. Thanh Hóa và quỹ dự phòng 5%.",
          items: [
            {
              id: "s-design",
              name: "Hồ sơ thiết kế kiến trúc – kết cấu – điện nước & Xin phép xây dựng",
              unit: "m² sàn",
              qty: +(m.f1IndoorArea + m.f2IndoorArea).toFixed(1),
              basePrice: 160000,
              note: "Mức phổ biến tại Thanh Hóa (thường được giảm 50-100% khi ký thầu trọn gói)"
            }
          ]
        }
      ];

      // Compute subtotal for each item & category
      let constructionSubtotal = 0;
      let grandTotal = 0;

      categories.forEach((cat) => {
        cat.subtotal = 0;
        cat.items.forEach((item) => {
          const disabledByGroup = cat.isInteriorGroup && !this.includeInterior;
          item.included = !disabledByGroup && !this.excludedItems[item.id];
          item.unitPrice =
            this.customPrices[item.id] !== undefined
              ? this.customPrices[item.id]
              : item.basePrice;
          item.total = item.included ? item.qty * item.unitPrice : 0;
          cat.subtotal += item.total;
        });
        if (cat.id === "cat-rough" || cat.id === "cat-finish" || cat.id === "cat-climate") {
          constructionSubtotal += cat.subtotal;
        }
      });

      // Add 5% contingency item into category V dynamically
      const contingencyAmt = round10k(constructionSubtotal * (cfg.contingencyRate || 0.05));
      const softCat = categories.find((c) => c.id === "cat-soft");
      const contItem = {
        id: "s-contingency",
        name: "Dự phòng phát sinh thi công (5% phần xây dựng & hoàn thiện)",
        unit: "gói",
        qty: 1,
        basePrice: contingencyAmt,
        unitPrice:
          this.customPrices["s-contingency"] !== undefined
            ? this.customPrices["s-contingency"]
            : contingencyAmt,
        included: !this.excludedItems["s-contingency"],
        note: "Dự phòng biến động vật tư hoặc nâng cấp phát sinh tại công trường"
      };
      contItem.total = contItem.included ? contItem.unitPrice : 0;
      softCat.items.push(contItem);
      softCat.subtotal += contItem.total;

      categories.forEach((c) => {
        grandTotal += c.subtotal;
      });

      return { categories, constructionSubtotal, grandTotal };
    }

    render() {
      if (!this.data) return;
      const m = this.computeMetrics();
      const { categories, constructionSubtotal, grandTotal } = this.buildCategories(m);
      const cfg = this.data.budgetConfig;

      const roughTotal = categories[0].subtotal;
      const finishAndClimateTotal = categories[1].subtotal + categories[2].subtotal;
      const interiorTotal = categories[3].subtotal;
      const costPerEqM2 = m.totalEqArea > 0 ? constructionSubtotal / m.totalEqArea : 0;

      // Notify app topbar pill
      this.onTotalChange({ grandTotal, constructionSubtotal, totalEqArea: m.totalEqArea });

      // Proportion bar segments
      const barHtml = categories
        .filter((c) => c.subtotal > 0)
        .map((c) => {
          const pct = grandTotal > 0 ? (c.subtotal / grandTotal) * 100 : 0;
          return `<div class="budget-bar-seg" style="width:${pct.toFixed(1)}%;background:${c.color}" title="${c.name}: ${fmtVND(c.subtotal)} (${pct.toFixed(1)}%)"></div>`;
        })
        .join("");

      const legendHtml = categories
        .map((c) => {
          const pct = grandTotal > 0 ? (c.subtotal / grandTotal) * 100 : 0;
          return `
            <span class="budget-legend-item">
              <i style="background:${c.color}"></i>
              ${c.roman}. ${c.name.split("(")[0].trim()}: <strong>${fmtMillion(c.subtotal)}</strong> (${pct.toFixed(0)}%)
            </span>`;
        })
        .join("");

      const pkgCardsHtml = Object.values(cfg.packages)
        .map((p) => {
          const active = p.id === this.packageId ? "active" : "";
          return `
            <button class="pkg-card ${active}" data-pkg="${p.id}">
              <div class="pkg-name">${p.name}</div>
              <div class="pkg-desc">${p.tagline}</div>
            </button>`;
        })
        .join("");

      const foundOptionsHtml = Object.entries(cfg.foundations)
        .map(([id, f]) => `<option value="${id}" ${id === this.foundationId ? "selected" : ""}>${f.label} (${Math.round(f.coeff * 100)}%)</option>`)
        .join("");

      const tablesHtml = categories
        .map((cat) => {
          const rows = cat.items
            .map((it) => {
              const rowClass = it.included ? "" : "row-excluded";
              const disabledAttr = cat.isInteriorGroup && !this.includeInterior ? "disabled" : "";
              return `
                <tr class="${rowClass}">
                  <td class="col-check">
                    <input type="checkbox" class="item-toggle" data-item-id="${it.id}" ${it.included ? "checked" : ""} ${disabledAttr} />
                  </td>
                  <td class="col-name">
                    <div class="item-title">${it.name}</div>
                    <div class="item-note">${it.note}</div>
                  </td>
                  <td class="col-num">${it.qty}</td>
                  <td class="col-unit">${it.unit}</td>
                  <td class="col-price">
                    <input type="number" class="price-input" data-price-id="${it.id}" step="50000" min="0" value="${it.unitPrice}" ${!it.included ? "disabled" : ""} />
                  </td>
                  <td class="col-total">${fmtVND(it.total)}</td>
                </tr>`;
            })
            .join("");

          return `
            <div class="budget-cat-card">
              <div class="budget-cat-head">
                <div>
                  <h3><span class="cat-badge" style="background:${cat.color}">${cat.roman}</span> ${cat.name}</h3>
                  <p>${cat.desc}</p>
                </div>
                <div class="cat-subtotal">${fmtVND(cat.subtotal)}</div>
              </div>
              <div class="budget-table-scroll">
                <table class="budget-table">
                  <thead>
                    <tr>
                      <th class="col-check">Chọn</th>
                      <th class="col-name">Hạng mục công việc</th>
                      <th class="col-num">KL</th>
                      <th class="col-unit">ĐVT</th>
                      <th class="col-price">Đơn giá (VNĐ) — Sửa trực tiếp</th>
                      <th class="col-total">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody>${rows}</tbody>
                </table>
              </div>
            </div>`;
        })
        .join("");

      this.container.innerHTML = `
        <div class="budget-page">
          <!-- KPI SUMMARY CARDS -->
          <div class="budget-kpi-grid">
            <div class="kpi-card kpi-primary">
              <span class="kpi-label">Tổng dự toán ${this.includeInterior ? "chìa khóa trao tay (gồm nội thất)" : "xây dựng & hoàn thiện"}</span>
              <strong class="kpi-value">${fmtVND(grandTotal)}</strong>
              <span class="kpi-sub">≈ ${fmtMillion(grandTotal)} • TP. Thanh Hóa (4 người ở)</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Phần Xây dựng + Hoàn thiện (I + II + III)</span>
              <strong class="kpi-value">${fmtVND(constructionSubtotal)}</strong>
              <span class="kpi-sub">Bình quân ~${fmtMillion(costPerEqM2)}/m² quy đổi</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Tổng diện tích quy đổi xây dựng</span>
              <strong class="kpi-value">${m.totalEqArea.toFixed(1)} m²</strong>
              <span class="kpi-sub">Tự động đồng bộ từ bản vẽ 2D &amp; 3D (Sàn ở: ${(m.f1IndoorArea + m.f2IndoorArea).toFixed(1)} m²)</span>
            </div>
            <div class="kpi-card">
              <span class="kpi-label">Phần Thô / Hoàn thiện / Nội thất</span>
              <strong class="kpi-value">${fmtMillion(roughTotal)} / ${fmtMillion(finishAndClimateTotal)}</strong>
              <span class="kpi-sub">Nội thất &amp; điện máy: ${this.includeInterior ? fmtMillion(interiorTotal) : "Đang tắt"}</span>
            </div>
          </div>

          <!-- CONTROLS BAR -->
          <div class="budget-controls-box">
            <div class="pkg-grid">${pkgCardsHtml}</div>
            <div class="budget-options-row">
              <div class="opt-group">
                <label for="budget-foundation">Phương án móng:</label>
                <select id="budget-foundation">${foundOptionsHtml}</select>
              </div>
              <label class="toggle-chip">
                <input type="checkbox" id="budget-toggle-interior" ${this.includeInterior ? "checked" : ""} />
                <span>Tính cả gói Nội thất &amp; Điện máy (Mục IV)</span>
              </label>
              <div class="opt-actions">
                <button class="btn btn-xs btn-outline" id="btn-budget-reset">↺ Đặt lại đơn giá</button>
                <button class="btn btn-xs btn-outline" id="btn-budget-csv">⬇ Xuất Excel (.csv)</button>
                <button class="btn btn-xs btn-accent" id="btn-budget-print">🖨 In bảng dự toán</button>
              </div>
            </div>
          </div>

          <!-- PROPORTION STACKED BAR -->
          <div class="budget-bar-card">
            <div class="budget-bar-title">Tỷ trọng chi phí theo hạng mục</div>
            <div class="budget-bar-track">${barHtml}</div>
            <div class="budget-bar-legend">${legendHtml}</div>
          </div>

          <!-- DETAILED TABLES -->
          <div class="budget-categories">
            ${tablesHtml}
          </div>

          <div class="budget-disclaimer">
            <strong>Lưu ý dự toán (TP. Thanh Hóa):</strong> Đơn giá tham khảo theo mặt bằng thị trường xây dựng nhà phố dân dụng tại TP. Thanh Hóa. Khi bạn thay đổi kích thước phòng trong mục <em>✎ Sửa dữ liệu chung</em>, diện tích sàn gỗ, gạch lát, mái và tổng dự toán sẽ tự động tính lại ngay lập tức. Bạn có thể bấm thẳng vào ô <strong>Đơn giá</strong> để nhập báo giá thực tế từ nhà thầu địa phương.
          </div>
        </div>
      `;

      this.bindEvents(m, categories, grandTotal);
    }

    bindEvents(metrics, categories, grandTotal) {
      // Package switcher
      this.container.querySelectorAll(".pkg-card").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.packageId = btn.dataset.pkg;
          this.customPrices = {}; // Reset overrides to apply new tier prices cleanly
          this.render();
        });
      });

      // Foundation selector
      const foundSel = this.container.querySelector("#budget-foundation");
      if (foundSel) {
        foundSel.addEventListener("change", (e) => {
          this.foundationId = e.target.value;
          this.render();
        });
      }

      // Include/exclude interior group
      const intToggle = this.container.querySelector("#budget-toggle-interior");
      if (intToggle) {
        intToggle.addEventListener("change", (e) => {
          this.includeInterior = e.target.checked;
          this.render();
        });
      }

      // Individual item checkboxes
      this.container.querySelectorAll(".item-toggle").forEach((cb) => {
        cb.addEventListener("change", (e) => {
          this.excludedItems[e.target.dataset.itemId] = !e.target.checked;
          this.render();
        });
      });

      // Inline unit price editing
      this.container.querySelectorAll(".price-input").forEach((inp) => {
        inp.addEventListener("change", (e) => {
          const val = Math.max(0, parseFloat(e.target.value) || 0);
          this.customPrices[e.target.dataset.priceId] = val;
          this.render();
        });
      });

      // Reset prices
      const btnReset = this.container.querySelector("#btn-budget-reset");
      if (btnReset) {
        btnReset.addEventListener("click", () => {
          this.customPrices = {};
          this.excludedItems = {};
          this.includeInterior = true;
          this.render();
        });
      }

      // Export CSV (UTF-8 BOM so Vietnamese opens cleanly in Microsoft Excel!)
      const btnCsv = this.container.querySelector("#btn-budget-csv");
      if (btnCsv) {
        btnCsv.addEventListener("click", () => {
          this.exportCsv(categories, grandTotal, metrics);
        });
      }

      // Print
      const btnPrint = this.container.querySelector("#btn-budget-print");
      if (btnPrint) {
        btnPrint.addEventListener("click", () => window.print());
      }
    }

    exportCsv(categories, grandTotal, m) {
      const esc = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const lines = [
        [esc(`BẢNG DỰ TOÁN CHI PHÍ CHI TIẾT - ${this.data.meta.projectName}`)],
        [esc(`Địa điểm: ${this.data.meta.location} | Hướng: ${this.data.meta.orientation} | Tổng DT quy đổi: ${m.totalEqArea.toFixed(1)} m2`)],
        [],
        ["Nhóm", "Hạng mục", "Khối lượng", "ĐVT", "Đơn giá (VNĐ)", "Thành tiền (VNĐ)", "Ghi chú"].map(esc).join(",")
      ];

      categories.forEach((cat) => {
        cat.items.forEach((it) => {
          if (!it.included) return;
          lines.push(
            [
              esc(`${cat.roman}. ${cat.name}`),
              esc(it.name),
              it.qty,
              esc(it.unit),
              it.unitPrice,
              Math.round(it.total),
              esc(it.note)
            ].join(",")
          );
        });
        lines.push(["", esc(`Cộng ${cat.roman}`), "", "", "", Math.round(cat.subtotal), ""].join(","));
      });

      lines.push([]);
      lines.push(["", esc("TỔNG CỘNG DỰ TOÁN"), "", "", "", Math.round(grandTotal), ""].join(","));

      const csvContent = "\uFEFF" + lines.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "du-toan-chi-phi-nha-5x20m-thanh-hoa.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  window.BudgetEstimator = BudgetEstimator;
})();
