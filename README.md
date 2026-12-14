# Ga Tân Cảng (L1-05) — Metro TP.HCM 3D (`2026` ⇄ `2126`)

Trải nghiệm tương tác góc nhìn thứ nhất trên trình duyệt bằng **Three.js (`three/webgpu` + TSL)** tái tạo **Ga Tân Cảng (L1-05)** — nhà ga trên cao lớn nhất của **Tuyến Metro số 1 TP.HCM (Bến Thành – Suối Tiên)** tại hai cột mốc thời gian: hoàng hôn năm **2026** và mùa mưa nhiệt đới ngập nước năm **2126**.

*(First-person interactive Three.js experience recreating **Tan Cang Station (L1-05)**, the largest elevated station on Ho Chi Minh City Metro Line 1, across sunset 2026 and flooded tropical 2126.)*

---

## Tính năng nổi bật / Highlights

* **Kiến trúc Ga Tân Cảng (`L1-05`) thực tế**:
  * Cấu trúc **2 sân ga đảo – 4 làn ray trên cao** (`src/deck.ts`, `src/rails.ts`).
  * **Mái vòm thép ống uốn cong màu trắng & bạt căng PVDF trắng** đặc trưng (`src/canopy.ts`).
  * Hệ thống **cửa chắn sân ga nửa chiều cao (PSD)** bằng inox & kính cường lực viền xanh Metro, gạch dẫn hướng vàng cho người khiếm thị, cầu thang & thang máy kính xuống sảnh B1.
  * Hệ thống **biển báo song ngữ Việt / Anh**, bảng LED lịch tàu `L1 Bến Thành` / `L1 BX Suối Tiên`, bảng chỉ dẫn lối ra màu vàng, sơ đồ 14 ga tuyến Metro số 1, máy bán nước và ghế chờ inox (`src/station.ts`).
* **Cảnh quan Sài Gòn & Đoàn tàu Hitachi (`src/city.ts`, `src/train.ts`)**:
  * Đường chân trời với **Landmark 81**, **Vinhomes Central Park**, **Bitexco**, **Sông Sài Gòn**, **Cầu Sài Gòn**, đại lộ Điện Biên Phủ / Võ Nguyên Giáp và **cầu bộ hành mái vòm**.
  * Đoàn tàu **Hitachi Metro số 1 (3 toa màu xanh dương – trắng)** chạy ngang sân ga kèm âm thanh khớp ray stereo.
* **Chuyển đổi niên đại `2026` ⇄ `2126` (`T`) & Phản chiếu nước (`F`)**:
  * Bấm **`T`** để kích hoạt sóng chuyển thời gian (`src/chronology.ts`) biến nhà ga thành khung cảnh 100 năm sau: mái bạt rách đón nắng nhiệt đới, đoàn tàu Hitachi phủ rêu nằm yên giữa lòng ray ngập nước, **rễ cây đa**, dây leo, dương xỉ, **lục bình trôi**, đàn cá bơi (`src/future.ts`).
  * Bấm **`F`** ở năm `2126` để chuyển đổi tức thì giữa phản chiếu mặt nước **SSR** (Screen-Space Reflections) và **Planar** (gương phẳng theo thời gian thực), kèm gợn sóng bước chân tương tác (`src/water.ts`, `src/waterline.ts`).
* **Ánh sáng GI 3D & Âm thanh Web Audio (`src/probes.ts`, `src/materials.ts`, `src/audio.ts`)**:
  * Toàn bộ texture PBR, lưới GI 3D (`Data3DTexture`), bầu trời và âm thanh (tiếng gió, tiếng tàu chạy, tiếng bước chân trên đá khô / vũng nước, tiếng chim nhiệt đới) được tạo hoàn toàn bằng code (`100% procedural`), hỗ trợ cả **WebGPU** và **WebGL 2**.

---

## Điều khiển / Controls

| Phím / Thao tác | Chức năng | Action |
|---|---|---|
| **Click / Kéo chuột** | Bắt đầu & nhìn quanh | Start & look around |
| **`WASD`** / Stick | Di chuyển trên sân ga | Walk around platform |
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
```

---

## Tham khảo & Bản quyền / Credits & License

* Lấy cảm hứng kiến trúc kỹ thuật từ [`norio/tokyo-platform`](https://github.com/norio/tokyo-platform) (MIT License).
* Phát hành theo giấy phép **MIT License** ([`LICENSE`](LICENSE)).
