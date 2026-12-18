# Quy trình xây dựng Ga Tân Cảng (L1-05) 3D, từ A đến Z

> Dự án: `saigon-platform`. Đây là bản tái tạo tương tác góc nhìn thứ nhất Ga Tân Cảng, Tuyến Metro số 1 TP.HCM, ở hai mốc thời gian: **2026** (hiện thực) và **2126** (giả tưởng ngập nước).
> Công nghệ: Three.js 0.187 (`three/webgpu` + TSL, tự lùi về WebGL 2), TypeScript 5, Vite 6, Playwright (kiểm thử headless).

---

## A. Mục tiêu và nguyên tắc

| Nguyên tắc | Ý nghĩa |
|---|---|
| **Thật là ưu tiên số 1** | Phần 2026 bám theo kết cấu và số liệu có thật. Chỗ nào không có số liệu công khai thì ghi rõ là ước lượng. |
| **Giả tưởng có chủ đích** | Chỉ năm 2126 (ngập nước, cây mọc, tàu bỏ hoang) được phép hư cấu, mục đích là làm cho hấp dẫn. |
| **Không có món đồ chơi** | Người, xe, cây phải có hình khối như thật, không làm kiểu lego hay hình hộp. |
| **Ngân sách hiệu năng cứng** | Năm 2026 phải đạt ≤ 460 draw call và ≤ 800K tam giác. Không thêm đèn điểm hoặc đèn spot WebGL; ánh sáng dùng GI probe + emissive. |
| **Kiểm chứng bằng máy** | Lần nào cũng phải qua `npm run build` + `npm run verify` và xem lại cả 8 ảnh QA thì mới commit. |

---

## B. Dòng thời gian phát triển (git)

| Commit | Ngày | Nội dung |
|---|---|---|
| `3aa7a59` | 14/12 | Khung ban đầu: ga L1-05 ở 2026 và 2126, dùng Three.js TSL. Kiến trúc kỹ thuật lấy cảm hứng từ repo `norio/tokyo-platform` (MIT). |
| `afb689e` | 14/12 | Thêm chi tiết kiến trúc vi mô, texture PBR tạo bằng AI (Nano Banana Pro), cảnh quan Sài Gòn, nước và cây mọc năm 2126. |
| `eccf0da` | 14/12 | Dựng lại Landmark 81 (bó 6×6 = 36 ống, theo thiết kế Atkins) và Bitexco hình búp sen. |
| `7ede42f` | 15/12 | Mây thể tích ở xa, pipeline SSAO/TAA/tia nắng (god-rays), chi tiết vi mô. |
| `8cd9fb8` | 15/12 | Nâng cấp đại lộ, giao lộ, hạ tầng đường phố và kiến trúc nhà 3D. |
| `9c065e3` | 15/12 | Đại tu thành bản sao số 1:1; 3 chế độ sáng/chiều/tối; đi bộ được nhiều tầng; thêm lớp "Sài Gòn sống" (xe, người, buôn bán). |
| `8b0fa00` | 17/12 | Người và xe được điêu khắc lại, hoa giấy thật, sửa nước ngập đường phố năm 2126, tối ưu tam giác. |
| `9eb8c0b` | 18/12 | Checkpoint: áp 7 bộ texture PBR CC0 Poly Haven; kiểm chứng bằng 49 ảnh thật (bảng P0/P1/P2); sửa sàn/cột/trần theo ảnh thật. |

---

## C. Chuẩn bị môi trường

```bash
# Yêu cầu: Node.js 20+, Chrome (để chạy verify)
npm install
npm run dev        # dev server, cổng 5326
npm run build      # tsc --noEmit && vite build -> dist/
npm run preview    # phục vụ dist/, cổng 4326
npm run verify     # kiểm thử headless Chrome (SwiftShader WebGL2), chụp 8 ảnh QA
```

- `vite.config.ts` đặt alias `three` → `three/webgpu`, nên mọi file đều dùng renderer WebGPU/TSL. Trình duyệt không có WebGPU thì Three tự lùi về WebGL 2.
- `base: './'` để `dist/` chạy được ở bất kỳ thư mục con nào.

---

## D. Kiến trúc mã nguồn

```mermaid
flowchart TD
  main["main.ts (khởi động, vòng lặp render)"] --> model["model.ts buildModels()"]
  model --> raw["buildRawStation()"]
  raw --> deck["deck.ts (sàn ga, thang, thang máy)"]
  raw --> canopy["canopy.ts (mái vòm thép + màng sợi thủy tinh phủ nhựa)"]
  raw --> rails["rails.ts (4 đường ray, PSD, cột điện)"]
  raw --> city["city.ts + cityStreet.ts + cityAtlas.ts (đô thị)"]
  raw --> station["station.ts (sảnh 1F, cổng soát vé, biển báo)"]
  model --> future["future.ts (biến thành 2126)"]
  model --> batch["batch.ts (gộp mesh, atlas, giảm draw call)"]
  main --> train["train.ts (2 đoàn tàu Hitachi dừng đỗ)"]
  main --> life["life.ts (xe, người, đèn, beacon)"]
  main --> optics["optics.ts (SSAO, god-rays, bloom, TAA, ACES)"]
  main --> light["daylight.ts + probes.ts + illumination.ts"]
  main --> walk["walk.ts + nav.ts (đi bộ, va chạm, nhiều tầng)"]
  main --> water["water.ts + waterline.ts (nước 2126, SSR/Planar)"]
  main --> ui["ui.ts + perf.ts + audio.ts"]
```

| Nhóm | File | Vai trò |
|---|---|---|
| Kết cấu ga | `deck.ts`, `canopy.ts`, `rails.ts`, `station.ts` | Sàn hai sân ga đảo ở tầng 2F, mái 17 nhịp (ước lượng, xem P1-2 trong KIEM_CHUNG_ANH_THAT.md), cột nghiêng chữ V ngoài mặt tiền, 4 đường ray khổ 1435 mm, cửa chắn sân ga (PSD), sảnh 1F với cổng AFC, máy bán vé (TVM), phòng vé, kiosk. |
| Thư viện chi tiết | `parts.ts` | `box`, `slab` (hộp vát cạnh), `rod`, `tube`… Mỗi loại hình học chỉ tạo một lần rồi dùng lại. |
| Đô thị | `city.ts`, `cityStreet.ts`, `cityAtlas.ts` | Điện Biên Phủ, cầu Sài Gòn 1 và 2, cầu bộ hành, nhà phố Bình Thạnh, sông Sài Gòn, Landmark 81, Vinhomes, Bitexco, cột điện cao thế, xe máy đậu, hoa giấy. |
| Thời gian | `chronology.ts`, `transit.ts`, `future.ts` | Sóng chuyển 2026 ⇄ 2126 (phím T) và các biến đổi hoang phế. |
| Ánh sáng | `daylight.ts`, `probes.ts`, `illumination.ts`, `materials.ts` | Mặt trời theo giờ, lưới GI 3D (34×14×96 voxel), cubemap PMREM, vật liệu TSL (lão hoá, ướt, rêu). |
| Hậu kỳ | `optics.ts` | SSAO nửa độ phân giải, tia nắng thể tích, bloom, phản chiếu nước, TAA Halton-8, tone-map ACES. |
| Sự sống | `life.ts`, `train.ts`, `dust.ts`, `clouds.ts` | Khoảng 27 InstancedMesh gồm ô tô, xe buýt, xe máy có người lái, 76 người có khớp, đèn xe, đèn hàng không; tàu Hitachi; bụi; mây. |
| Tương tác | `walk.ts`, `nav.ts`, `ui.ts`, `audio.ts`, `perf.ts` | Di chuyển WASD, lên xuống tầng, nhảy theo khu vực, HUD, âm thanh Web Audio, bảng FPS. |

---

## E. Quy trình từng bước

### Bước 1: Thu thập dữ liệu thực tế
1. Tìm thông tin công khai về Ga Tân Cảng (L1-05): ga trên cao, **2 sân ga đảo, 4 đường ray**, mái thép ống trắng với màng căng, nằm cạnh đại lộ Điện Biên Phủ, Vinhomes Central Park và Landmark 81.
2. Lấy các số liệu có công bố: Landmark 81 cao **461,2 m**, Bitexco **262 m**, khổ ray tiêu chuẩn **1435 mm**, tàu Hitachi **3 toa**.
3. Những kích thước chưa có bản vẽ công khai (nhịp mái, độ cao sàn, bố trí sảnh) thì **ước lượng từ ảnh và video**, và ghi rõ trong bảng ở mục F.

### Bước 2: Dựng kết cấu ga (2026)
1. Hệ trục toạ độ: 1 đơn vị = 1 m. Quy ước tầng: **G** = đường phố/tầng trệt (`y = -11,2`), **1F** = sảnh vé (`y = -5,4`), **2F** = ke ga (`y = 0`); ga trên cao không có tầng hầm B1. Mặt sông Sài Gòn ở `y = -12,6`.
2. `deck.ts`: sàn granite, mép an toàn tối màu, gạch xúc giác vàng, rãnh thoát nước, thang bộ, thang cuốn, thang máy kính. Các ô cầu thang và thang máy được đục lỗ trên sàn và đăng ký làm vật cản cho `nav`.
3. `canopy.ts`: cột thép ống có chân đế bắt bu-lông, nút "cây" phân nhánh 4 thanh chống, giàn không gian vòm (chord trên/dưới), giằng gió, xà gồ, máng cáp, đèn LED hắt lên màng sợi thủy tinh phủ nhựa (xuất xứ Nhật Bản theo VnExpress, xuyên sáng), đường seam chia panel lớn cách nhau 16 m, 4 cặp cột nghiêng chữ V mỗi phía ngoài mặt tiền, cột đèn sân ga. Tổng cộng 17 nhịp — số nhịp là ước lượng: đếm seam panel trên ảnh flycam (W-06, V24-02, V22-06) cho khoảng 9–13 vệt chia panel, chưa đủ chắc để chốt số nhịp kết cấu, xem P1-2 trong `KIEM_CHUNG_ANH_THAT.md`.
4. `rails.ts`: ray bê tông (không đá ba-lát), ray hàn liền UIC60, kẹp ray đàn hồi mỗi 0,65 m, balise CBTC, cột điện tiếp xúc, ghi chuyển hướng, trụ chắn cuối ray. PSD gồm cánh cửa inox và kính, tủ motor, nhãn số cửa.
5. `station.ts`: cổng soát vé AFC (2 cụm × 5 cổng), 6 máy bán vé, phòng vé, kiosk 24H, sơ đồ tuyến 14 ga, biển lối ra, đồng hồ LED, ghế, bình PCCC.

### Bước 3: Dựng đô thị xung quanh
1. `cityStreet.ts`: mặt đất châu thổ, sông, đại lộ nhiều làn có vạch sơn, giao lộ và đèn tín hiệu, vỉa hè, cầu Sài Gòn 1 và 2 đi song song, trụ chữ V của cầu cạn metro, cầu bộ hành, cột điện cao thế, bãi xe, xe máy đậu, hàng quán vỉa hè.
2. `cityAtlas.ts`: atlas mặt tiền vẽ bằng canvas, gồm cửa cuốn, mặt tiền tiệm sáng đèn, gạch bông gió, cửa sổ có rèm, vệt nước mưa.
3. `city.ts`: dãy nhà phố hai bên Điện Biên Phủ, khu Thảo Điền, bờ kè sông, sà lan, và đường chân trời gồm Landmark 81, 16 tháp Vinhomes, Bitexco, Pearl Plaza, Saigon Pearl.

### Bước 4: Vật liệu và texture
- Texture PBR CC0 của Poly Haven ở `public/textures/pbr/*.webp`: 7 bộ (bê tông, granite, sàn porcelain, nhựa đường, gạch vỉa hè, mái tôn sóng, kim loại), mỗi bộ diffuse/normal/roughness 1K, chiếu theo tọa độ thế giới qua `userData.pbr`; bảng áp dụng và nguồn tại `docs/PBR_TEXTURES.md`.
- Texture tạo bằng AI ở `public/textures/*.webp`: granite, bê tông, nhựa đường (có normal map), rêu, gỉ sét, bầu trời hoàng hôn và bầu trời mùa mưa. Poster ở `public/station/`.
- Phần còn lại sinh bằng code: hoạ tiết atlas, biển báo song ngữ, bảng LED, hoa giấy (canvas alpha-cutout).
- `materials.ts`: vật liệu TSL có kênh `age` (lão hoá theo năm), độ ướt, phủ rêu. Vật liệu có `userData.noAge` thì không bị lão hoá.

### Bước 5: Gộp lưới (batching) để giữ hiệu năng
- `batch.ts` duyệt cây scene và gộp các mesh tĩnh theo `material + shadow + vị trí trên/dưới cầu cạn`. Mesh dùng atlas được gom theo texture.
- Kết quả: hàng chục nghìn mesh nhỏ còn lại khoảng 400 draw call.
- Cảnh 2126 được dựng thành một bản riêng (`future.ts` biến đổi trước khi gộp), nên chuyển năm diễn ra tức thì.

### Bước 6: Ánh sáng và 3 chế độ thời gian
- `daylight.ts` có 3 chế độ: **Sáng 07:30**, **Chiều 17:26**, **Tối 20:30**, phím 1/2/3 hoặc L để xoay vòng. Chuyển chế độ chạy hiệu ứng timelapse ~4,5 giây (smoothstep): toàn bộ uniform ánh sáng, hướng nắng quét vòng cung nâng cao giữa chừng, màu/mật độ sương mù, exposure và đồng hồ HUD nội suy từ trạng thái đang hiển thị sang đích — bấm đổi giữa chừng thì chuyển tiếp từ trạng thái hiện tại, không nhảy; `__setTime` của verify vẫn áp tức thì. Mỗi chế độ có hướng nắng, màu trời, mật độ sương mù và cường độ emissive riêng (đèn đường, cửa sổ, LED Landmark 81).
- `probes.ts`: lưới GI 3D giải tích, mô phỏng ánh sáng lọt dưới mái, ánh sáng hắt từ granite và sông, ánh hoàng hôn phía tây.
- `illumination.ts`: cubemap môi trường 256 px (PMREM) cho phản chiếu kim loại và kính.

### Bước 7: Hậu kỳ điện ảnh (`optics.ts`)
Thứ tự các pass: chuyển depth sang dạng tuyến tính → SSAO 16 mẫu ở nửa độ phân giải → tia nắng thể tích 14 bước ở 1/4 độ phân giải → bloom → ghép phản chiếu nước (2126) → TAA Halton-8 (có reprojection cho tàu chạy) → film grade + ACES.

### Bước 8: Năm 2126 (giả tưởng)
- Phím **T** phát sóng chuyển thời gian (`chronology.ts`).
- `future.ts`: mái bạt rách, cáp điện võng, mảnh vỡ, rễ đa, dây leo, dương xỉ, tàu Hitachi phủ rêu.
- `water.ts` + `waterline.ts`: vũng nước trên sân ga và mặt nước ngập ở đường phố (`y = -7,85`, chỉ tô bằng shader, không có mesh che). Phím **F** đổi phản chiếu giữa **SSR** và **Planar**. Có gợn sóng theo bước chân và lục bình trôi.

### Bước 9: Lớp "Sài Gòn sống" (`life.ts`)
- **Xe**: 36 ô tô, 8 xe buýt Metro xanh, 28 xe máy có người lái. Thân xe dựng bằng cách đùn (extrude) biên dạng nhìn ngang, nên có hình khí động học. Đèn pha và đèn hậu là instanced emissive.
- **Người**: 76 người. Đầu có 3 kiểu (tóc ngắn, tóc dài, đội mũ). Thân dựng bằng loft nhiều tiết diện elip. Tay chân có 4 khớp (vai, khuỷu, hông, gối), di chuyển theo chu kỳ bước đi. Có 34 ba lô, 8 nón lá cho người bán hàng, và các tư thế đứng chờ tự nhiên.
- **Đèn**: đèn hàng không đỏ nhấp nháy trên đỉnh các toà nhà (tự dò vật liệu đỏ phát sáng), đèn đường, quán vỉa hè có bóng đèn treo.
- Toàn bộ dùng InstancedMesh, mỗi loại bộ phận chỉ tốn 1 draw call.

### Bước 10: Tương tác
- `walk.ts`: điều khiển WASD/chuột/cảm ứng, Shift để chạy, C để ngồi. Phím 5–8 nhảy khu vực: **2F Ke ga · 1F Sảnh vé · Cầu bộ hành · Đường phố G**.
- `nav.ts`: lưới điều hướng nhiều tầng, vật cản, chuyển tầng qua thang.
- `ui.ts`: HUD chọn giờ, khu vực, vị trí hiện tại; bảng FPS (phím P).

### Bước 11: Kiểm thử tự động (`scripts/verify.mjs`)
1. Chạy `vite preview`, rồi mở headless Chrome với SwiftShader WebGL2.
2. Chờ trang báo `ready`. Đo **draws/tris năm 2026** và báo lỗi nếu vượt 460 / 800K.
3. Chụp 8 tư thế QA:

| Ảnh | Vị trí | Giờ |
|---|---|---|
| qa-1 | Sân ga 2F | Chiều |
| qa-2 | Công viên bờ sông, đường phố G | Sáng |
| qa-3 | Cầu bộ hành | Tối |
| qa-4 | Sảnh vé 1F | Chiều |
| qa-5 | Phố ẩm thực vỉa hè G | Tối |
| qa-6 | Giao lộ dưới cầu bộ hành | Sáng |
| qa-7 | Sân ga năm 2126, phản chiếu SSR | — |
| qa-8 | Cầu bộ hành năm 2126, phản chiếu Planar | — |

4. Bất kỳ `pageerror`, `console.error` hoặc HTTP ≥ 400 nào đều làm verify thất bại.
5. **Bắt buộc mở xem cả 8 ảnh bằng mắt** trước khi commit.

### Bước 12: Phát hành
- Commit cục bộ trên `main`. Chỉ push khi chủ dự án yêu cầu.
- Chạy lại preview ở cổng 4326, và kiểm tra hash bundle đang phục vụ khớp với `dist/`.

---

## F. Bảng kiểm chứng: thật, ước lượng, hay giả tưởng

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Ga trên cao, 2 sân ga đảo, 4 đường ray | ✅ Thật | Theo hình ảnh và thông tin công khai của Tuyến 1. |
| Mái thép ống trắng + màng sợi thủy tinh phủ nhựa (Nhật Bản) | ✅ Thật (hình thái + vật liệu) | Số nhịp (17) và kích thước 137,5 × 46 m là **ước lượng** từ ảnh; seam panel trên ảnh flycam chưa đủ chắc để chốt số nhịp (P1-2). |
| Cửa chắn sân ga nửa chiều cao, gạch xúc giác vàng | ✅ Thật | Số cửa và khoảng cách cửa là ước lượng theo chiều dài tàu. |
| Khổ ray 1435 mm, ray bê tông không đá ba-lát | ✅ Thật | Đúng tiêu chuẩn của Tuyến 1. |
| Tàu Hitachi 3 toa, sơn trắng–xanh | ✅ Thật | Chiều dài 61,5 m trong mô hình là xấp xỉ. |
| Bố trí sảnh 1F (cổng AFC, TVM, phòng vé, kiosk) | ⚠️ Ước lượng | Có các hạng mục này trên thực tế, nhưng vị trí chính xác chưa có bản vẽ công khai. |
| Cầu bộ hành nối ga | ✅ Thật (có tồn tại) | Ảnh thật: mái phẳng/một dốc kim loại, lan can song dọc inox, không hoa giấy (P0-3 trong KIEM_CHUNG_ANH_THAT.md). |
| Landmark 81 (461,2 m, bó 36 ống), Bitexco (262 m) | ✅ Thật | Số liệu công bố. Vị trí trên bản đồ là xấp xỉ. |
| Cầu Sài Gòn 1 và 2, sông Sài Gòn, Điện Biên Phủ | ✅ Thật (vị trí tương đối) | Khoảng cách đã được nén cho vừa khung cảnh. |
| Nhà phố, hàng quán, người, xe | 🎨 Minh hoạ | Đại diện cho đời sống Bình Thạnh, không tương ứng với từng căn nhà thật. |
| Toàn bộ cảnh năm 2126 | 🎨 Giả tưởng có chủ đích | Ngập nước, cây mọc, tàu bỏ hoang. |

> [!IMPORTANT]
> Muốn nâng mức "⚠️ Ước lượng" thành "✅ Thật" thì cần **bản vẽ kết cấu chính thức** của MAUR (Ban Quản lý Đường sắt đô thị TP.HCM) hoặc số đo tại hiện trường. Mô hình hiện tại **chưa** đối chiếu với bản vẽ thi công.

---

## G. Sự cố đã gặp và cách xử lý

| Vấn đề | Nguyên nhân | Cách xử lý |
|---|---|---|
| Người trông "như lego" | Dựng bằng hộp và trụ đơn giản | Viết lại `life.ts`: thân loft, tay chân 4 khớp, 3 kiểu đầu, giày, ba lô. |
| Xe "chán" | Thân xe là khối hộp | Đùn biên dạng thân xe; xe máy có yếm chữ S, chắn bùn, đèn pha. |
| Cả người lái xe máy bị đổi màu | `setColorAt` tô màu lên cả mesh | Tách thành 2 mesh: thân (có tô màu) và phụ kiện (giữ màu thật). |
| Hoa trên cầu bộ hành là ô vuông hồng | Dùng quad màu đặc | Đổi sang texture hoa giấy alpha-cutout, dựng thành cặp sprite chéo nhau. |
| Năm 2126: tấm rêu đục và mái bãi xe lòi lên mặt nước | Có mesh `floodSheet` đục, mái bãi xe nằm trên mặt nước | Bỏ `floodSheet`, tô mặt nước bằng shader ở `y = -7,85` có SSR. Mái bãi xe ở -8,35 nên nằm dưới mặt nước. |
| Cây đâm xuyên mái cầu bộ hành | Cây trong bồn cao hơn mái | Bỏ 5 cây trong bồn trên cầu bộ hành. |
| Vượt ngân sách tam giác (1,11M, rồi 918K, rồi 871K) | Người, xe và xe đậu đã được điêu khắc chi tiết hơn | Hộp vát cạnh nhỏ dùng 44 tam giác thay vì 108 (nhìn không khác); bớt khớp cầu; giảm segment; xe máy đậu tối đa 80 chiếc. Kết quả: **776K**. |
| Verify bị quá thời gian | Mỗi tư thế chờ quá nhiều khung hình | Chỉ chờ 1 khung hình mỗi tư thế, tỉa bớt cây năm 2126. |

---

## H. Cách làm việc với nhiều agent (subagent)

Đợt đại tu `9c065e3` chia việc cho 4 agent chạy song song, mỗi agent phụ trách một nhóm file riêng để không ghi đè lên nhau:

1. **Shader và hệ thời gian trong ngày**: `daylight.ts`, `materials.ts`, `water.ts`, `optics.ts`.
2. **Kiến trúc ga 1:1 và cảnh hoang phế 2126**: `deck.ts`, `canopy.ts`, `rails.ts`, `station.ts`, `future.ts`.
3. **Đô thị theo GIS, cầu bộ hành, hai cầu song song, đường chân trời**: `city.ts`, `cityStreet.ts`, `cityAtlas.ts`.
4. **Hai đoàn tàu Hitachi dừng đỗ và lớp Sài Gòn sống**: `train.ts`, `life.ts`, `nav.ts`.

Agent điều phối gộp kết quả, chạy build và verify, xem ảnh QA rồi commit.

---

## I. Phím điều khiển

| Phím | Chức năng |
|---|---|
| Click / kéo chuột | Bắt đầu và nhìn quanh |
| WASD, Shift, C | Đi, chạy, ngồi |
| 1 / 2 / 3, L | Sáng / Chiều / Tối, xoay vòng giờ |
| 5 / 6 / 7 / 8 | 2F Ke ga / 1F Sảnh vé / Cầu bộ hành / Đường phố G |
| T | Chuyển 2026 ⇄ 2126 |
| F | Đổi phản chiếu SSR / Planar (năm 2126) |
| M, P, H, R | Tắt tiếng, bảng FPS, ẩn hướng dẫn, đặt lại |

---

## J. Checklist khi mở rộng (dùng cho lần sau)

- [ ] Có số liệu thật hoặc ảnh tham chiếu chưa? Ghi vào bảng ở mục F.
- [ ] Đối tượng lặp nhiều lần đã dùng `InstancedMesh` hoặc đi qua `batch.ts` chưa?
- [ ] Hình học dùng chung qua `parts.ts`, segment vừa đủ (vật nhỏ thì 5–8 segment).
- [ ] Không thêm đèn point/spot; dùng emissive + `alwaysLit`.
- [ ] `npm run build` → `npm run verify` → xem 8 ảnh QA → commit cục bộ.
- [ ] Ghi số draw/tris của lần verify mới nhất vào mô tả commit.

**Kết quả verify gần nhất:** checkpoint `9eb8c0b` build đạt; chạy thật trên devbox-6 (SwiftShader) năm 2026 có **425 draw call / 776K tam giác**, chụp QA 1–7, QA 8 chưa chụp kịp do timeout. Đợt sửa P0/P1 sau checkpoint cần verify lại đủ 8 ảnh QA trên máy có Chrome thật trước khi commit.
