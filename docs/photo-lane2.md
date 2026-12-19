# Photo textures — Lane 2 (PSD / AFC / TVM / quầy thông tin / biển Gate)

Trích xuất bằng `scripts/photo_extract.py` (warp_quad + white_balance +
mirror/inpaint), script lane lưu tại `.photo-scratch/lane2/extract_lane2.py`
(chạy lại được từ repo root). Mọi texture đã soi mắt sau khi xuất; chữ tiếng
Việt đúng chiều. Không đổi hình học (trừ ghi chú AFC dưới), không thêm đèn.

**Lưu ý nguồn/quyền:** `psd_panel`/`psd_door` từ W-07 (Wikimedia Commons,
CC BY 4.0 — cần ghi công khi phát hành). `afc_side`/`afc_front`/`gate_sign`
từ V24-08 và `info_counter` từ V24-09 (VnExpress 17/12/2024) — theo
`docs/refs-tancang/sources.md` ảnh báo chí chỉ tham chiếu nội bộ, không tái
sử dụng thương mại/đưa vào sản phẩm phát hành. Coordinator/anh chốt việc
dùng các texture phái sinh này trên bản public.

## Đã áp

### PSD panel/tủ điều khiển — `psd_panel.webp` (768×768, 5 KB)
- Nguồn: W-07 (ke ga lúc vận hành), panel charcoal dưới của tủ PSD bay 2-21.
  V24-04/V24-05 (12/2024) PSD còn bọc nilon vàng trước khai trương nên không
  dùng; V22-09/T22-05 là ảnh thi công 2022, kính xanh, không dùng.
- Xử lý: warp vùng panel thuần (không chữ/decal), white-balance nhẹ +
  target luma 50, khử ám màu (nguồn gần đen, grey-world khuếch đại nhiễu
  tím), mirror-tile 2×2 liền mạch.
- Áp: `src/rails.ts` material riêng `psdPanel` (không còn `paint()` dùng
  chung) với `userData = { noAtlas: true, photo: { set: 'psd_panel',
  scale: 0.6, strength: 0.88, gain: 1.05 } }` — chiếu world-axis lên tủ PSD,
  mặt tủ điều khiển (trước là `blackHardware`), thanh ngang panel cố định.
  Texture không chữ nên mặt phía ray không lộ chữ ngược.
- Kính PSD giữ nguyên trong suốt (không dán ảnh kính); badge cửa/biển dừng
  khẩn cấp/decal giữ art canvas + hình học hiện tại (chữ decal nhỏ trong ảnh
  như "2-21", cảnh báo tam giác không đọc rõ và không đúng cho mọi bay).

### Cánh cửa PSD (thanh ngang trên/dưới) — `psd_door.webp` (768×128, 3 KB)
- Nguồn: W-07, dải seam trên của panel dưới tủ PSD; vá đầu vít bằng
  inpaint_patch, chặn highlight seam (≤86) để không thành vạch trắng.
- Áp: `src/rails.ts` `psdDoorMat()` (lazy, sau preload) làm `map` cho 2
  thanh ngang của lá cửa trong `buildPSDBay`, fallback charcoal nếu thiếu
  file. Không chữ nên 2 phía đều đúng.
- Giới hạn: lá cửa vận hành ở các bay dừng tàu được animate bằng
  InstancedMesh riêng trong `src/life.ts` (ngoài phạm vi lane này) nên
  texture này chỉ phủ lá cửa trong `rails.ts` (bay ngoài/không dừng + bản
  2126). Coordinator cân nhắc áp cùng texture cho `psdFrameMat` ở life.ts.

### AFC hông tủ — `afc_side.webp` (1024×720, 19 KB)
- Nguồn: V24-08, mặt hông dài của tủ AFC vàng giữa khung; nắn phối cảnh
  theo 4 góc mặt thật, white-balance nhẹ (strength 0.12, luma 156) + giảm
  bão hòa 0.85 để không nhân đôi ám đèn sảnh.
- Áp: `src/station.ts` `afcSideMat()` làm `map` cho slab tủ trong
  `buildAFCGateBank`. Vạch xanh-trên-đỏ + đường seam panel nằm trong ảnh ở
  đúng chiều cao thật (~27% từ đỉnh) nên đã **bỏ 2 hộp vạch hình học**
  (`afcStripeGreen`/`redFire` quanh tủ) tránh vạch đôi; vạch cũ ở y≈0.88
  cao hơn ảnh thật. UV slab: 2 hông là ảnh gương của nhau (không chữ, seam
  đối xứng — chấp nhận được), mặt trên bị nắp đen che.
- Fallback nếu thiếu file: tủ vàng trơn, không vạch (hộp vạch đã bỏ).

### AFC đầu tủ — `afc_front.webp` (320×1024, 7 KB)
- Nguồn: V24-08, mặt đầu tủ bên phải (không sticker). Mặt đầu tủ giữa có
  sticker cấm — không dùng, vì dán sticker đó lên mọi đầu tủ là sai.
- Áp: panel mỏng 0.22×1.04×0.006 ở cả 2 đầu tủ (`z=±0.743`), mỗi panel
  nhìn từ ngoài vào nên không ngược; LED xanh/đỏ và đầu đọc thẻ trên nóc
  giữ hình học hiện tại (ảnh không rõ đầu đọc để trích riêng).
- Giới hạn: mặt đầu thật trong ảnh rộng tương đối hơn tủ mô hình
  (0.22 m) nên texture bị nén ngang; vạch/seam vẫn ngang và đúng vị trí.

### Biển Gate — `gate_sign.webp` (1440×208, 7 KB)
- Nguồn: V24-08, biển "Cửa vào / Gate" + icon 05, chữ đọc rõ, dấu đúng.
- Xử lý: warp mặt biển, rồi **nới nền xanh 2 bên** (lấy cột xanh của chính
  biển + blur mối nối) cho khớp tỉ lệ bảng mô hình 3.6×0.52 thay vì kéo
  giãn chữ. Icon 05 nằm lệch trái-trong như ảnh.
- Áp: `src/station.ts` `gateSignMat(true)` trả material ảnh (map +
  emissiveMap, glow 0.85, noAtlas) khi file có; thiếu file thì quay về
  canvas cũ. Mặt "Cấm vào / No Entry" giữ canvas: ảnh duy nhất thấy mặt này
  (V24-09) ở xa, chữ nhỏ, trích sẽ mờ/bịa.

### Quầy thông tin tròn — `info_counter.webp` (1536×512, 19 KB)
- Nguồn: V24-09, thân inox xước dọc của quầy tròn; warp dải giữa cung,
  white-balance 0.35/luma 152, làm mềm vệt phản chiếu nướng trong ảnh 25%.
- Xử lý: mirror-tile ngang 3 lần ngay trong file để vòng trụ (clamp) tự
  khớp mép và vân xước giữ tỉ lệ quanh chu vi ~10,7 m.
- Áp: `src/station.ts` `infoCounterMat()` cho trụ ngoài (r=1.7) trong
  `build1FConcourseFurniture`; lòng trong/vành giữ inox thường. Biển "?"
  treo trên giữ canvas (đã khớp ảnh, không có tên texture đăng ký riêng).

## Giữ nguyên + lý do

- **TVM (`tvm_front.webp` KHÔNG tạo):** trong 49 ảnh không có ảnh TVM rõ —
  W-08 chỉ thấy 2 máy sáng xanh ở rất xa (~15 px), V24-08/09 không có TVM
  trong khung. Giữ thân vàng `afcYellow` + header/màn hình canvas hiện tại,
  không bịa mặt trước từ texture AFC.
- **Kính PSD, decal/badge, biển dừng khẩn cấp, poster panel cố định:** giữ
  nguyên (lý do ở mục PSD trên).
- **Đầu đọc thẻ AFC, cánh flap đỏ, LED:** giữ hình học; ảnh không đủ rõ để
  trích đầu đọc riêng.
- **Biển "Cấm vào", biển "?" quầy:** giữ canvas (lý do trên).

## Kỹ thuật / ngân sách

- Material ảnh tạo **lazy trong hàm build** (cache 1 lần): module scope chạy
  trước `preloadTextures()` nên `photoTexture()` ở top-level luôn miss.
  (Lưu ý coordinator: `psdPosterMat`/`lightboxPosterMat` top-level hiện tại
  cũng dính điểm này với `posterTexture()`.)
- Mọi material ảnh: `userData.noAtlas = true`, `color` trắng khi có map
  (tránh nhân đôi màu), fallback màu gốc khi thiếu file.
- Hình học thêm: 24 panel đầu AFC (12 tủ × 2, ~288 tris, batch gộp theo
  material). Bỏ 24 hộp vạch AFC. Ước tính +~7 nhóm material/draw (psdPanel
  riêng, psdDoor, afcSide, afcFront, gateSign, infoCounter) — coordinator
  verify draws ≤460/tris ≤800K khi build gộp.
- `npx tsc --noEmit` sạch tại thời điểm lane xong (không chạy build).
- 2126: texture map được xếp loại graphic trong materials.ts (phai/mốc nhẹ,
  biển Gate tắt emissive), `psd_panel` world-projection nằm trước ageing —
  đúng cơ chế đã có, chưa verify runtime.

## Coordinator cần verify runtime

1. Mở sảnh 1F: vạch AFC đúng chiều cao, không vạch đôi; đầu tủ không ngược;
   biển Gate chữ đúng dấu, không vệt nối; quầy inox không lộ mép wrap.
2. Ke ga 2F hai phía PSD: grain charcoal không blotchy ở scale 0.6, mặt ray
   không chữ ngược, kính vẫn trong.
3. Sáng/chiều/tối + 2126: albedo không ám vàng sảnh nhân đôi; biển Gate
   glow vừa, tắt ở 2126.
4. Draws/tris sau batch; cân nhắc áp `psd_door` cho lá cửa animate ở
   `life.ts`.
5. Quyền dùng texture phái sinh từ ảnh VnExpress trên bản public + ghi công
   CC BY 4.0 cho W-07.
