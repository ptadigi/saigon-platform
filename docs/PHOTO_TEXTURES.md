# Texture ảnh thật — Ga Tân Cảng (L1-05)

Cập nhật: 19/12/2026. Theo yêu cầu của anh Thành: trích xuất texture từ 49 ảnh
thật trong `docs/refs-tancang/` (cắt + nắn phối cảnh + khử ám sáng + làm tile
liền mạch) và áp lên mô hình, giống ngoài đời nhất có thể trong giới hạn ảnh
≤800px. Chi tiết từng lane: `docs/photo-lane1.md`, `docs/photo-lane2.md`,
`docs/photo-lane3.md`. Script dùng chung: `scripts/photo_extract.py`
(warp_quad / white_balance / seamless / mirror_tile / inpaint_patch).

## Cơ chế

- Registry `PHOTO_SOURCES` trong `src/textures.ts`, file ở
  `public/textures/photo/*.webp` (16 file, tổng ~180 KB, mỗi file ≤512 KB),
  preload cùng các texture khác; file thiếu được bỏ qua an toàn (material
  fallback procedural/PBR/canvas vẫn chạy).
- Bề mặt lặp (sàn, cột, mặt tiền, mái): `userData.photo = { set, scale,
  strength, gain }` — `src/materials.ts` chiếu albedo ảnh theo trục thế giới
  trội như `userData.pbr`, chạy sau lớp PBR rough/normal và trước ageing 2126
  (tương lai ngập vẫn phủ rêu/ôxy hoá trên bề mặt ảnh thật).
- Panel rời (biển hiệu, mặt AFC/PSD): material riêng dùng `photoTexture(name)`
  làm `map` (+ `emissiveMap` cho biển phát sáng), `noAtlas: true`, tạo lazy
  trong hàm build (module scope chạy trước `preloadTextures()`).
- Mọi texture đã white-balance về albedo trung tính để 3 chế độ
  sáng/chiều/tối + timelapse không nhân đôi ám hoàng hôn/đèn sảnh trong ảnh.
- Không thêm đèn; hình học giữ nguyên trừ ghi chú riêng từng mục. Draw call
  tăng vài nhóm material `noAtlas` (ước +~10 nhóm, tris +~300), vẫn trong
  ngân sách ≤460 draws / ≤800K tris theo cấu trúc — **chưa đo runtime bản
  này** (VM không có Chrome GPU; cần verify trên máy thật).

## Đã áp (16 texture)

| Bề mặt | Texture | Ảnh nguồn | Áp ở đâu |
|---|---|---|---|
| Dải bê tông mặt tiền | `facade_band.webp` 2048×512 | V24-03 | `cityStreet.ts` `facadeBandMat`, photo scale [9.6,1.7] strength 0.88 + PBR concrete, dải trên/dưới 2 mặt |
| Kính sảnh mặt tiền | `facade_glass.webp` 1536×768 | V24-03 | `facadeGlassMat` scale [9.8,4.6] strength 0.92, chỉ dải kính sảnh |
| Biển lối vào "Tân Cảng Tan Cang" | `entrance_sign.webp` 1400×180 | V24-11 | map+emissiveMap, fallback canvas, tấm lưng tối che chữ ngược |
| Màng mái vòm | `membrane.webp` 384×512 | W-06 (CC BY 4.0) | `canopy.ts` `makeTensileMat()` map theo UV panel 5,75×8 m, giữ emissive xuyên sáng; **chỉ lấy dải sạch v 0,03–0,37** của ảnh (clone texture, repeat/offset) vì ảnh gốc chứa vệt bóng lõm chéo giữa panel — tile nguyên ảnh sẽ lặp vệt đó ~144 lần làm mái loang/xỉn; seam panel do cord hình học đảm nhiệm |
| Mái cầu bộ hành | `skybridge_roof.webp` 2048×384 | V24-10 | `corrugatedRoofMat` photo scale [12,9.7] strength 0.82 + PBR corrugated |
| PSD panel/tủ điều khiển | `psd_panel.webp` 768² | W-07 (CC BY 4.0) | `rails.ts` `psdPanel` photo scale 0.6 strength 0.88 |
| Cánh cửa PSD (thanh ngang) | `psd_door.webp` 768×128 | W-07 (CC BY 4.0) | `psdDoorMat()` map 2 thanh ngang lá cửa tĩnh |
| AFC hông tủ vàng | `afc_side.webp` 1024×720 | V24-08 | **Đã gỡ khỏi cổng 19/12/2026** theo ảnh thật 2026 anh chốt: thân cổng inox chải; file giữ trong repo, không còn tải |
| AFC đầu tủ | `afc_front.webp` 320×1024 | V24-08 | **Đã gỡ khỏi cổng 19/12/2026** cùng afc_side; đầu tủ inox sẫm hơn |
| Biển "Cửa vào / Gate" | `gate_sign.webp` 1440×208 | V24-08 | `gateSignMat(true)` map+emissiveMap, fallback canvas |
| Quầy thông tin tròn | `info_counter.webp` 1536×512 | V24-09 | thân inox r=1.7, mirror-tile ngang 3× khớp wrap trụ |
| Sàn ke ga 2F | `floor_platform.webp` 512×256 | V24-05 | `deck.ts` `floorMat` scale [2.4,1.2] strength 0.85 |
| Sàn sảnh 1F | `floor_concourse.webp` 512×512 | W-08 (CC BY 4.0) | `concourseFloorMat` scale 1.2 strength 0.85 |
| Plaza tầng trệt G | `floor_plaza.webp` 512×512 | V24-11 | `plazaFloorMat` scale 1.2 strength 0.88 |
| Ốp cột 1F navy-charcoal | `column_clad.webp` 256×512 | V24-07 | `columnCladMat` scale [1.0,2.56] strength 0.9 gain 1.45; lightbox giữ emissive |
| Vạch vàng khiếm thị ke ga | `tactile.webp` 256² | V24-04 | `tactilePhotoMat` scale [0.36,0.3] strength 0.9, chỉ dải cảnh báo ke ga |

Mã ảnh: V24-* VnExpress 17/12/2024, W-* Wikimedia Commons — nguồn/giấy phép
từng ảnh gốc trong `docs/refs-tancang/sources.md`. Màu hoàn thiện lấy ảnh
12/2024–2025; ảnh thi công 2022 không dùng cho texture nào.

## Giữ nguyên + lý do

- **Biển tên ga mặt tiền** (`station_sign` không tạo): ảnh rõ nhất W-09 chữ
  chỉ ~65px, dán lên panel 13,5 m sẽ mờ không đọc được — giữ biển canvas
  (nền đã chỉnh về tông bê tông khớp ảnh thật). W-04 là biển ke ga, không
  dùng sai thiết kế.
- **TVM** (`tvm_front` không tạo): 49 ảnh không có máy bán vé đủ rõ
  (W-08 chỉ ~15px ở xa) — giữ thân vàng + màn hình canvas, không bịa.
- **Kính PSD, badge/decal, biển dừng khẩn cấp, poster, biển "?" quầy, mặt
  "Cấm vào", đầu đọc thẻ/flap/LED**: giữ hình học/canvas hiện tại (decal nhỏ
  không đọc rõ trong ảnh; kính phải giữ trong suốt).
- **Lá cửa PSD animate ở bay dừng tàu** (`src/life.ts`, instanced +
  vertexColors): không áp `psd_door` — map nhân với vertex color sẽ sai màu
  thanh vàng/charcoal; lá tĩnh đã có texture, lá animate giữ khung màu hiện
  tại. Chênh lệch nhỏ, ghi nhận là giới hạn.
- **Cột ke ga** (`column_platform` không tạo): `deck.ts` không có material
  cột ke ga (trụ ke thuộc canopy); **seam màng mái** (`membrane_seam` không
  tạo): seam đã nằm trong viền panel texture + cord hình học.
- Mép ke ga/coping, trần, bê tông kết cấu: giữ PBR CC0 (không có ảnh hơn).

## Giới hạn còn lại

- Ảnh gốc ≤800px nhìn xiên: sàn dùng albedo ruột viên + mạch procedural đúng
  lưới thật (strength <1 để grout hiện), không trùng pha mạch ảnh 1:1 được.
- World-projection không có offset pha: lưới kính mặt tiền, mạch panel cột,
  rib tactile có thể lệch pha so với joint hình học — cần soi runtime.
- Texture tile dùng mirror/seamless: đối xứng gương mờ có thể nhận ra khi
  nhìn gần (kính mặt tiền, sàn).
- Chưa verify runtime/soi mắt trong cảnh (sáng/chiều/tối, timelapse, 2126,
  draws/tris thật) — VM không chạy được Chrome GPU.

## ⚠️ Giấy phép — đã chốt giữ repo public (19/12/2026)

Texture phái sinh từ ảnh báo chí VnExpress (V24-03/04/05/07/08/09/10/11) đang
nằm trong `public/textures/photo/` và **sẽ ship theo bản build**. Chính
`docs/refs-tancang/sources.md` ghi ảnh báo chí "chỉ tham chiếu nội bộ, không
tái sử dụng thương mại, không đưa vào sản phẩm phát hành". Việc trích xuất
làm theo yêu cầu trực tiếp của anh Thành (19/12/2026); anh đã chốt giữ
nguyên repo public như hiện tại ngày 19/12/2026, kể cả các texture phái
sinh này — không gỡ. Texture từ Wikimedia (W-06/W-07/W-08, CC BY 4.0) cần
ghi công tác giả theo `sources.md` khi phát hành.
