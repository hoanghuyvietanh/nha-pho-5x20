/**
 * ============================================================================
 * FILE DỮ LIỆU TRUNG TÂM (SINGLE SOURCE OF TRUTH) - NHÀ PHỐ 5x20M (PHƯƠNG ÁN 1)
 * ============================================================================
 * Cả bản vẽ Mặt bằng 2D (SVG) và Mô hình 3D (Three.js) đều đọc trực tiếp từ
 * đối tượng `window.HOUSE_DATA` dưới đây.
 *
 * Hệ trục tọa độ (đơn vị: mét):
 *  - x: Chiều dài nhà từ Mặt tiền Tây Nam (x = 0) đến Hậu nhà Đông Bắc (x = 20.0)
 *  - z: Chiều rộng nhà từ Tường trái Tây Bắc (z = 0) đến Tường phải Đông Nam (z = 5.0)
 *  - y (trong 3D): Chiều cao tầng (Tầng 1: 0 -> 3.6m, Tầng 2: 3.6 -> 7.0m)
 *
 * Sửa bất kỳ thông số phòng, tường, cửa, nội thất nào tại đây -> CẢ 2D & 3D ĐỔI THEO!
 */

window.HOUSE_DATA = {
  meta: {
    projectName: "Nhà Phố 5×20m — Phương Án 1",
    subtitle: "2 Tầng • 4 Phòng Ngủ • Phong cách Ấm cúng Hiện đại",
    lotWidth: 5.0,          // Chiều rộng đất (trục z, đơn vị m)
    lotLength: 20.0,        // Chiều dài đất (trục x, đơn vị m)
    orientation: "Tây Nam", // Hướng mặt tiền (x = 0)
    orientationDeg: 225,    // Azimuth góc hướng mặt tiền (0=Bắc, 90=Đông, 180=Nam, 225=Tây Nam)
    location: "TP. Thanh Hóa",
    latitude: 19.81,        // Vĩ độ TP. Thanh Hóa (tính góc chiếu nắng thực tế)
    occupants: 4,
    style: "Ấm cúng hiện đại (Gỗ sồi, Kem ấm, Đá tự nhiên & Cây xanh)",
    wallThicknessOuter: 0.20,
    wallThicknessInner: 0.12,
    walkConfig: {
      eyeHeight: 1.6,      // Chiều cao tầm mắt chế độ đi bộ (m)
      playerRadius: 0.19,  // Bán kính va chạm gọn (0.38m) đi mượt qua mọi cửa WC & cầu thang, chống xuyên tường 100%
      moveSpeed: 3.1,      // Tốc độ đi bộ chuẩn (m/s)
      sprintSpeed: 4.8,    // Giữ Shift để đi nhanh (m/s)
      spawn: { x: 3.1, y: 0.0, z: 2.25, yaw: 0.0, pitch: -0.02 } // Đứng ở lối đi sân trước nhìn thẳng qua cửa mở vào phòng khách
    },
    // Lộ trình Tham quan tự động (tham chiếu trực tiếp roomId trong floors[])
    tourStops: [
      { roomId: "f1-yard",      duration: 3.4, caption: "Sân trước 5×5m để ô tô & 2 xe máy — sàn Tầng 2 đua che nắng chiều Tây Nam" },
      { roomId: "f1-living",    duration: 3.6, caption: "Phòng khách mở 18 m² liên thông giếng trời & bếp, đón sáng gián tiếp dịu mắt" },
      { roomId: "f1-atrium",    duration: 3.6, caption: "Giếng trời giữa 2,4×5m — vườn khô sỏi trắng, cây xanh & trục thoát khí nóng" },
      { roomId: "f1-kitchen",   duration: 3.4, caption: "Phòng bếp chữ L & bàn ăn 6 ghế ngập sáng tự nhiên từ giếng trời giữa" },
      { roomId: "f1-bed1",      duration: 3.2, caption: "Phòng ngủ 1 tầng trệt yên tĩnh 12,2 m², tách biệt lối đi nhờ hành lang riêng 1,2m" },
      { roomId: "f1-wc-lavabo", duration: 3.0, caption: "Cụm WC 3 ngăn tách biệt Tầng 1 (Lavabo ngoài • Phòng tắm • WC riêng)" },
      { roomId: "f2-balcony",   duration: 3.5, caption: "Ban công xanh & hệ lam gỗ chắn nắng Tây Nam đặc thù khí hậu TP. Thanh Hóa" },
      { roomId: "f2-master",    duration: 3.8, caption: "Phòng ngủ Master ấm cúng nhìn ra ban công xanh, có khu tủ áo & WC khép kín" },
      { roomId: "f2-altar",     duration: 3.2, caption: "Phòng thờ độc lập trang nghiêm, vách lam gỗ thoáng lấy sáng từ giếng trời" },
      { roomId: "f2-bed3",      duration: 3.2, caption: "Phòng ngủ 3 có cửa sổ mở trực tiếp ra giếng trời giữa đón sáng & gió mát" },
      { roomId: "f2-bed4",      duration: 3.2, caption: "Phòng ngủ 4 thoáng sáng, nối liền hành lang 1,2m tới cụm WC 3 ngăn & sân phơi" },
      { roomId: "f2-laundry",   duration: 3.4, caption: "Sân phơi đồ độc lập 8,5 m² phía Đông Bắc, thông thoáng & đón gió đối lưu" }
    ],
    climateNotes: [
      "Mặt tiền hướng Tây Nam (225°) tại TP. Thanh Hóa đón nắng chiều gắt & gió Lào mùa hè → Bố trí sàn tầng 2 đua ra che mát sân ô tô + hệ lam gỗ chắn nắng & ban công cây xanh.",
      "Giếng trời giữa nhà (2.4 × 5.0m) thông tầng với mái kính có khe thoát khí nóng (hiệu ứng ống khói) kéo sáng tự nhiên xuống phòng khách, bếp, phòng thờ và PN 3.",
      "Hành lang riêng 1.2m chạy dọc không xuyên phòng ngủ đóng vai trò trục đối lưu gió tự nhiên từ sân trước xuyên qua giếng trời ra cụm ô thoáng & sân phơi phía Đông Bắc.",
      "Cụm WC 3 ngăn tách biệt (Lavabo ngoài – Phòng tắm – Phòng WC) cùng trục hộp kỹ thuật tầng 1–2, tối ưu sinh hoạt cho gia đình 4 người."
    ]
  },

  palette: {
    wall: "#f5efe6",          // Tường kem ấm
    wallExterior: "#ebe2d4",  // Tường ngoại thất be sáng
    oakFloor: "#c59663",      // Sàn gỗ sồi ấm
    oakDark: "#8c5c34",       // Gỗ óc chó / gỗ sồi đậm (tủ, lam, cầu thang)
    stoneYard: "#c9c4bc",     // Đá lát sân ô tô
    tileWet: "#dedad2",       // Gạch lát WC & sân phơi
    woodDeck: "#a67547",      // Sàn gỗ nhựa ban công
    pebble: "#e4e0d8",        // Sỏi trắng giếng trời
    greenery: "#4f7c48",      // Cây xanh nhiệt đới
    accentWarm: "#d68c45",    // Điểm nhấn gỗ ấm
    glass: "#9bd0e2"          // Kính cường lực
  },

  // Bộ tùy chọn đổi màu sơn tường & vật liệu sàn (Bước 4 - đồng bộ 2D & 3D)
  materialPresets: {
    activePaint: "cream-warm",
    activeFloor: "oak-warm",
    paints: [
      { id: "cream-warm",  name: "Kem ấm",       wall: "#f5efe6", ext: "#eae0d0" },
      { id: "white-clean", name: "Trắng sứ",     wall: "#f6f7f9", ext: "#e7ebf0" },
      { id: "sand-beige",  name: "Be cát ấm",    wall: "#eee0ca", ext: "#e0cdb1" },
      { id: "sage-soft",   name: "Xanh xô thơm", wall: "#e5ece2", ext: "#d4dfd0" },
      { id: "warm-gray",   name: "Xám ghi nhẹ",  wall: "#e6e4e1", ext: "#d5d3cf" }
    ],
    floors: [
      { id: "oak-warm",    name: "Gỗ sồi ấm",      kind: "wood", color: "#c99a68", grain: "#8f5d32", color2d: "#f4e6d2" },
      { id: "walnut-dark", name: "Gỗ óc chó trầm", kind: "wood", color: "#8a5c3a", grain: "#59371e", color2d: "#e7d2bc" },
      { id: "ash-light",   name: "Gỗ tần bì sáng", kind: "wood", color: "#dfc49e", grain: "#b59164", color2d: "#f7eee0" },
      { id: "porcelain",   name: "Gạch kem bóng",  kind: "tile", color: "#ede6da", grain: "#cfc6b6", color2d: "#f5f1e8" },
      { id: "stone-gray",  name: "Gạch đá xám",    kind: "tile", color: "#cfd1d3", grain: "#a7aaad", color2d: "#e8eaec" }
    ]
  },

  floors: [
    // =========================================================================
    // TẦNG 1 (TRỆT)
    // =========================================================================
    {
      id: "floor-1",
      level: 1,
      name: "Tầng 1 (Trệt)",
      shortName: "Tầng 1",
      elevation: 0.0,
      height: 3.6,
      slab: { x: 0.0, z: 0.0, w: 20.0, d: 5.0 },
      skylightVoid: null, // Sàn trệt liền khối, vườn khô ở dưới giếng trời

      // Chuỗi kích thước kiến trúc chạy dọc trục X (tổng 20.0m)
      dimSegmentsX: [
        { from: 0.0, to: 5.0, label: "5.0m" },
        { from: 5.0, to: 8.6, label: "3.6m" },
        { from: 8.6, to: 11.0, label: "2.4m" },
        { from: 11.0, to: 14.6, label: "3.6m" },
        { from: 14.6, to: 17.8, label: "3.2m" },
        { from: 17.8, to: 20.0, label: "2.2m" }
      ],

      rooms: [
        {
          id: "f1-yard",
          name: "Sân trước để ô tô",
          shortName: "SÂN Ô TÔ",
          type: "yard",
          x: 0.0, z: 0.0, w: 5.0, d: 5.0,
          floorType: "stone",
          color2d: "#e5e1d8",
          isOutdoor: true,
          lightVentNote: "Tầng 2 đua che 3.6m phía trên giúp che nắng chiều Tây Nam trực tiếp cho ô tô & phòng khách, vẫn để thoáng 1.4m đón nắng cho bồn cây.",
          details: "Đỗ vừa 1 ô tô 5-7 chỗ + 2 xe máy + bồn cây xanh làm mát mặt tiền."
        },
        {
          id: "f1-living",
          name: "Phòng khách",
          shortName: "PHÒNG KHÁCH",
          type: "living",
          x: 5.0, z: 0.0, w: 3.6, d: 5.0,
          floorType: "oak",
          color2d: "#f4e6d2",
          lightVentNote: "Cửa kính lùa 4 cánh rộng 4.0m mở ra sân trước có mái che sâu, lấy sáng gián tiếp dịu mắt và đón gió vào giếng trời.",
          details: "Không gian mở liên thông cầu thang & bếp, sofa chữ L kem ấm, kệ TV gỗ sồi."
        },
        {
          id: "f1-atrium",
          name: "Cầu thang & Giếng trời",
          shortName: "GIẾNG TRỜI",
          type: "atrium",
          x: 8.6, z: 0.0, w: 2.4, d: 5.0,
          floorType: "oak",
          color2d: "#e4edd9",
          hasDryGarden: { x: 9.25, z: 1.0, w: 1.1, d: 2.5 },
          lightVentNote: "Trái tim thông gió toàn nhà: ô thông tầng kết nối trực tiếp lên mái kính có khe thoát khí nóng, tạo đối lưu tự nhiên cả 4 mùa.",
          details: "Cầu thang chữ U mặt bậc gỗ sồi, lan can kính, bên dưới là tiểu cảnh vườn khô sỏi trắng & cây xanh."
        },
        {
          id: "f1-kitchen",
          name: "Phòng bếp & ăn",
          shortName: "BẾP & ĂN",
          type: "kitchen",
          x: 11.0, z: 0.0, w: 3.6, d: 5.0,
          floorType: "oak",
          color2d: "#f5ead9",
          lightVentNote: "Mở hoàn toàn về phía giếng trời giữa giúp bàn ăn luôn ngập tràn ánh sáng tự nhiên và thoát mùi bếp nhanh theo trục thông tầng.",
          details: "Tủ bếp chữ L gỗ sồi phối cánh kem, bàn ăn 6 ghế cho gia đình 4 người và khách."
        },
        {
          id: "f1-bed1",
          name: "Phòng ngủ 1",
          shortName: "PHÒNG NGỦ 1",
          type: "bedroom",
          x: 14.6, z: 0.0, w: 3.2, d: 3.8,
          floorType: "oak",
          color2d: "#f2e1cb",
          lightVentNote: "Có ô cửa chớp lấy gió trên cao phía bếp và phía khu thoáng sau giúp lưu thông không khí liên tục mà vẫn đảm bảo riêng tư.",
          details: "Phòng ngủ tầng trệt yên tĩnh (cho ông bà/khách hoặc làm phòng đa năng), không bị lối đi xuyên qua."
        },
        {
          id: "f1-corridor",
          name: "Hành lang riêng T1",
          shortName: "HÀNH LANG 1.2m",
          type: "corridor",
          x: 14.6, z: 3.8, w: 3.2, d: 1.2,
          floorType: "oak",
          color2d: "#efe4d4",
          lightVentNote: "Hành lang rộng 1.2m chạy thẳng từ khu bếp tới cụm WC thoáng sau, tạo luồng hút gió xuyên nhà.",
          details: "Lối đi độc lập hoàn toàn với Phòng ngủ 1."
        },
        {
          id: "f1-wc-lavabo",
          name: "Lavabo ngoài T1",
          shortName: "LAVABO",
          type: "wc",
          x: 17.8, z: 0.0, w: 1.1, d: 5.0,
          floorType: "tile",
          color2d: "#e5eaeb",
          lightVentNote: "Khu rửa tay tách riêng khô ráo, nối thẳng ra hành lang 1.2m và cửa thoáng sau.",
          details: "Bồn rửa lavabo + gương lớn bên ngoài, thuận tiện rửa tay khi dùng bếp hoặc sử dụng song song với WC/tắm."
        },
        {
          id: "f1-wc-bath",
          name: "Phòng tắm riêng T1",
          shortName: "TẮM RIÊNG",
          type: "wc",
          x: 18.9, z: 0.0, w: 1.1, d: 2.6,
          floorType: "tile",
          color2d: "#dce7eb",
          lightVentNote: "Cửa chớp thông gió trực tiếp ra mặt hậu Đông Bắc giúp phòng tắm luôn khô ráo, không ẩm mốc.",
          details: "Khu tắm đứng độc lập có vách ngăn sạch sẽ."
        },
        {
          id: "f1-wc-toilet",
          name: "Phòng WC riêng T1",
          shortName: "WC RIÊNG",
          type: "wc",
          x: 18.9, z: 2.6, w: 1.1, d: 2.4,
          floorType: "tile",
          color2d: "#d9e3e8",
          lightVentNote: "Cửa chớp thoát khí tự nhiên ở tường hậu Đông Bắc kết hợp quạt hút mùi.",
          details: "Ngăn vệ sinh độc lập, giải quyết cảnh chờ đợi vào giờ cao điểm sáng."
        }
      ],

      // Danh sách tường (x1, z1 -> x2, z2) + cửa/cửa sổ nằm trực tiếp trên tường
      walls: [
        // Hàng rào & cổng sân trước (cao 2.0m)
        { x1: 0.0, z1: 0.0, x2: 5.0, z2: 0.0, height: 2.0, thickness: 0.16, exterior: true },
        { x1: 0.0, z1: 5.0, x2: 5.0, z2: 5.0, height: 2.0, thickness: 0.16, exterior: true },
        {
          x1: 0.0, z1: 0.0, x2: 0.0, z2: 5.0, height: 2.1, thickness: 0.18, exterior: true, isGateWall: true,
          openings: [
            { type: "gate", offset: 1.7, length: 3.1, sill: 0.0, height: 2.05, label: "Cổng ô tô" },
            { type: "gate-small", offset: 0.3, length: 1.0, sill: 0.0, height: 2.05 }
          ]
        },

        // Tường bao khối nhà chính (x: 5.0 -> 20.0)
        { x1: 5.0, z1: 0.0, x2: 20.0, z2: 0.0, thickness: 0.20, exterior: true },
        { x1: 5.0, z1: 5.0, x2: 20.0, z2: 5.0, thickness: 0.20, exterior: true },

        // Mặt tiền tầng 1 (x = 5.0) - cửa lùa kính 4 cánh lớn
        {
          x1: 5.0, z1: 0.0, x2: 5.0, z2: 5.0, thickness: 0.20, exterior: true,
          openings: [
            { type: "sliding-door", offset: 0.55, length: 3.9, sill: 0.0, height: 2.85, label: "Cửa kính 4 cánh" }
          ]
        },

        // Tường hậu Đông Bắc (x = 20.0) - cửa chớp thoáng cao cho WC & Tắm
        {
          x1: 20.0, z1: 0.0, x2: 20.0, z2: 5.0, thickness: 0.20, exterior: true,
          openings: [
            { type: "louver-window", offset: 0.45, length: 1.7, sill: 1.85, height: 0.95 },
            { type: "louver-window", offset: 2.95, length: 1.6, sill: 1.85, height: 0.95 }
          ]
        },

        // Vách ngăn Phòng ngủ 1 (x: 14.6..17.8, z: 0..3.8)
        {
          x1: 14.6, z1: 0.0, x2: 14.6, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "louver-window", offset: 0.8, length: 1.8, sill: 2.35, height: 0.65 }
          ]
        },
        {
          x1: 14.6, z1: 3.8, x2: 17.8, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "door", offset: 0.45, length: 0.9, sill: 0.0, height: 2.2, swing: -1 }
          ]
        },
        {
          x1: 17.8, z1: 0.0, x2: 17.8, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "louver-window", offset: 0.6, length: 1.5, sill: 2.35, height: 0.65 }
          ]
        },

        // Vách ngăn Cụm WC 3 ngăn Tầng 1
        {
          x1: 18.9, z1: 0.0, x2: 18.9, z2: 5.0, thickness: 0.12,
          openings: [
            { type: "door", offset: 1.55, length: 0.78, sill: 0.0, height: 2.15, swing: 1 },
            { type: "door", offset: 2.9, length: 0.78, sill: 0.0, height: 2.15, swing: 1 }
          ]
        },
        { x1: 18.9, z1: 2.6, x2: 20.0, z2: 2.6, thickness: 0.12 }
      ],

      // Cầu thang chữ U quanh giếng trời giữa
      staircase: {
        x: 8.6, z: 0.15, w: 2.4, d: 4.7,
        well: { x: 9.25, z: 1.0, w: 1.1, d: 2.5 },
        steps: 21,
        riseTo: 3.6
      },

      // Nội thất chung cho cả 2D (ký hiệu kiến trúc) & 3D (mô hình chi tiết)
      furniture: [
        // Sân ô tô (chừa lối đi rộng 1.2m giữa xe máy và ô tô đi thẳng vào cửa chính)
        { type: "car", x: 0.45, z: 2.85, w: 3.95, d: 1.85, roomId: "f1-yard", label: "Ô tô" },
        { type: "motorbike", x: 3.05, z: 0.25, w: 1.6, d: 0.6, roomId: "f1-yard" },
        { type: "motorbike", x: 3.05, z: 0.95, w: 1.6, d: 0.6, roomId: "f1-yard" },
        { type: "planter", x: 0.25, z: 0.2, w: 2.4, d: 1.05, roomId: "f1-yard" },

        // Phòng khách
        { type: "rug", x: 5.55, z: 0.45, w: 2.5, d: 2.9, roomId: "f1-living" },
        { type: "sofa-l", x: 5.35, z: 0.25, w: 2.6, d: 1.9, roomId: "f1-living" },
        { type: "coffee-table", x: 6.1, z: 1.55, w: 1.2, d: 0.7, roomId: "f1-living" },
        { type: "armchair", x: 7.45, z: 2.5, w: 0.85, d: 0.85, roomId: "f1-living" },
        { type: "tv-console", x: 5.6, z: 4.38, w: 2.4, d: 0.45, roomId: "f1-living" },
        { type: "plant", x: 5.2, z: 4.3, w: 0.45, d: 0.45, roomId: "f1-living" },

        // Giếng trời giữa - cây xanh tiểu cảnh
        { type: "atrium-tree", x: 9.5, z: 1.85, w: 0.7, d: 0.7, roomId: "f1-atrium" },

        // Bếp & ăn
        { type: "kitchen-l", x: 11.1, z: 0.15, w: 3.35, d: 2.15, roomId: "f1-kitchen" },
        { type: "fridge", x: 13.75, z: 0.2, w: 0.7, d: 0.7, roomId: "f1-kitchen" },
        { type: "dining-table", x: 12.15, z: 2.55, w: 1.75, d: 1.05, roomId: "f1-kitchen" },

        // Phòng ngủ 1 (bố cục gọn thoáng, mở cửa tự do)
        { type: "wardrobe", x: 14.74, z: 0.18, w: 0.55, d: 1.85, roomId: "f1-bed1" },
        { type: "bed", x: 15.72, z: 0.18, w: 1.65, d: 2.0, orientation: "top", roomId: "f1-bed1" },
        { type: "desk", x: 16.98, z: 2.55, w: 0.68, d: 1.05, roomId: "f1-bed1" },

        // Cụm WC 3 ngăn T1 (lavabo lệch lên trên để thoáng cửa 2 phòng tắm/WC)
        { type: "lavabo", x: 17.88, z: 0.35, w: 0.44, d: 1.1, orientation: "right", roomId: "f1-wc-lavabo" },
        { type: "shower", x: 19.05, z: 0.2, w: 0.85, d: 0.9, roomId: "f1-wc-bath" },
        { type: "toilet", x: 19.3, z: 3.9, w: 0.55, d: 0.7, orientation: "left", roomId: "f1-wc-toilet" }
      ],

      // Người tỷ lệ thực cao 1,65 m (gia đình 4 người - Tầng 1: 2 người)
      people: [
        { x: 6.75, z: 3.05, height: 1.65, rotation: -1.15, shirt: "#b86b43", pants: "#3e4652", hair: "#2b231d", label: "Thành viên 1 (1,65m)" },
        { x: 12.2, z: 1.35, height: 1.65, rotation: -1.65, shirt: "#567564", pants: "#d4c3aa", hair: "#261f1a", label: "Thành viên 2 (1,65m)" }
      ],

      // Luồng gió tự nhiên (hiển thị trên cả 2D và 3D)
      airflowPaths: [
        {
          label: "Gió mặt tiền → Giếng trời",
          points: [[0.5, 3.2], [5.2, 2.5], [9.6, 2.2]],
          riseAtEnd: true
        },
        {
          label: "Đối lưu xuyên hành lang 1.2m → Hậu nhà",
          points: [[9.8, 3.9], [14.8, 4.4], [18.3, 4.4], [19.8, 3.4]],
          riseAtEnd: false
        }
      ]
    },

    // =========================================================================
    // TẦNG 2 (LẦU 1)
    // =========================================================================
    {
      id: "floor-2",
      level: 2,
      name: "Tầng 2 (Lầu 1)",
      shortName: "Tầng 2",
      elevation: 3.6,
      height: 3.4,
      slab: { x: 1.4, z: 0.0, w: 18.6, d: 5.0 },
      // Ô khoét thực sự trên sàn Tầng 2 để ánh sáng giếng trời rọi thẳng xuống Tầng 1!
      skylightVoid: { x: 9.25, z: 1.0, w: 1.1, d: 2.5 },

      // Chuỗi kích thước kiến trúc dọc trục X (tổng 20.0m, khớp trục cầu thang 8.6-11.0m)
      dimSegmentsX: [
        { from: 0.0, to: 1.4, label: "1.4m" },
        { from: 1.4, to: 2.6, label: "1.2m" },
        { from: 2.6, to: 6.4, label: "3.8m" },
        { from: 6.4, to: 8.6, label: "2.2m" },
        { from: 8.6, to: 11.0, label: "2.4m" },
        { from: 11.0, to: 13.7, label: "2.7m" },
        { from: 13.7, to: 16.4, label: "2.7m" },
        { from: 16.4, to: 18.3, label: "1.9m" },
        { from: 18.3, to: 20.0, label: "1.7m" }
      ],

      // Hệ lam gỗ chắn nắng hướng Tây Nam tại ban công Tầng 2
      sunLouvers: [
        { x: 1.46, zStart: 0.2, zEnd: 2.05, slats: 11, depth: 0.16, slatWidth: 0.055 }
      ],

      rooms: [
        {
          id: "f2-void",
          name: "Khoảng thoáng sân ô tô",
          shortName: "KHOẢNG KHÔNG",
          type: "void",
          x: 0.0, z: 0.0, w: 1.4, d: 5.0,
          floorType: "void",
          color2d: "#f8f6f2",
          isVoid: true,
          lightVentNote: "Khoảng mở đón nắng cho bồn cây sân trước và giúp khí nóng mặt tiền thoát nhanh lên trên.",
          details: "Khoảng thông tầng phía trên mũi sân ô tô."
        },
        {
          id: "f2-balcony",
          name: "Ban công xanh & Lam chắn nắng",
          shortName: "BAN CÔNG",
          type: "balcony",
          x: 1.4, z: 0.0, w: 1.2, d: 5.0,
          floorType: "wood-deck",
          color2d: "#e4ebd8",
          isOutdoor: true,
          lightVentNote: "Vùng đệm chống nóng hướng Tây Nam: kết hợp hệ lam gỗ đứng chắn nắng chiều gắt Thanh Hóa và bồn cây xanh hạ nhiệt.",
          details: "Sàn gỗ nhựa ngoài trời, lan can kính, bồn cây xanh và lam gỗ chắn nắng Tây Nam."
        },
        {
          id: "f2-master",
          name: "Phòng ngủ Master",
          shortName: "PN MASTER",
          type: "bedroom",
          x: 2.6, z: 0.0, w: 2.6, d: 5.0,
          floorType: "oak",
          color2d: "#f3dfc6",
          lightVentNote: "Cửa lùa kính lớn mở ra ban công xanh, được bảo vệ bởi lam gỗ chắn nắng Tây Nam nên sáng thoáng mà không bị hầm nóng.",
          details: "Phòng ngủ chính của bố mẹ (liền mạch khu thay đồ 2.64m² tạo thành suite 15.6m² + WC khép kín)."
        },
        {
          id: "f2-master-foyer",
          name: "Khu tủ áo Master",
          shortName: "TỦ ÁO",
          type: "bedroom",
          x: 5.2, z: 2.8, w: 1.2, d: 2.2,
          floorType: "oak",
          color2d: "#f3dfc6",
          lightVentNote: "Khu đệm kết nối phòng ngủ Master, tủ quần áo âm tường và cửa vào hành lang.",
          details: "Hệ tủ áo âm tường kịch trần gỗ sồi ấm."
        },
        {
          id: "f2-wc2",
          name: "WC 2 (Khép kín)",
          shortName: "WC MASTER",
          type: "wc",
          x: 5.2, z: 0.0, w: 1.2, d: 2.8,
          floorType: "tile",
          color2d: "#dce7eb",
          lightVentNote: "Bố trí quạt hút & ống thông gió lên mái, giữ cho phòng ngủ Master hoàn toàn khô thoáng.",
          details: "WC riêng khép kín trong Phòng ngủ Master (lavabo, bồn cầu, vách kính tắm đứng)."
        },
        {
          id: "f2-altar",
          name: "Phòng thờ độc lập",
          shortName: "PHÒNG THỜ",
          type: "altar",
          x: 6.4, z: 0.0, w: 2.2, d: 3.8,
          floorType: "oak",
          color2d: "#f5e3c6",
          lightVentNote: "Ngăn cách bằng hệ vách lam gỗ thoáng về phía giếng trời giữa giúp gian thờ trang nghiêm nhưng vẫn sáng dịu tự nhiên.",
          details: "Không gian thờ cúng độc lập, ấm cúng bằng gỗ tự nhiên, tách biệt lối đi hành lang."
        },
        {
          id: "f2-corridor-front",
          name: "Hành lang trước T2",
          shortName: "HL TRƯỚC",
          type: "corridor",
          x: 6.4, z: 3.8, w: 2.2, d: 1.2,
          floorType: "oak",
          color2d: "#efe4d4",
          lightVentNote: "Hành lang thoáng lấy sáng trực tiếp từ giếng trời giữa.",
          details: "Hành lang rộng 1.2m nối cầu thang vào Phòng thờ và Phòng ngủ Master."
        },
        {
          id: "f2-atrium",
          name: "Cầu thang & Thông tầng",
          shortName: "GIẾNG TRỜI",
          type: "atrium",
          x: 8.6, z: 0.0, w: 2.4, d: 5.0,
          floorType: "oak",
          color2d: "#e4edd9",
          lightVentNote: "Thông tầng mở hoàn toàn lên mái kính lấy sáng và khe thoát khí nóng — trái tim ánh sáng của tầng 2.",
          details: "Lan can kính bao quanh ô giếng trời, khớp 100% trục cầu thang tầng 1."
        },
        {
          id: "f2-bed3",
          name: "Phòng ngủ 3",
          shortName: "PHÒNG NGỦ 3",
          type: "bedroom",
          x: 11.0, z: 0.0, w: 2.7, d: 3.8,
          floorType: "oak",
          color2d: "#f2e1cb",
          lightVentNote: "Cửa sổ lớn mở trực tiếp ra giếng trời giữa nhà, đón ánh sáng tự nhiên ban ngày và luồng khí mát đối lưu.",
          details: "Phòng ngủ con 1 (giường 1.4m, bàn học, tủ áo)."
        },
        {
          id: "f2-bed4",
          name: "Phòng ngủ 4",
          shortName: "PHÒNG NGỦ 4",
          type: "bedroom",
          x: 13.7, z: 0.0, w: 2.7, d: 3.8,
          floorType: "oak",
          color2d: "#f2e1cb",
          lightVentNote: "Cửa thoáng trên cao kết nối về phía khu lavabo & sân phơi Đông Bắc giúp đối lưu gió liên tục.",
          details: "Phòng ngủ con 2 (giường 1.4m, bàn học, tủ áo)."
        },
        {
          id: "f2-corridor-back",
          name: "Hành lang sau T2",
          shortName: "HÀNH LANG SAU 1.2m",
          type: "corridor",
          x: 11.0, z: 3.8, w: 5.4, d: 1.2,
          floorType: "oak",
          color2d: "#efe4d4",
          lightVentNote: "Trục thông gió thẳng nối từ giếng trời giữa ra thẳng sân phơi thoáng phía sau.",
          details: "Hành lang riêng 1.2m đi vào PN 3, PN 4, Cụm WC và Sân phơi."
        },
        {
          id: "f2-wc3-bath",
          name: "Phòng tắm riêng T2",
          shortName: "TẮM RIÊNG",
          type: "wc",
          x: 16.4, z: 0.0, w: 1.0, d: 2.2,
          floorType: "tile",
          color2d: "#dce7eb",
          lightVentNote: "Thông gió cơ khí kết hợp ô thoáng lấy sáng lên mái.",
          details: "Phòng tắm tách biệt hoàn toàn với phòng WC cho 2 phòng ngủ con."
        },
        {
          id: "f2-wc3-toilet",
          name: "Phòng WC riêng T2",
          shortName: "WC RIÊNG",
          type: "wc",
          x: 17.4, z: 0.0, w: 0.9, d: 2.2,
          floorType: "tile",
          color2d: "#d9e3e8",
          lightVentNote: "Cửa chớp thông gió trực tiếp ra sân phơi thoáng ngoài trời.",
          details: "Phòng WC riêng biệt, nằm thẳng trục hộp kỹ thuật tầng 1."
        },
        {
          id: "f2-wc3-lavabo",
          name: "Lavabo ngoài T2",
          shortName: "LAVABO",
          type: "wc",
          x: 16.4, z: 2.2, w: 1.9, d: 2.8,
          floorType: "tile",
          color2d: "#e5eaeb",
          lightVentNote: "Nhận ánh sáng & gió trực tiếp qua cửa kính mở ra sân phơi.",
          details: "Khu bồn rửa chung bên ngoài + lối ra sân phơi rộng rãi."
        },
        {
          id: "f2-laundry",
          name: "Sân phơi đồ độc lập",
          shortName: "SÂN PHƠI",
          type: "laundry",
          x: 18.3, z: 0.0, w: 1.7, d: 5.0,
          floorType: "tile",
          color2d: "#e6ece4",
          isOutdoor: true,
          lightVentNote: "Không gian bán ngoài trời có mái lấy sáng & lam sắt thoáng hướng Đông Bắc, giúp phơi đồ nhanh khô và hút gió mát vào nhà.",
          details: "Khu máy giặt, kệ đồ, giàn phơi thông minh rộng 8.5 m² tách biệt hoàn toàn với khu ở."
        }
      ],

      walls: [
        // Tường biên 2 bên tầng 2 (từ ban công x = 1.4 tới hậu x = 20.0)
        { x1: 1.4, z1: 0.0, x2: 20.0, z2: 0.0, thickness: 0.20, exterior: true },
        { x1: 1.4, z1: 5.0, x2: 20.0, z2: 5.0, thickness: 0.20, exterior: true },

        // Lan can kính ban công trước (x = 1.4)
        { x1: 1.4, z1: 0.0, x2: 1.4, z2: 5.0, height: 1.05, thickness: 0.08, isGlassRailing: true },

        // Mặt tiền kính Phòng ngủ Master (x = 2.6)
        {
          x1: 2.6, z1: 0.0, x2: 2.6, z2: 5.0, thickness: 0.20, exterior: true,
          openings: [
            { type: "window", offset: 0.35, length: 1.45, sill: 0.45, height: 2.25 },
            { type: "sliding-door", offset: 2.1, length: 2.55, sill: 0.0, height: 2.7 }
          ]
        },

        // WC 2 Khép kín trong Master (x: 5.2..6.4, z: 0..2.8)
        {
          x1: 5.2, z1: 0.0, x2: 5.2, z2: 2.8, thickness: 0.12,
          openings: [
            { type: "door", offset: 1.85, length: 0.78, sill: 0.0, height: 2.15, swing: 1 }
          ]
        },
        { x1: 5.2, z1: 2.8, x2: 6.4, z2: 2.8, thickness: 0.12 },

        // Tường ngăn Master & Phòng thờ / Hành lang trước (x = 6.4)
        {
          x1: 6.4, z1: 0.0, x2: 6.4, z2: 5.0, thickness: 0.12,
          openings: [
            { type: "door", offset: 3.95, length: 0.9, sill: 0.0, height: 2.2, swing: -1 }
          ]
        },

        // Phòng thờ độc lập (x: 6.4..8.6, z: 0..3.8)
        {
          x1: 6.4, z1: 3.8, x2: 8.6, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "arch", offset: 0.45, length: 1.3, sill: 0.0, height: 2.4 }
          ]
        },
        // Vách lam gỗ thoáng giữa Phòng thờ & Giếng trời (x = 8.6)
        { x1: 8.6, z1: 0.0, x2: 8.6, z2: 3.8, thickness: 0.10, isWoodScreen: true },

        // Phòng ngủ 3 (x: 11.0..13.7, z: 0..3.8) - cửa sổ mở ra Giếng trời giữa!
        {
          x1: 11.0, z1: 0.0, x2: 11.0, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "window", offset: 1.0, length: 1.8, sill: 0.95, height: 1.55, label: "Cửa sổ giếng trời" }
          ]
        },
        {
          x1: 11.0, z1: 3.8, x2: 13.7, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "door", offset: 0.88, length: 0.88, sill: 0.0, height: 2.2, swing: -1 }
          ]
        },
        { x1: 13.7, z1: 0.0, x2: 13.7, z2: 3.8, thickness: 0.12 },

        // Phòng ngủ 4 (x: 13.7..16.4, z: 0..3.8)
        {
          x1: 13.7, z1: 3.8, x2: 16.4, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "door", offset: 0.88, length: 0.88, sill: 0.0, height: 2.2, swing: -1 }
          ]
        },
        {
          x1: 16.4, z1: 0.0, x2: 16.4, z2: 3.8, thickness: 0.12,
          openings: [
            { type: "louver-window", offset: 2.35, length: 1.2, sill: 2.15, height: 0.7 }
          ]
        },

        // Cụm WC 3 ngăn T2 (Tắm: 16.4..17.4, WC: 17.4..18.3, z: 0..2.2)
        { x1: 17.4, z1: 0.0, x2: 17.4, z2: 2.2, thickness: 0.12 },
        {
          x1: 16.4, z1: 2.2, x2: 18.3, z2: 2.2, thickness: 0.12,
          openings: [
            { type: "door", offset: 0.14, length: 0.72, sill: 0.0, height: 2.15, swing: -1 },
            { type: "door", offset: 1.08, length: 0.70, sill: 0.0, height: 2.15, swing: -1 }
          ]
        },

        // Tường ngăn với Sân phơi (x = 18.3)
        {
          x1: 18.3, z1: 0.0, x2: 18.3, z2: 5.0, thickness: 0.16, exterior: true,
          openings: [
            { type: "louver-window", offset: 0.4, length: 1.3, sill: 1.75, height: 0.9 },
            { type: "sliding-door", offset: 3.45, length: 1.25, sill: 0.0, height: 2.35, label: "Cửa ra sân phơi" }
          ]
        },

        // Tường hậu Sân phơi (x = 20.0) - tường lửng + lam sắt bảo vệ thông gió
        { x1: 20.0, z1: 0.0, x2: 20.0, z2: 5.0, height: 1.2, thickness: 0.16, exterior: true, isAirScreenWall: true }
      ],

      furniture: [
        // Ban công xanh (gọn bồn cây để chừa lối đi bộ rộng rãi ra ban công)
        { type: "planter", x: 1.52, z: 2.2, w: 0.36, d: 2.55, roomId: "f2-balcony" },
        { type: "plant", x: 1.65, z: 0.35, w: 0.5, d: 0.5, roomId: "f2-balcony" },

        // Phòng ngủ Master (lùi giường 15cm sang trái để lối vào cửa WC 2 rộng thoáng 0.6m)
        { type: "bed", x: 2.78, z: 0.25, w: 1.82, d: 2.08, orientation: "top", roomId: "f2-master" },
        { type: "rug", x: 2.8, z: 1.55, w: 2.2, d: 1.8, roomId: "f2-master" },
        { type: "tv-console", x: 3.0, z: 4.42, w: 1.8, d: 0.42, roomId: "f2-master" },
        { type: "wardrobe", x: 5.26, z: 2.88, w: 1.04, d: 0.52, roomId: "f2-master-foyer" },

        // WC 2 Khép kín
        { type: "shower", x: 5.32, z: 0.12, w: 0.95, d: 0.95, roomId: "f2-wc2" },
        { type: "toilet", x: 5.75, z: 1.2, w: 0.55, d: 0.65, orientation: "left", roomId: "f2-wc2" },
        { type: "lavabo", x: 5.82, z: 2.05, w: 0.45, d: 0.65, orientation: "left", roomId: "f2-wc2" },

        // Phòng thờ độc lập
        { type: "altar", x: 6.75, z: 0.22, w: 1.5, d: 0.72, roomId: "f2-altar" },
        { type: "rug", x: 6.9, z: 1.2, w: 1.2, d: 1.2, roomId: "f2-altar" },

        // Phòng ngủ 3 (cửa nằm giữa tủ áo & bàn học - lối vào thông thoáng 1.25m)
        { type: "bed", x: 11.45, z: 0.22, w: 1.55, d: 2.0, orientation: "top", roomId: "f2-bed3" },
        { type: "wardrobe", x: 11.15, z: 2.30, w: 0.52, d: 1.08, roomId: "f2-bed3" },
        { type: "desk", x: 12.98, z: 2.45, w: 0.58, d: 1.12, roomId: "f2-bed3" },

        // Phòng ngủ 4 (cửa nằm giữa tủ áo & bàn học - lối vào thông thoáng 1.25m)
        { type: "bed", x: 14.15, z: 0.22, w: 1.55, d: 2.0, orientation: "top", roomId: "f2-bed4" },
        { type: "wardrobe", x: 13.85, z: 2.30, w: 0.52, d: 1.08, roomId: "f2-bed4" },
        { type: "desk", x: 15.68, z: 2.45, w: 0.58, d: 1.12, roomId: "f2-bed4" },

        // Cụm WC 3 ngăn T2
        { type: "shower", x: 16.52, z: 0.15, w: 0.76, d: 0.85, roomId: "f2-wc3-bath" },
        { type: "toilet", x: 17.55, z: 0.2, w: 0.58, d: 0.68, orientation: "top", roomId: "f2-wc3-toilet" },
        { type: "lavabo", x: 16.52, z: 2.45, w: 0.48, d: 1.1, orientation: "right", roomId: "f2-wc3-lavabo" },

        // Sân phơi đồ độc lập (máy giặt đặt sát tường hậu để thoáng hoàn toàn cửa ra sân phơi)
        { type: "washer", x: 19.15, z: 4.15, w: 0.68, d: 0.68, roomId: "f2-laundry" },
        { type: "drying-rack", x: 18.85, z: 0.45, w: 0.82, d: 2.45, roomId: "f2-laundry" },
        { type: "plant", x: 19.35, z: 3.35, w: 0.44, d: 0.44, roomId: "f2-laundry" }
      ],

      // Người tỷ lệ thực cao 1,65 m (gia đình 4 người - Tầng 2: 2 người)
      people: [
        { x: 2.12, z: 3.25, height: 1.65, rotation: Math.PI, shirt: "#e3d6c3", pants: "#4d5e70", hair: "#2a221d", label: "Thành viên 3 (1,65m)" },
        { x: 3.95, z: 2.95, height: 1.65, rotation: -0.75, shirt: "#c49464", pants: "#383532", hair: "#231c18", label: "Thành viên 4 (1,65m)" }
      ],

      airflowPaths: [
        {
          label: "Gió qua lam chắn nắng → Giếng trời",
          points: [[1.6, 3.3], [5.8, 4.4], [9.7, 2.3]],
          riseAtEnd: true
        },
        {
          label: "Hút gió hành lang T2 → Sân phơi Đông Bắc",
          points: [[9.9, 4.4], [14.5, 4.4], [19.4, 2.6]],
          riseAtEnd: false
        }
      ]
    }
  ],

  // =========================================================================
  // CẤU HÌNH DỰ TOÁN CHI PHÍ THAM KHẢO TẠI TP. THANH HÓA (2025 - 2026)
  // Diện tích được tính tự động từ danh sách rooms[] ở trên!
  // =========================================================================
  budgetConfig: {
    defaultPackage: "standard",
    defaultFoundation: "strip", // 'single' | 'strip' | 'pile'
    contingencyRate: 0.05,      // 5% dự phòng phát sinh
    foundations: {
      single: { label: "Móng đơn (nền đất tốt)", coeff: 0.35, note: "Quy đổi 35% diện tích sàn khối nhà trệt" },
      strip:  { label: "Móng băng (phổ biến Thanh Hóa)", coeff: 0.50, note: "Quy đổi 50% diện tích sàn khối nhà trệt" },
      pile:   { label: "Móng cọc ép BTCT (nền đất yếu)", coeff: 0.60, note: "Quy đổi 60% (đã gồm dự trù ép cọc cơ bản)" }
    },
    packages: {
      economy: {
        id: "economy",
        name: "Tiết kiệm",
        tagline: "Đảm bảo kết cấu chuẩn, vật tư hoàn thiện & nội thất cơ bản gọn gàng",
        roughPerM2: 3500000,
        finishMultiplier: 0.82,
        climateMultiplier: 0.85,
        interiorMultiplier: 0.72
      },
      standard: {
        id: "standard",
        name: "Tiêu chuẩn Ấm cúng (Khuyên dùng)",
        tagline: "Đúng phong cách ảnh mẫu: sàn gỗ sồi, cửa Xingfa, lam chắn nắng Tây Nam, nội thất gỗ ấm",
        roughPerM2: 3700000,
        finishMultiplier: 1.0,
        climateMultiplier: 1.0,
        interiorMultiplier: 1.0
      },
      premium: {
        id: "premium",
        name: "Cao cấp",
        tagline: "Vật tư hoàn thiện cao cấp (Toto/Grohe, sàn gỗ kỹ thuật, nhôm cầu cách nhiệt, gỗ sồi tự nhiên)",
        roughPerM2: 3950000,
        finishMultiplier: 1.28,
        climateMultiplier: 1.22,
        interiorMultiplier: 1.42
      }
    }
  }
};
