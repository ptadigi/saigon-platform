# Photo textures — lane 3 (sàn + cột, `src/deck.ts`)

Trích từ ảnh thật `docs/refs-tancang/` bằng `scripts/photo_extract.py`
(warp_quad / white_balance / mirror_tile) + flatten low-frequency + edge-blend
(script lane: `.photo-scratch/lane3/extract2.py`, preview tile 2×2 cùng thư mục).
Chỉ sửa `src/deck.ts`; không thêm mesh/đèn, không đổi hình học.

> ⚠️ **Giấy phép:** V24-* là ảnh báo chí VnExpress — `sources.md` ghi "chỉ tham
> chiếu nội bộ, không tái sử dụng thương mại, không đưa vào sản phẩm phát
> hành". Texture dưới đây là phái sinh trực tiếp và nằm trong `public/` (sẽ
> ship). Coordinator/anh cần chốt trước khi deploy public. W-08 là CC BY 4.0
> (Virtual_trip, Wikimedia Commons) — ghi nguồn khi phát hành.

## Nguyên tắc sàn (tránh nhân đôi mạch)

Ảnh nguồn chỉ ≤800px, sàn nhìn xiên nên mạch gạch trong ảnh không nắn trùng
pha lưới thật được một cách đáng tin. Vì vậy texture sàn lấy **ruột viên gạch**
(warp vùng trong 1 viên, làm mềm mạch còn sót, mirror-tile liền mạch,
white-balance + flatten để bỏ ám đèn/gradient), còn **mạch gạch do finish
`floor` procedural vẽ** (đúng khổ, đúng stagger, có roughness/relief).
`scale` = bội số đúng khổ gạch thật (mỗi repeat = 2×2 viên), `strength`
0.85–0.88 để grout procedural hiện qua lớp albedo ảnh (photo chạy sau grout
trong `materials.ts`, strength 1 sẽ xoá grout). `userData.pbr` và
`finish:'floor'` giữ nguyên.

## Từng bề mặt

### Sàn ke ga 2F — `floor_platform.webp` (512×256, 1.9 KB) ✅ áp
- Nguồn: **V24-05** (12/2024), ruột viên porcelain be cát foreground phải ghế chờ,
  quad `(470,468)(515,465)(513,485)(468,488)`, WB 0.30 target luma 192.
  Mean albedo (209,189,163) — be cát khớp mẫu #c0a891 đã ghi trong deck.ts.
- Áp: `floorMat.userData.photo = { set:'floor_platform', scale:[2.4,1.2], strength:0.85, gain:0.98 }`
  (viên thật 1.2×0.6 stagger; repeat = 2×2 viên).
- Giới hạn: còn vệt "mắt" mờ do mirror ở giữa repeat (đã soi tile 2×2, rất mờ
  ở strength 0.85); vân đá mịn bị upscale từ ~45px nguồn nên mềm khi nhìn gần.

### Sàn sảnh 1F — `floor_concourse.webp` (512×512, 2.6 KB) ✅ áp
- Nguồn: **W-08** (CC BY 4.0), ruột viên 600×600 foreground phải sảnh,
  quad `(478,545)(512,543)(515,570)(475,572)`, WB 0.80 (bỏ ám vàng đèn trong nhà)
  target luma 202. Mean (206,201,186) xám ấm sáng.
  (V24-07/08/09 sàn bị vạch vàng/quầy/gate che hoặc xa hơn; W-08 sạch nhất.)
- Áp: `concourseFloorMat` photo `{ scale:1.2, strength:0.85, gain:0.98 }`.
- Giới hạn: vân mirror đối xứng mờ kiểu kaleidoscope khi soi kỹ tile 2×2.

### Plaza tầng trệt G — `floor_plaza.webp` (512×512, 5.9 KB) ✅ áp
- Nguồn: **V24-11** (12/2024), ruột slab granite xám foreground lối vào,
  quad `(215,462)(345,458)(360,492)(225,498)`, WB 0.50 target luma 188.
  Mean (187,186,189) xám trung tính, speckle granite thật còn rõ.
  (V24-12 là bãi xe bê tông sơn vạch vàng — không phải plaza; W-10 quá xa.)
- Áp: `plazaFloorMat` photo `{ scale:1.2, strength:0.88, gain:0.98 }`
  (slab mô hình 0.6×0.6, repeat = 2×2 slab; PBR granite giữ nguyên).
- Giới hạn: speckle bị kéo dọc nhẹ do nắn phối cảnh; mirror đối xứng mờ.

### Cột ốp 1F navy-charcoal — `column_clad.webp` (256×512, 0.9 KB) ✅ áp
- Nguồn: **V24-07**, mặt panel cột 1F thuần (không dính lightbox),
  crop `(170,300)-(210,403)` — thấy mạch panel ngang + mạch dọc mờ,
  WB 0.20, edge-blend liền mạch 2 trục. Mean (22,25,27) rất tối (mặt trong bóng).
  (V24-09 cột bị lightbox chiếm gần hết mặt, thử inpaint cho kết quả xấu — bỏ;
  V24-11 cột trệt xám sáng hơn, không đúng màu 1F.)
- Áp: `columnCladMat.userData.photo = { set:'column_clad', scale:[1.0,2.56], strength:0.9, gain:1.45 }`
  (1 repeat = mặt cột 1.0×2.56m; gain bù mặt cột trong bóng về gần 0x262b33).
  Combo paint `0x262b33/0.36/0.55` đã grep toàn `src/` — duy nhất, an toàn cache.
- **Lightbox giữ nguyên** emissive `columnLightboxMat` (ảnh lightbox V24-09
  phản chiếu/poster, không hơn vật liệu phát sáng hiện tại).
- Giới hạn: pha world-projection không khớp mép cột từng cây — mạch panel ngang
  trong texture rơi ở cao độ tuỳ cột, cộng với vòng joint geometry sẵn có
  (`cladJointMat` y=-4.55/-3.7) có thể thành 2–3 mạch ngang/cột. Cần soi runtime.

### Vạch vàng khiếm thị — `tactile.webp` (256×256, 1.2 KB) ✅ áp
- Nguồn: **V24-04**, một viên tactile rib dọc cạnh PSD,
  quad `(384,464)(411,464)(413,494)(386,494)`, WB 0.12 target luma 190.
  Mean (237,182,121) vàng mustard nhạt như ảnh thật (nhạt hơn 0xeab308 thuần).
  (T24-01 rib rõ nhưng bị người/decal che; V22-09 ảnh đêm 2022 — không dùng
  vì đã có ảnh 2024 rõ hơn.)
- Áp: material riêng `tactilePhotoMat` (noAtlas) cho dải cảnh báo ke ga
  (box 0.36m), `{ scale:[0.36,0.3], strength:0.9, gain:0.95 }`, rib chạy dọc z.
  Gờ geometry 4 thanh + mũi bậc thang giữ `tactileYellow` thuần.
- Giới hạn: pha x của world-projection tuỳ vị trí dải — rib bị cắt/wrap trong
  bề ngang 0.36m (texture đã edge-blend nên không lộ seam cứng, nhưng rib
  không đối xứng giữa dải). Material noAtlas mới có thể +1 draw — verify ngân sách.

### Cột ke ga — `column_platform.webp` ❌ không tạo (giữ nguyên)
- `deck.ts` không có material cột ke ga (chỉ cột portal 1F + trụ bê tông G).
  Trụ đèn/biển ke ga thuộc `canopy.ts` (lane 1) — không đụng theo phân công.
  File thiếu được preload bỏ qua an toàn.

### Giữ nguyên khác
- `edgeMat`/`safetyCopingMat` (gờ an toàn), trần sảnh, bê tông: ngoài nhóm
  hoặc không có ảnh rõ hơn PBR hiện tại.
- Mũi bậc thang tactile: giữ vàng thuần (strip mỏng, texture rib sẽ bị cắt vụn).

## Verify
- `npx tsc --noEmit`: sạch (0 lỗi). Không chạy build theo phân công.
- Soi mắt tile 2×2 cả 5 texture trong `.photo-scratch/lane3/tile2x2-*.png`:
  không seam cứng; còn đối xứng mirror mờ (sàn) như ghi ở trên.
- Coordinator cần verify runtime: (1) grout procedural còn đủ đậm ở
  strength 0.85–0.88 hay sàn trông phẳng; (2) gain cột 1.45 + mạch panel
  trùng/lệch vòng joint; (3) rib tactile pha x trên cả 2 ke; (4) draws/tris
  sau khi thêm `tactilePhotoMat` noAtlas; (5) ageing 2126 phủ trên albedo ảnh;
  (6) chốt giấy phép ảnh báo chí trước deploy (xem cảnh báo đầu file).
