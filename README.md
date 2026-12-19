# Ga Tân Cảng (L1-05) — Metro TP.HCM 3D (`2026` ⇄ `2126`)

Trải nghiệm tương tác góc nhìn thứ nhất trên trình duyệt bằng **Three.js (`three/webgpu` + TSL)** tái tạo **Ga Tân Cảng (L1-05)** — nhà ga trên cao lớn nhất của **Tuyến Metro số 1 TP.HCM (Bến Thành – Suối Tiên)** tại hai cột mốc thời gian: năm **2026** với ba chế độ sáng/chiều/tối và mùa mưa nhiệt đới ngập nước năm **2126**. Người chơi đi bộ được nhiều tầng: đường phố tầng **G**, sảnh vé **1F**, ke ga **2F** và cầu bộ hành.

*(First-person interactive Three.js experience recreating **Tan Cang Station (L1-05)**, the largest elevated station on Ho Chi Minh City Metro Line 1, across morning/sunset/night 2026 and flooded tropical 2126, walkable across ground (G), concourse (1F), platform (2F) and skybridge levels.)*

**▶ Chơi trực tiếp / Live demo: https://tancang.leadsfinder.vn/**

## Thông tin repo / Repository

| Mục | Nội dung |
|---|---|
| Tên dự án | `saigon-platform` — Ga Tân Cảng (L1-05) 3D, `2026` ⇄ `2126` |
| Demo trực tiếp | https://tancang.leadsfinder.vn/ |
| Cảm hứng | [`norio/tokyo-platform`](https://github.com/norio/tokyo-platform) (Nhật Bản, MIT) — kiến trúc kỹ thuật ga 3D góc nhìn thứ nhất trên trình duyệt; dự án này tái tạo ga Việt Nam theo ảnh thật, không dùng mã nguồn/asset của repo gốc |
| Công nghệ | Three.js 0.187 (`three/webgpu` + TSL, lùi WebGL 2), TypeScript 5, Vite 6, Playwright (kiểm thử), texture PBR CC0 Poly Haven + texture ảnh thật trích từ ảnh tham chiếu |
| Yêu cầu | Node.js 20+, trình duyệt hỗ trợ WebGPU hoặc WebGL 2 |
| Giấy phép | MIT (xem `LICENSE`; texture Poly Haven CC0; texture ảnh thật phái sinh từ ảnh tham chiếu — xem cảnh báo giấy phép trong `docs/PHOTO_TEXTURES.md`) |
| Kiểm chứng | Đối chiếu 49 ảnh thật Ga Tân Cảng — [`docs/KIEM_CHUNG_ANH_THAT.md`](docs/KIEM_CHUNG_ANH_THAT.md); quy trình xây dựng A–Z — [`docs/QUY_TRINH_XAY_DUNG_A-Z.md`](docs/QUY_TRINH_XAY_DUNG_A-Z.md) |
| Chia sẻ mạng xã hội | Thẻ Open Graph/Twitter + ảnh `public/og-image.jpg` (1200×630) đã gắn trong `index.html` |

*Inspired by Japan's [`norio/tokyo-platform`](https://github.com/norio/tokyo-platform) (MIT): a first-person 3D station in the browser. This project recreates a Vietnamese station from real photos with its own code and assets.*

---

## Tính năng nổi bật / Highlights

* **Kiến trúc Ga Tân Cảng (`L1-05`) thực tế**:
  * Cấu trúc **2 sân ga đảo – 4 làn ray trên cao** (`src/deck.ts`, `src/rails.ts`); chỉ **ke ga 2 (đi Bến Thành) và ke ga 3 (đi Suối Tiên)** ở hai làn ray trong khai thác, ke 1 và 4 là làn ngoài chờ kết nối Metro số 5.
  * **Mái vòm thép ống uốn cong màu trắng phủ màng sợi thủy tinh phủ nhựa** (vật liệu xuất xứ Nhật Bản theo VnExpress), có đường seam chia panel lớn và các cặp cột nghiêng chữ V lớn ngoài mặt tiền (`src/canopy.ts`).
  * Hệ thống **cửa chắn sân ga nửa chiều cao (PSD)**, gạch dẫn hướng vàng cho người khiếm thị, cầu thang, thang cuốn và thang máy nối ke ga 2F xuống sảnh vé 1F và đường phố tầng G.
  * Hệ thống **biển báo song ngữ Việt / Anh**, bảng LED lịch tàu sống `L1 Bến Thành` / `L1 BX Suối Tiên` (chuyến kế tiếp, đếm ngược, trạng thái tàu), bảng chỉ dẫn lối ra màu vàng, sơ đồ 14 ga tuyến Metro số 1, máy bán nước và ghế chờ inox (`src/station.ts`).
* **Cảnh quan Sài Gòn & Đoàn tàu Hitachi (`src/city.ts`, `src/train.ts`)**:
  * Đường chân trời với **Landmark 81**, **Vinhomes Central Park**, **Bitexco**, **Sông Sài Gòn**, **Cầu Sài Gòn**, đại lộ Điện Biên Phủ / Võ Nguyên Giáp và **cầu bộ hành** nối hai phía đường.
  * Đoàn tàu **Hitachi Metro số 1 (3 toa màu xanh dương – trắng)** chạy theo **biểu đồ thật áp dụng 02/12/2026** (Quyết định 1848/QĐ-TTQLGTCC 01/12/2026, đến hết 31/12/2026): mặc định đồng hồ ga chạy **giờ thật Việt Nam** đúng tốc độ thật (bấm Sáng/Chiều/Tối thì đồng hồ x60 chỉ trên màn của người đó), tàu hai chiều vào ke 2/ke 3 đúng phút lịch qua Tân Cảng, PSD mở/đóng đồng bộ, bảng LED ở ke ga và sảnh hiện chuyến kế tiếp thật; nguồn lịch, phần suy ra và giới hạn tại [`docs/LICH_TAU.md`](docs/LICH_TAU.md).
* **Chuyển đổi niên đại `2026` ⇄ `2126` (`T`) & Phản chiếu nước (`F`)**:
  * Bấm **`T`** để kích hoạt sóng chuyển thời gian (`src/chronology.ts`) biến nhà ga thành khung cảnh 100 năm sau: mái bạt rách đón nắng nhiệt đới, đoàn tàu Hitachi phủ rêu nằm yên giữa lòng ray ngập nước, **rễ cây đa**, dây leo, dương xỉ, **lục bình trôi**, đàn cá bơi (`src/future.ts`).
  * Bấm **`F`** ở năm `2126` để chuyển đổi tức thì giữa phản chiếu mặt nước **SSR** (Screen-Space Reflections) và **Planar** (gương phẳng theo thời gian thực), kèm gợn sóng bước chân tương tác (`src/water.ts`, `src/waterline.ts`).
* **Giờ thật, ba mốc giờ riêng & lớp "Sài Gòn sống"**:
  * Mặc định ga chạy **giờ thật Việt Nam** (ánh sáng/tàu/bảng LED theo giờ thật, mọi người giống nhau). Phím **`1`/`2`/`3`** hoặc **`L`** chuyển **Sáng 07:30 / Chiều 17:26 / Tối 20:30** bằng **timelapse ~4,5 giây** — chỉ trên màn hình của người bấm; nút **Giờ thật** quay lại đồng hồ thật (`src/daylight.ts`, `src/illumination.ts`, `src/schedule.ts`).
  * **Realtime nhiều người:** người truy cập khác xuất hiện như **model người 3D đầy đủ** đi lại trong ga (màu áo/kiểu tóc riêng, tên tự đặt trên đầu, không cần tài khoản), đồng bộ vị trí/tư thế 10 lần/giây qua WebSocket `/realtime`; kiến trúc, giao thức, riêng tư và cách deploy tại [`docs/REALTIME.md`](docs/REALTIME.md).
  * Xe cộ, người đi lại, hàng quán vỉa hè và đèn đường sống động quanh ga (`src/life.ts`), toàn bộ dùng InstancedMesh để giữ ngân sách hiệu năng.
* **Texture PBR CC0, ánh sáng GI 3D & Âm thanh Web Audio (`src/textures.ts`, `src/probes.ts`, `src/materials.ts`, `src/audio.ts`)**:
  * Bề mặt chính (bê tông, granite, sàn porcelain, nhựa đường, gạch vỉa hè, mái tôn, kim loại) dùng bộ **PBR CC0 của Poly Haven**, chiếu theo tọa độ thế giới; chi tiết tại [`docs/PBR_TEXTURES.md`](docs/PBR_TEXTURES.md). Mặt tiền, biển hiệu, màng mái, PSD, cổng AFC, quầy thông tin, sàn và cột ốp dùng thêm **texture trích từ ảnh thật của ga** (nắn phối cảnh, khử ám sáng, tile liền mạch); chi tiết và cảnh báo giấy phép tại [`docs/PHOTO_TEXTURES.md`](docs/PHOTO_TEXTURES.md). Lưới GI 3D (`Data3DTexture`), bầu trời và âm thanh (tiếng gió, tiếng tàu chạy, tiếng bước chân trên đá khô / vũng nước, tiếng chim nhiệt đới) tạo bằng code, hỗ trợ cả **WebGPU** và **WebGL 2**.
  * Mô hình được đối chiếu với 49 ảnh thật của ga; bảng chỗ sai theo ưu tiên và nguồn ảnh tại [`docs/KIEM_CHUNG_ANH_THAT.md`](docs/KIEM_CHUNG_ANH_THAT.md).

---

## Điều khiển / Controls

| Phím / Thao tác | Chức năng | Action |
|---|---|---|
| **Click / Kéo chuột** | Bắt đầu & nhìn quanh | Start & look around |
| **`WASD`** / Stick | Di chuyển nhiều tầng G / 1F / 2F / cầu bộ hành | Walk across G / 1F / 2F / skybridge |
| **`1` / `2` / `3`, `L`** | Sáng 07:30 / Chiều 17:26 / Tối 20:30 trên màn của bạn (timelapse ~4,5 giây); nút **Giờ thật** về giờ thật Việt Nam | Morning / sunset / night on your screen only; **Real time** button returns to the real Vietnam clock |
| **`5` / `6` / `7` / `8`** | Nhảy khu vực 2F Ke ga / 1F Sảnh vé / Cầu bộ hành / Đường phố G | Jump to platform / concourse / skybridge / street |
| **`Shift`** | Đi nhanh | Walk faster |
| **`C`** | Ngồi thấp | Crouch |
| **`T`** | Chuyển đổi năm `2026` ⇄ `2126` | Switch between 2026 & 2126 |
| **`F`** | Đổi phản chiếu nước (`SSR` / `Planar`) ở `2126` | Toggle SSR / Planar water in 2126 |
| **`M`** | Tắt / Bật âm thanh | Mute / Unmute audio |
| **`P`** | Hiện / Ẩn bảng thông số FPS & Draw calls | Toggle performance overlay |
| **`H`** | Hiện / Ẩn thanh hướng dẫn | Toggle controls hint |
| **`R`** | Đặt lại vị trí & thời gian ban đầu | Restart experience |

---

## Chạy cục bộ / Local Development

Yêu cầu Node.js 20+ và trình duyệt hỗ trợ WebGL 2 hoặc WebGPU:

```bash
npm install
npm run dev
```

Build production & kiểm thử tự động trên headless Chrome:

```bash
npm run build
npm run verify
node scripts/test-schedule.mjs   # lịch tàu + đồng hồ giờ thật/preset
node server/test-realtime.mjs    # relay realtime 2 client giả lập
node server/realtime.mjs         # server realtime cục bộ ws://127.0.0.1:8787/realtime
```

---

## Tham khảo & Bản quyền / Credits & License

* Lấy cảm hứng kiến trúc kỹ thuật từ [`norio/tokyo-platform`](https://github.com/norio/tokyo-platform) (MIT License).
* Texture PBR: [Poly Haven](https://polyhaven.com) (CC0 1.0), liệt kê từng bộ trong [`docs/PBR_TEXTURES.md`](docs/PBR_TEXTURES.md). Ảnh tham chiếu kiểm chứng: nguồn và giấy phép từng ảnh trong `docs/refs-tancang/sources.md`; texture phái sinh từ ảnh báo chí cần chốt quyền trước khi phát hành (xem `docs/PHOTO_TEXTURES.md`).
* Model người 3D (hành khách + người truy cập realtime ở gần): Quaternius, Ultimate Modular Men/Women Pack qua [Poly Pizza](https://poly.pizza) (CC0 1.0), chi tiết từng model và xử lý file tại [`docs/PEOPLE_MODELS.md`](docs/PEOPLE_MODELS.md).
* Đường xá, footprint nhà, sông/kênh, công viên và tuyến metro trong bán kính 5 km quanh ga dựng từ dữ liệu **© OpenStreetMap contributors** theo giấy phép **ODbL 1.0** (https://www.openstreetmap.org/copyright); file tĩnh `public/data/osm-city.json.gz` tạo bằng `scripts/osm_build.py`, chi tiết độ chính xác tại mục 7 của [`docs/DOI_CHIEU_GOOGLE_MAPS.md`](docs/DOI_CHIEU_GOOGLE_MAPS.md). Phần dữ liệu OSM giữ giấy phép ODbL, không thuộc MIT của mã nguồn.
* Phát hành theo giấy phép **MIT License** ([`LICENSE`](LICENSE)).
