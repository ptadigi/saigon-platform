# Photo lane 1 — mặt tiền ga + biển hiệu + mái vòm/màng + mái cầu bộ hành

Trích xuất texture ảnh thật từ `docs/refs-tancang/` (soi mắt từng ảnh ứng viên:
V24-03, W-05, W-09, W-10, W-03, W-04, V24-01, V24-02, W-06, T22-01, T24-02,
V24-10, V24-11). Script trích xuất giữ ở `.photo-scratch/lane1/extract.py`
(chạy lại được; dùng `scripts/photo_extract.py` warp_quad/white_balance/
inpaint_patch/save_webp). Mọi texture đã soi mắt bản tile lặp 2× trước khi áp.

> **Lưu ý giấy phép (từ `docs/refs-tancang/sources.md`):** V24-03/V24-10/V24-11
> là ảnh báo chí VnExpress, ghi "chỉ tham chiếu nội bộ, không tái sử dụng
> thương mại, không đưa vào sản phẩm phát hành". Texture dưới đây cắt từ các
> ảnh đó theo yêu cầu trực tiếp; coordinator/anh cần chốt việc phát hành.
> Riêng W-06 là Wikimedia Commons CC BY 4.0 (ghi nguồn khi phát hành).

## Đã áp

### 1. Dải bê tông mặt tiền — `facade_band.webp` (2048×512, 11.3 KB)
- Nguồn: **V24-03** (VnExpress 17/12/2024), dải bê tông trên, đoạn x500–602
  (tránh cột V, giàn vàng, gờ corbel), warp phối cảnh, flatten gradient sáng,
  white-balance 0.45 về luma 166 (bê tông ấm như ảnh hoàn thiện 12/2024),
  mirror-tile 2 chiều (seamless tuyệt đối).
- Áp: `src/cityStreet.ts` mục 6b, material riêng `facadeBandMat`
  (`userData.photo = { set:'facade_band', scale:[9.6,1.7], strength:0.88 }`,
  giữ PBR concrete rough/normal, fallback map concrete) cho cả dải trên
  (0.85 m) và dải dưới (0.55 m) hai mặt đông/tây. Không đụng `concreteMat`
  dùng chung.

### 2. Kính mặt tiền (dải kính sảnh) — `facade_glass.webp` (1536×768, 45.8 KB)
- Nguồn: **V24-03**, khoang kính phải x692–798 (lưới đố nhôm sáng, ~3,5 cột
  kính × 6 hàng), warp, flatten, white-balance 0.55 + giảm bão hòa 0.62 về
  tông xanh-xám nhạt, mirror-tile 2 chiều. Không có vật che trong khoang này
  (người mặc áo cam ở khoang trái đã tránh).
- Áp: `facadeGlassMat` riêng (`photo scale:[9.8,4.6], strength:0.92`,
  roughness 0.22/metalness 0.45 giữ phản chiếu) thay `glassRail` chỉ ở dải
  kính sảnh hai mặt; đố đứng hình học mỗi 4 m giữ nguyên. Pha lưới theo trục
  Y không khóa vào mép dải (world-projection không có offset) — hàng kính
  dịch pha nhưng nhịp 0,38 m/hàng vẫn đúng.

### 3. Biển lối vào — `entrance_sign.webp` (1400×180, 6.5 KB)
- Nguồn: **V24-11** (VnExpress 17/12/2024), biển xanh "Tân Cảng Tan Cang"
  đọc rõ, warp phối cảnh, đệm hai bên bằng màu xanh lấy mẫu từ chính biển để
  đạt tỉ lệ panel mô hình 5,6×0,72 m (chữ không bị kéo giãn), white-balance nhẹ.
- Áp: `src/cityStreet.ts` mục 6b, material riêng map + emissiveMap
  (intensity 0.55 như canvas cũ, `exteriorEmissive/cityLamp/noAtlas`),
  fallback canvas khi thiếu file. Chữ đúng chiều mặt ngoài (+X, ry=π/2 như
  label cũ); thêm **1 tấm lưng tối** `cladDark` sau biển để mặt sau không lộ
  chữ ngược (mesh dùng paint dùng chung, batch gộp — không thêm draw call
  đáng kể). Soi mắt texture: "Tân Cảng Tan Cang" đúng dấu, không ngược/méo.

### 4. Màng mái vòm — `membrane.webp` (384×512, 1.4 KB)
- Nguồn: **W-06** (Wikimedia Commons CC BY 4.0, ảnh từ trên cao), patch giữa
  mái căn theo hướng lưới panel, warp về khổ panel 5,75×8 m, flatten mạnh +
  nâng bóng vệt trăng seam (shadow baked) + white-balance 0.7 về luma 232
  (trắng sáng như ảnh, không xỉn ở chế độ sáng), nhấn viền seam panel thật.
- Áp: `src/canopy.ts` `makeTensileMat()` — dùng làm `map` (UV panel hình học
  vốn 0..1/panel nên seam khớp đúng chia panel mô hình; world-projection sẽ
  lệch seam khỏi panel), `emissiveMap` cùng ảnh, emissiveIntensity 0.1 giữ
  xuyên sáng ấm ban đêm, DoubleSide như cũ, fallback `surfaceMap('tensile')`.
  Không thêm `noAtlas` (136 panel vẫn batch như trước). Seam ngang hình học
  (cord mỗi 16 m) + purlin giữ nguyên.
- `membrane_seam.webp` **không tạo**: seam đã nằm trong viền panel của
  `membrane.webp` + cord hình học; cord bán kính 0,03 m dán texture riêng
  không nhìn thấy.

### 5. Mái cầu bộ hành — `skybridge_roof.webp` (2048×384, 13.3 KB)
- Nguồn: **V24-10** (VnExpress 17/12/2024), mặt trên tấm mái kim loại cầu bộ
  hành (gân dọc theo dốc), warp, flatten, vá dải mép eave/ridge, white-balance
  0.55 về luma 188, mirror-tile 2 chiều.
- Áp: `corrugatedRoofMat` (`src/cityStreet.ts`, chỉ dùng cho mái cầu bộ hành
  đông/tây + mái cầu thang phố) thêm
  `photo: { set:'skybridge_roof', scale:[12,9.7], strength:0.82 }`, giữ PBR
  corrugated rough/normal. Nhịp gân ~0,1 m.

## Giữ nguyên (không đủ ảnh rõ) + lý do

- **Biển tên ga mặt tiền** (`station_sign.webp` **không tạo**): ảnh rõ nhất
  W-09 chữ 3D xanh "Ga Tân Cảng / Tan Cang Station" chỉ rộng ~65 px, góc
  chụp xiên mạnh; V24-03 còn nhỏ hơn, W-10 quá xa. Nắn lên panel 13,5 m sẽ
  mờ không đọc được — giữ biển canvas hiện tại (đúng chữ/màu xanh trên nền
  bê tông, nền canvas chỉnh về tông bê tông `#cfc8ba` khớp dải ảnh thật).
  W-04 là biển ke ga (nền xanh đậm) — không dùng cho mặt tiền vì sai thiết kế
  thật (chữ xanh gắn trực tiếp lên bê tông).
- **Mặt dưới màng mái / truss**: không có ảnh cận rõ mặt dưới màng ngoài
  V24-03/W-09 (thấy truss + màng sáng ấm); giữ material hiện tại, texture
  màng dùng chung hai mặt như trước.
- Ảnh 2022 (T22-01 đêm, thi công) không dùng: đã có ảnh 12/2024–2025 rõ hơn
  cho mọi bề mặt trên.

## Giới hạn / cần coordinator verify runtime

- Chưa build/chạy runtime (theo phân công): cần soi mắt trong scene sáng/
  hoàng hôn/tối + timelapse: độ sáng dải bê tông/kính, màng không tối ở chế
  độ sáng, biển lối vào phát sáng ban đêm, gân mái cầu có moiré ở xa không
  (anisotropy 8), pha lưới kính ở mép dải.
- `npx tsc --noEmit`: không lỗi trong `src/cityStreet.ts`/`src/canopy.ts`
  (chỉ còn lỗi `src/station.ts` của lane khác đang sửa dở).
- Hình học giữ nguyên; thêm đúng 1 mesh tấm lưng biển (paint dùng chung).
  Không thêm đèn. Tổng texture lane 1: 5 file, ~78 KB (mỗi file ≤512 KB).
- Giấy phép ảnh báo chí: xem lưu ý đầu file.
