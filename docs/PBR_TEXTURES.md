# Texture PBR CC0 — Ga Tân Cảng (L1-05)

Cập nhật: 18/12/2026 (lane B, tiếp nối phần làm dở của agent trước trên devbox-6).

## Cơ chế

- 7 bộ PBR photogrammetry **CC0 1.0 từ Poly Haven** (polyhaven.com), bản 1K WebP,
  mỗi bộ 3 map `diff` / `nor_gl` / `rough`, nằm ở `public/textures/pbr/` (21 file, 4,2 MB).
  Khai báo tại `PBR_SOURCES` trong `src/textures.ts`, preload cùng các texture khác.
- Áp vào vật liệu bằng `userData.pbr = { set, scale, albedo, rough, normal, tint }`
  (`scale` = mét cho một lần lặp texture). `src/materials.ts` chiếu chi tiết theo
  trục thế giới trội (không phụ thuộc UV, sống sót qua batching), chuẩn hoá albedo
  theo màu trung bình của bộ (`PBR_MEAN`) nên giữ nguyên tông màu gốc của material;
  `tint: true` giữ thêm biến thiên màu của texture, mặc định chỉ lấy độ sáng.
- Mọi material có `pbr` đều đặt `noAtlas: true` để không bị gộp atlas làm mất spec.
  Chỉ gắn spec vào material có sẵn, **không thêm mesh, không thêm đèn** nên số
  draw call / tam giác không đổi theo cấu trúc (batch vẫn gộp theo material uuid).
- Lưu ý cache shader: khoá chương trình gồm `set:scale:tint` + finish nhưng **không**
  gồm các hệ số `albedo/rough/normal`. Các spec trùng `set+scale+tint+finish`
  trong bảng dưới cố ý dùng hệ số giống hệt nhau; khi sửa hệ số phải đổi luôn
  `scale` (hoặc sửa cache key trong `materials.ts`) nếu không chương trình cũ
  sẽ được tái dùng với hệ số đã nướng vào shader.
- `paint()` trong `src/parts.ts` cache material dùng chung theo màu/rough/metal.
  Chỉ các combo đã kiểm chứng là duy nhất trong toàn bộ `src/` mới được gắn
  `userData.pbr` trực tiếp; thêm material paint mới trùng combo sẽ thừa hưởng spec.

## Nguồn từng bộ (Poly Haven, CC0 1.0)

| Tên trong code | Asset Poly Haven | Dùng cho |
|---|---|---|
| `concrete` | `concrete_wall_008` | Bê tông kết cấu, sân bê tông đô thị, trụ cầu |
| `granite` | `granite_tile_04` | Mép ke ga, quảng trường granite, lối đi công viên |
| `corrugated` | `corrugated_iron` | Mái tôn cầu bộ hành, mái che thang, mái nhà phố |
| `asphalt` | `asphalt_02` | Mặt đường, bãi đỗ xe |
| `metal` | `metal_plate` | Inox PSD/AFC/ghế/tay vịn, ốp cột 1F |
| `porcelain` | `concrete_floor_01` | Sàn ke ga 2F, sảnh 1F |
| `brick` | `brick_pavement_02` | Vỉa hè gạch lát, bồn cây gạch |

## Đã áp ở đâu

### Có từ trước (agent trước, `src/deck.ts`)

| Material | Bộ | Scale (m) | Albedo | Rough | Normal | Tint |
|---|---|---|---|---|---|---|
| `concreteMat`, `darkConcreteMat` (kết cấu ga) | concrete | 2,4 | 0,7 / 0,75 | — | 0,8 | không |
| `columnCladMat` (ốp cột 1F) | metal | 1,4 | 0 | 0,35 | 0,25 | không |
| `graniteMat('floor')` sàn 2F + sảnh 1F | porcelain | 1,6 | 0,28 | 0,5 | 0,35 | không |
| `graniteMat('edge')` mép ke ga, quảng trường G | granite | 1,2 | 0,55 | 0,5 | 0,35 | không |

### Áp thêm 18/12/2026 (lane B)

Trước đợt này, 3 bộ `asphalt`, `brick`, `corrugated` đã tải về nhưng **chưa áp vào
material nào** (kiểm chứng bằng grep `userData.pbr` toàn `src/`). Nay cả 7 bộ đều có nơi dùng:

| File | Material / bề mặt | Bộ | Scale (m) | Albedo | Rough | Normal | Tint |
|---|---|---|---|---|---|---|---|
| `src/city.ts` | `asphaltMat` — mặt đường Điện Biên Phủ / Nguyễn Hữu Cảnh | asphalt | 3,2 | 0,55 | 0,6 | 0,5 | không |
| `src/cityStreet.ts` | `lotAsphaltMat` — bãi đỗ xe | asphalt | 3,2 | 0,55 | 0,6 | 0,5 | không |
| `src/city.ts` | `sidewalkMat` — vỉa hè gạch lát (phố ẩm thực, vỉa hè ĐBP, apron phía đông) | brick | 2,4 | 0,5 | 0,5 | 0,6 | có |
| `src/cityStreet.ts` | `planterBrick` — bồn cây gạch | brick | 1,2 | 0,65 | 0,5 | 0,7 | có |
| `src/cityStreet.ts` | `corrugatedRoofMat` — mái cầu bộ hành + mái che thang | corrugated | 1,35 | 0,45 | 0,55 | 0,85 | không |
| `src/city.ts` | `tintRoofA`, `tintRoofB`, `slateRoof` — mái tôn nhà phố | corrugated | 1,35 | 0,45 | 0,55 | 0,85 | không |
| `src/station.ts` | `inox` — AFC, ghế, tay vịn, kiosk, quầy vé | metal | 0,9 | 0 | 0,35 | 0,2 | không |
| `src/rails.ts` | `inox` — khung cửa chắn sân ga PSD | metal | 0,9 | 0 | 0,35 | 0,2 | không |
| `src/deck.ts` | `steel` — tay vịn, thang cuốn, khung thang máy | metal | 0,9 | 0 | 0,35 | 0,2 | không |
| `src/canopy.ts` | `trimSteel` — nẹp thép mái | metal | 0,9 | 0 | 0,35 | 0,2 | không |
| `src/city.ts` | `silver` — lan can, cột đèn, trụ cầu thang phố | metal | 0,9 | 0 | 0,35 | 0,2 | không |
| `src/city.ts` | `concreteMat` — sân bê tông đô thị hai bờ sông | concrete | 4,8 | 0,45 | 0,5 | 0,5 | không |
| `src/city.ts` | `bridgeConcrete` — trụ cầu Sài Gòn / cầu cạn | concrete | 3,6 | 0,5 | 0,5 | 0,6 | không |
| `src/cityStreet.ts` | `slabConcreteMat` — bản mặt cầu cạn metro | concrete | 3,6 | 0,5 | 0,5 | 0,6 | không |
| `src/rails.ts` | `slabConcreteMat` — bản mặt đường ray trong ga | concrete | 3,6 | 0,5 | 0,5 | 0,6 | không |
| `src/cityStreet.ts` | `pathStoneMat` — lối đi đá công viên ven sông | granite | 2,0 | 0,4 | 0,5 | 0,4 | không |

Ghi chú lựa chọn:

- **Inox dùng `albedo: 0`**: bộ `metal_plate` rất tối (trung bình tuyến tính
  ≈ 0,044/0,028/0,008), lấy chi tiết albedo sẽ làm inox xám bẩn; chỉ lấy biến
  thiên roughness + normal nhẹ để có vệt xước của thép không gỉ chải.
- **Vỉa hè dùng `tint: true`**: giữ biến thiên ấm của gạch lát; màu gốc xám của
  `sidewalkMat` vẫn là tông chính, texture chỉ cộng/trừ quanh tông đó.
- **Mái tôn chiếu theo trục thế giới**: sóng tôn chạy cố định theo trục X/Z của
  thế giới, không xoay theo độ dốc mái; mái dốc nhẹ nên chỉ giãn pattern một
  chút, chấp nhận được và giữ được tính liên tục qua các mesh đã batch.

## Cố ý giữ procedural (không ép PBR)

- **Màng PTFE mái vòm** (`makeTensileMat`, `src/canopy.ts`, finish `tensile`):
  màng căng trắng gần như không có vân ở khoảng cách xem; texture procedural
  `surfaceMap('tensile')` đã có vân dệt + đường seam đúng tỉ lệ tấm màng.
  Bộ PBR vải/bạt nào trong 7 bộ hiện có cũng sai vật liệu (bê tông/gạch/tôn),
  gắn vào sẽ làm mái bẩn và phá hiệu ứng hắt sáng LED lên màng. Giữ nguyên.
- **Kính** (`psdGlass`, `glassClear`, `glassBalustrade`, `glassRail`): vật liệu
  trong suốt, giá trị nằm ở độ trong và phản xạ môi trường; chi tiết albedo/
  normal của PBR mờ đục sẽ làm kính đục và bẩn, đồng thời nhánh thời tiết 2126
  đã xử lý riêng cho bề mặt trong suốt. Giữ nguyên.
- **Ghế đục lỗ** (`makePerforatedBenchMat`): đã có pattern lỗ procedural đúng
  hình học ghế; PBR metal chồng lên sẽ nhiễu pattern lỗ.
- **Mặt đất delta / cỏ** (`earthMat`, `grassParkMat`): không có bộ cỏ/đất trong
  7 bộ đã tải; các bề mặt này ở xa và phần lớn bị che bởi sân bê tông, đường,
  sông. Không tải thêm texture lớn vì đĩa VM đang chạm hạn ngạch.

## Hiệu năng dự kiến

- **Draw call / tam giác: không đổi.** Không thêm mesh, không tách material,
  không đổi cách batch gộp (theo material uuid). Ngân sách cứng 2026
  ≤ 460 draws / ≤ 800K tris (đo gần nhất 425 / 776K) giữ nguyên theo cấu trúc;
  vẫn cần chạy lại `npm run verify` trên máy có Chrome thật để xác nhận số đo.
- **Chi phí fragment tăng nhẹ** trên các bề mặt mới áp: mỗi material PBR lấy
  thêm 4 mẫu texture (diff ×2 chống lặp, rough, normal) + 1 mẫu macro. Bề mặt
  chiếm nhiều màn hình nhất là mặt đường, vỉa hè và sân bê tông đô thị.
- **Bộ nhớ texture không tăng**: cả 21 map đã được preload từ trước dù chưa
  dùng hết; nay chỉ thêm việc lấy mẫu trong shader. Không tải thêm file nào.
- **Biến thể shader mới**: asphalt 3,2; brick 2,4 tint; brick 1,2 tint;
  corrugated 1,35; metal 0,9; concrete 4,8; concrete 3,6; granite 2,0
  (mỗi biến thể nhân theo finish/aged/weather như cơ chế hiện có).

## Kiểm chứng

- `npm run build` (tsc + vite) PASS ngày 18/12/2026: JS 1.132,06 kB
  (gzip 336,85 kB), tăng ~1,3 kB so với trước đợt áp texture.
- Chưa chạy `npm run verify` headless trên VM này (Chrome tích hợp chặn WebGL
  headless) và devbox-6 đang offline; cần chạy verify + soi mắt 8 ảnh QA khi
  có máy Chrome thật, đặc biệt kiểm tra: sóng tôn mái cầu bộ hành đúng hướng,
  vỉa hè không bị đỏ quá tay, mặt đường không lặp pattern lộ liễu ở scale 3,2 m.
