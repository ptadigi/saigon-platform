# Kiểm chứng mô hình Ga Tân Cảng bằng ảnh thật (lane A)

Ngày lập: 18/12/2026. Phạm vi: đối chiếu mô hình hiện tại (kể cả thay đổi chưa commit ở `src/deck.ts`, `src/materials.ts`, textures) với ảnh thật Ga Tân Cảng. Không sửa code trong đợt này.

## 1. Bộ ảnh tham chiếu

49 ảnh thu nhỏ ≤800px, tổng 3,9 MB, tại `docs/refs-tancang/` (mã ảnh dùng trong báo cáo này là tên file không đuôi). Nguồn chi tiết từng ảnh (URL trang, URL ảnh, giấy phép): `docs/refs-tancang/sources.md` + `sources.json`.

| Nguồn | Số ảnh | Mã | Ghi chú |
|---|---:|---|---|
| Wikimedia Commons | 14 | W-01…W-14 | CC0 / CC BY 4.0 / CC BY-SA 4.0, ghi từng ảnh |
| VnExpress (17/12/2024 + bản EN 13/10/2022) | 23 | V24-01…12, V22-01…11 | Báo chí, chỉ tham chiếu nội bộ |
| Tuổi Trẻ (11/10/2022 + 24/12/2024) | 10 | T22-01…08, T24-01…02 | Báo chí, chỉ tham chiếu nội bộ |
| Znews (05/01/2026) | 2 | Z26-01…02 | Z26-02 là **phối cảnh render** thang máy, không phải ảnh thật |

Ảnh báo chí không tái sử dụng thương mại và không đưa vào sản phẩm phát hành. Ảnh 2022 là giai đoạn thi công (93%), chỉ dùng cho kết cấu/vật liệu thô; màu hoàn thiện lấy theo ảnh 12/2024–2025.

Mô hình đối chiếu: `README.md`, `docs/QUY_TRINH_XAY_DUNG_A-Z.md`, `previews/qa-*.png`, `previews-local/qa-1.png` + `qa-7.png` (bản build mới nhất, đã gồm sửa chưa commit), và code `src/deck.ts`, `canopy.ts`, `rails.ts`, `station.ts`, `city.ts`, `cityStreet.ts`, `train.ts`.

Số liệu công bố dùng làm mốc (VnExpress 17/12/2024): ga dài **137 m**, rộng **46 m**, cao **32 m**; mái vòm trắng **6.200 m²** bằng **màng sợi thủy tinh phủ nhựa xuất xứ Nhật Bản**; mái nhô ra ngoài **5 m**; hông ga để hở; 4 làn tàu (duy nhất trên tuyến, chờ kết nối Metro số 5); 24 trụ đèn chùm ở tầng ke ga; 3 thang máy, 3 thang cuốn, 6 thang bộ; bãi xe tầng trệt ~350 xe máy; cầu đi bộ 2 lối lên xuống trên đường Điện Biên Phủ.

## 2. Đã sửa trong thay đổi chưa commit — không sửa trùng

Các mục sau agent trước đã sửa theo ảnh thật (thấy trong code + `previews-local/qa-1.png`), đợt sau **không làm lại**, chỉ kiểm chứng lại khi build:

| Hạng mục | Trạng thái trong code | Ảnh thật đối chiếu |
|---|---|---|
| Sàn ke ga 2F porcelain be cát khổ lớn (≈ #c0a891, code dùng 0xd6c2a8, tile 1,2×0,6) | ✅ Đã sửa `deck.ts:65-66` | V24-04/05, T24-01, W-07: sàn be sáng khổ lớn — khớp |
| Sàn sảnh 1F porcelain 600×600 xám ấm | ✅ Đã sửa `deck.ts:69-70` | V24-07/08/09, W-08: sàn be/xám sáng — khớp về tông |
| Plaza tầng trệt granite xám | ✅ Đã sửa `deck.ts:71-72` | V24-11: sân xám — khớp |
| Cột 1F ốp kim loại navy-charcoal + lightbox trắng | ✅ Đã sửa `deck.ts:600`, `columnCladMat` 0x262b33 | V24-08/09, W-08: cột vuông sẫm + panel sáng — khớp |
| Trần treo 1F panel trắng + downlight tròn | ✅ Đã sửa `deck.ts:753-760`, `materials.ts:591` finish `ceiling` | V24-07/08/09: trần panel sáng, downlight — khớp (tông thật hơi ấm/be hơn trắng lạnh, xem P2-3) |
| Màng mái xuyên sáng, nắng truyền xuống mặt dưới | ✅ Đã sửa `materials.ts:296` | V22-06, T22-01, W-06: mái sáng ấm khi có đèn/nắng — khớp hiệu ứng; **tên vật liệu vẫn sai** (xem P1-1) |

## 3. Chỗ sai / chưa khớp theo ưu tiên

Cột "Chắc chắn" = thấy rõ trong ảnh thật; "Suy đoán" = ước lượng từ ảnh, cần bản vẽ/đo hiện trường để chốt.

### P0 — sai nhận diện ga, sửa trước

| # | Hạng mục | Thực tế trong ảnh thật | Mô hình hiện tại | Đề xuất sửa cụ thể | Chắc chắn? |
|---|---|---|---|---|---|
| P0-1 | Ke ga khai thác: chỉ ke **2** (đi Bến Thành) và ke **3** (đi Suối Tiên) ở 2 làn ray trong; ke 1 và 4 là làn ngoài chờ tuyến 5/đỗ ram không khai thác | PID sảnh chỉ hiện "2 Bến Thành / 3 Bến xe Suối Tiên" (V24-07); bảng sơ đồ ghi "L1 2 đi Bến Thành" (W-01); tàu dừng làn trong (T24-01, V24-06) | `station.ts:846-849`: signT1 "1 Đi Suối Tiên", signT4 "4 Đi Bến Thành" — gán khai thác cho cả 4 ke; PID treo cả hai mặt hai đảo (`station.ts:865-866, 897-898`) | signT1/signT4 đổi thành "Ke ga 1/4 · Chưa khai thác / Platform not in use" (hoặc "Dự phòng tuyến 5"); bỏ PID mặt ngoài (x=±2,15 phía ke 1/4), giữ PID mặt trong; PSD mặt ngoài dùng `futureBadge` + biển "KHÔNG SỬ DỤNG CỬA NÀY / THIS DOOR IS NOT IN USE" như thực tế vận hành. Tàu ở x=±6,05 (làn trong) đã đúng, không đổi | Chắc chắn |
| P0-2 | Cổng soát vé AFC + máy bán vé màu **vàng** | V24-08: tủ cổng AFC vàng rực cả dãy, biển treo xanh dương "Cửa vào / Gate"; máy vé bên trái cũng tông vàng/đen | `station.ts:620-663` `buildAFCGateBank` dùng `inox` bạc; TVM (`buildTicketVendingMachine`) cũng inox; không có biển "Cửa vào/Gate" xanh | Đổi vật liệu tủ AFC + thân TVM sang vàng (mẫu ≈ #f5b301, viền đen, sọc xanh/đỏ nhỏ ở hông như ảnh); thêm biển treo xanh dương "Cửa vào / Gate" trên mỗi cụm cổng; giữ flap đỏ | Chắc chắn |
| P0-3 | Cầu bộ hành mái **phẳng/một dốc** kim loại, lan can song dọc inox | V24-10: mái phẳng hơi dốc, khung thép xám, lan can song đứng, sàn xám, không hoa giấy; W-09 thấy cầu mái phẳng bên phải ga | `cityStreet.ts:1538+`: mái vòm tôn sóng (`archArc`, corrugated), bồn hoa giấy/bougainvillea hai bên (`buildSkybridgeFlora`), lan can kính | Dựng lại mái cầu: tấm kim loại phẳng dốc nhẹ một phía + xà gồ lộ, bỏ vòm; lan can song dọc inox thay kính; bỏ/giảm mạnh bồn hoa (thật chỉ có cây xanh ở chân cầu, không trồng trên cầu). Giữ nhịp 80–150 m, rộng ~3,5 m theo VnExpress 14/03/2025 | Chắc chắn |
| P0-4 | PSD vận hành: khung **đen/charcoal**, kính trong, panel cố định dán quảng cáo, **vạch đỏ** trên sàn dọc PSD | W-07: PSD khung đen, kính trong, quảng cáo trên panel cố định, vạch đỏ + gạch xúc giác vàng trên sàn be; T22-08/V22-09 (thi công) kính xanh nhạt | `rails.ts`: `whitePanel` 0xe8edf0 + sọc `metroBlue`, kính `psdGlass` xanh 0xa2d6e8 opacity 0,42; sàn không có vạch đỏ (chỉ tactile vàng `deck.ts:472-476`) | Đổi khung/panel PSD sang charcoal ≈ #23272b, kính trong hơn (opacity ~0,25, bớt xanh), bỏ sọc xanh; thêm vạch đỏ sàn dọc PSD (trong `deck.ts` cạnh tactile); 1–2 panel cố định mỗi đảo dán poster quảng cáo generic (không dùng thương hiệu thật) | Chắc chắn |
| P0-5 | Quầy thông tin sảnh là **trống inox tròn** giữa sảnh + biển "?" | V24-09: quầy tròn inox đường kính lớn giữa sảnh, biển ? treo trên, hai bên là cổng AFC + lightbox quảng cáo trên cột | Không có quầy tròn; sảnh có kiosk "Metro 24H" (`station.ts:737+`), phòng vé, totem | Thêm quầy thông tin tròn inox (r≈1,6–1,8 m, cao ~1,1 m) giữa sảnh 1F gần cụm AFC + biển treo "?" ; kiểm tra vị trí so với 2 cụm cổng z=±24,5 để không chắn lối | Chắc chắn (kích thước suy đoán) |

### P1 — sai rõ khi nhìn gần

| # | Hạng mục | Thực tế | Mô hình | Đề xuất | Chắc chắn? |
|---|---|---|---|---|---|
| P1-1 | Vật liệu mái: **màng sợi thủy tinh phủ nhựa** (Nhật Bản), không phải PVDF/PTFE | VnExpress 2024 + Tuổi Trẻ 2022 đều ghi màng sợi thủy tinh phủ nhựa; ảnh đêm mái sáng ấm xuyên sáng (V22-06, T22-01) | README ghi "bạt căng PVDF", code/comment ghi PTFE (`canopy.ts:347`, `materials.ts:296`) | Sửa tên vật liệu trong README/docs/comment thành "màng sợi thủy tinh phủ nhựa"; giữ hiệu ứng xuyên sáng đã sửa; thêm đường seam panel lớn trên màng (W-06 thấy vệt chia panel dọc mái) | Chắc chắn (tên); seam suy đoán |
| P1-2 | Số nhịp vòm: ảnh flycam đếm được ít nhịp lớn hơn 17 | W-06/V24-02: vệt chia panel ngang mái khoảng 11–13 nhịp; V24-04 nhịp vòm thưa, cột thưa | `canopy.ts:338` 17 nhịp, z=-64…+64 bước 8 m | Đếm lại nhịp từ W-06/V22-06 ở độ phân giải gốc trước khi sửa; nếu ~12 nhịp thì bước ~11,4 m. **Chưa chốt số** — ghi là ước lượng, tránh sửa theo cảm tính | Suy đoán |
| P1-3 | Cột ke ga: cột tròn xám/trắng trơn, chân đen thấp; cột đỡ mái nghiêng ở mép ngoài | V24-04/05: cột giữa đảo tròn xám nhạt, không đai đen giữa thân; V24-03/W-09: cột nghiêng lớn ngoài mặt tiền | Cột trắng có đai đen ở chân + giữa thân (previews qa-1, previews-local qa-1) | Bỏ đai đen giữa thân, giữ ốp chân đen thấp (~0,3 m); cột giữa đảo đổi xám nhạt; kiểm tra cột nghiêng mép ngoài đã có chưa, bổ sung nếu thiếu | Chắc chắn |
| P1-4 | Ghế chờ inox đục lỗ, không đệm xanh | V24-05: ghế 4 chỗ inox, lưng/tay vịn kim loại, không đệm | `station.ts:418+` `bench()`: 5 ghế + đệm `metroBlue` trên mặt ghế | Bỏ đệm xanh, 4 ghế/băng, giữ khung inox đục lỗ | Chắc chắn |
| P1-5 | Biển tên ga: bảng **navy** chữ trắng trên 2 trụ, kèm mũi tên hướng ga kề | V24-05, W-04: bảng navy "Tân Cảng / Tan Cang", dưới là hướng Thảo Điền/Văn Thánh; W-01 bảng sơ đồ trắng riêng | Biển treo `stationSignMat` (station.ts:846+) treo dưới vòm, tông sáng | Thêm/bổ sung bảng đứng navy 2 trụ trên mỗi đảo (đúng mẫu W-04), giữ biển treo PID; rà soát nội dung theo P0-1 | Chắc chắn |
| P1-6 | Biển lối ra màu **vàng** chữ đen, treo ngang ke ga | V24-04: biển vàng "Lối ra / Exit" + "Thang máy / Elevator" treo trên ke ga | `exitBoardMat` một bảng ở z=-7,2 (station.ts:868), chưa rõ tông vàng; README tự ghi "bảng chỉ dẫn lối ra màu vàng" | Làm biển lối ra/thang máy nền vàng chữ đen treo tại các lõi thang, đúng vị trí lõi thang thật | Chắc chắn |
| P1-7 | Ray: bản bê tông + gối ray (plinths), ray điện thứ ba bên hông, không tà vẹt gỗ/đá ba-lát | V22-07/08, T22-07/08: sàn bê tông, gối đỡ ray rời, ray dẫn điện bên; V24-06 nhìn từ buồng lái | `rails.ts` đã có slab/plinth bê tông, nhưng previews qa-4 thấy nền ray nâu kiểu tà vẹt; màu ray `railWeb` nâu gỉ 0x614434 đậm | Rà soát màu nền ray trong bản build mới (previews-local) — nếu còn nâu thì đổi sang bê tông xám + gối xám; giảm gỉ ray | Chắc chắn về kết cấu; màu bản mới cần xem lại |
| P1-8 | Ngoại thất: mặt tiền bê tông ngang tầng, dải kính, biển tên ga xanh trên mặt tiền, mái nhô 5 m, hông hở | V24-03, W-05/09/10: khối bê tông 3 tầng, dải kính tầng sảnh, biển "Ga Tân Cảng" xanh, cột nghiêng ngoài, cây cọ/trang trí chân ga | Mô hình tập trung nội thất; mặt tiền/ngoại thất chưa đối chiếu (previews không có góc ngoại thất toàn ga) | Bổ sung/ rà soát mặt tiền: dải kính sảnh, biển tên ga xanh, gờ bê tông ngang, mái nhô đúng 5 m so với mặt tiền (canopy rộng 46 m đã khớp tổng thể) | Chắc chắn |
| P1-9 | Tầng trệt: bãi xe máy dưới ga, cột bê tông hàng, vạch ô vàng; lối vào có mái che phẳng + biển xanh | V24-11/12, W-09: bãi xe ~350 chỗ, vạch vàng, cột bê tông thô, canopy lối vào phẳng | Plaza granite đã sửa; bãi xe/vạch ô/canopy lối vào chưa rõ trong previews | Thêm vạch ô xe vàng + vài xe máy đậu ở tầng trệt, canopy phẳng + biển "Tân Cảng" xanh ở lối vào chính | Chắc chắn |
| P1-10 | Tàu Hitachi: dải xanh dương **trên** dải cửa sổ đen, thân trắng, váy xám, đầu tàu kính đen bo | T24-01, V24-06: dải xanh chạy trên cửa sổ, cửa toa có kính, số toa nhỏ | `train.ts`: `metroBlue` 0x0077c8 + `azureStripe`, mũi cab đen lớn (previews qa-2) | Đối chiếu chiều cao dải xanh so với cửa sổ; giảm mảng đen mũi tàu nếu quá lớn; giữ 3 toa, dài mô hình 54 m (3×18) so với thật ~61,5 m ghi trong docs — cân nhắc kéo dài toa | Chắc chắn (màu); chiều dài suy đoán |

### P2 — tinh chỉnh

| # | Hạng mục | Thực tế | Mô hình | Đề xuất | Chắc chắn? |
|---|---|---|---|---|---|
| P2-1 | Gạch xúc giác vàng nhạt, chìm trong sàn; mũi tên lên/xuống tàu sơn trắng/xám trên sàn | V24-04/05, W-07/08, T24-01: tactile vàng nhạt, mũi tên sàn trước cửa PSD | Tactile `0xeab308` vàng đậm, nổi rõ; chưa thấy mũi tên sàn | Hạ tông tactile, thêm mũi tên sàn tại 12 vị trí cửa dừng (PSD_STOP_START_IDX=8, 12 bay) | Chắc chắn |
| P2-2 | Trụ đèn ke ga 24 trụ chùm + camera | V24-05: trụ đèn nhiều đầu + CCTV trên đảo | Có đèn LED hắt mái (`canopy.ts:273+`), chưa rõ 24 trụ | Đếm/bổ sung trụ đèn chùm 12/đảo + camera nhỏ | Chắc chắn (số 24 theo báo) |
| P2-3 | Trần sảnh tông ấm/be, đèn downlight vàng ấm | V24-07/08/09, W-08: trần be ấm | Trần trắng lạnh 0xeef0f0 (đã sửa chưa commit) | Ấm hoá màu trần + nhiệt màu downlight | Chắc chắn |
| P2-4 | Quảng cáo/lightbox trên cột sảnh + PSD | V24-09, W-07/08: lightbox quảng cáo lớn | Poster metro/cà phê ở totem | Thêm lightbox generic trên cột sảnh, không dùng thương hiệu thật | Chắc chắn |
| P2-5 | Cây xanh chân ga: cọ, thảm cỏ, cây bóng mát; quanh ga nhà phố thấp + Landmark 81 phía Vinhomes | V24-01/03/10/11, W-09/10/13/14 | Đô thị minh hoạ, hoa giấy trên cầu (sai vị trí, xem P0-3) | Chuyển cây xanh xuống chân ga/vỉa hè; giữ skyline minh hoạ | Chắc chắn |
| P2-6 | Thang máy cầu bộ hành (2026) phía Nguyễn Hữu Cảnh | Z26-01/02: khởi công 01/2026, 1 thang máy vỉa hè Nguyễn Hữu Cảnh cho ga Tân Cảng | Skybridge có Elevator #3 (cityStreet.ts:1538+) | Đối chiếu vị trí thang máy cầu bộ hành với Z26-02 (phối cảnh) — chỉ dùng định vị, không lấy hình khối render làm thật | Suy đoán |
| P2-7 | README/docs còn ghi "sảnh B1", "PVDF", "ghế chờ inox" chưa khớp thuật ngữ tầng (G/1F/2F) | Ảnh/báo: tầng trệt, tầng 2 soát vé, tầng trên ke ga | README ghi "xuống sảnh B1" | Chuẩn hoá thuật ngữ G/1F/2F trong README/docs | Chắc chắn |

## 4. Phần mô hình đã khớp ảnh thật (giữ nguyên)

- Tổng thể 137,5 × 46 m, mái vòm kín không giếng trời giữa, hông hở lấy sáng (V24-03/04, V22-07).
- 2 đảo ga + 4 làn ray, tàu chạy 2 làn trong, PSD nửa chiều cao, tactile dọc mép ke.
- Sàn ke ga be khổ lớn, sàn sảnh 600×600, cột sảnh navy + lightbox, trần panel + downlight (sau sửa chưa commit, mục 2).
- PID đen chữ vàng, đồng hồ, biển song ngữ, sơ đồ 14 ga (nội dung cần rà theo P0-1/P1-5).
- Tàu 3 toa trắng–xanh, cảnh quan Landmark 81/Vinhomes/cầu Sài Gòn/Điện Biên Phủ đúng quan hệ vị trí tương đối.

## 5. Giới hạn kiểm chứng

- Chưa có bản vẽ thi công MAUR; kích thước chi tiết (nhịp vòm, đường kính quầy tròn, chiều cao PSD) là ước lượng từ ảnh.
- Ảnh 2022 là thi công dở dang; không dùng để chốt màu hoàn thiện.
- Góc chưa có ảnh thật đủ rõ: mặt tiền phía Nguyễn Hữu Cảnh toàn cảnh, nội thất phòng vé/kiosk, lối ra từng cửa, mặt dưới cầu bộ hành. Cần bổ sung ảnh hiện trường nếu muốn nâng các mục P1-8/P1-9/P2-6 từ suy đoán lên chắc chắn.
- Verify runtime mới nhất chỉ chụp QA 1–7 (QA 8 timeout), nên một số nhận xét màu lấy từ previews cũ + code; đợt sửa sau nên chụp lại đủ 8 góc rồi đối chiếu lại bảng này.

## 6. Trạng thái sửa P0+P1 (18/12/2026, sau checkpoint 9eb8c0b)

Đã sửa trong code, build PASS (JS 1.134,86 kB, gzip 337,68 kB), **chưa verify runtime/soi mắt** (devbox-6 offline, VM Muse chặn Chrome headless WebGL):

- P0-1…P0-5: ke 2/3 khai thác + biển ke 1/4 chưa khai thác, bỏ PID mặt ngoài, PSD mặt ngoài "KHÔNG SỬ DỤNG CỬA NÀY"; AFC/TVM vàng + biển Gate/No Entry; cầu bộ hành mái phẳng + lan can song inox, bỏ hoa giấy; PSD charcoal + kính trong + vạch đỏ + poster generic; quầy thông tin tròn inox + biển "?".
- P1-1 tên vật liệu màng sợi thủy tinh phủ nhựa + seam panel; P1-3 bỏ đai đen giữa thân cột ke ga, bổ sung cột V nghiêng ngoài mặt tiền (1 bộ duy nhất ở canopy.ts); P1-4 ghế 4 chỗ không đệm; P1-5 bảng tên ga navy 2 trụ; P1-6 biển lối ra vàng; P1-7 ray/nền ray bớt gỉ; P1-8 mặt tiền dải kính + biển xanh + gờ bê tông; P1-9 bãi xe vạch vàng + canopy lối vào; P1-10 dải xanh tàu trên cửa sổ, mũi tàu bớt đen.
- **Chưa sửa có lý do:** P1-2 số nhịp vòm giữ 17 (ảnh refs không đủ chắc để đếm, cần ảnh độ phân giải cao/bản vẽ MAUR); mái nhô mô hình ~6,8 m so với công bố ~5 m (chưa sửa hình học mái); chiều dài toa giữ 18 m/toa (kéo dài vỡ căn cửa PSD); chiều cao tổng thể mô hình ~20,5 m so với công bố 32 m (mục 1) — chưa sửa vì nâng lên 32 m phải dựng lại tỉ lệ vòm, cột đỡ mái và quan hệ cao độ tầng G/1F/2F, không chỉnh một thông số là xong.
- Ước lượng hiệu năng gộp 3 luồng: draws +≤16, tris giảm ròng — vẫn trong trần 460/800K, cần đo runtime xác nhận.

## 7. Lane B đợt 2 — rà soát mái trên (19/12/2026, chỉ `src/canopy.ts` + docs)

Đối chiếu trực tiếp W-06 + V24-02 (kể cả crop phóng to) với code mái hiện tại.

**Đã khớp sẵn, giữ nguyên:** màng sợi thủy tinh phủ nhựa xuyên sáng (shader `finish:'tensile'` truyền nắng xuống mặt dưới + emissive ấm + LED hắt mái); hông hở hai đầu (không tường đầu hồi, chỉ dầm mép); 4 cặp cột V nghiêng ngoài mỗi bên (W-06 đếm đúng 4); ống thoát nước trong cột xen kẽ nhịp; **24 trụ đèn chùm đủ đúng số công bố** (6 vị trí z × 2 phía × 2 đảo, mỗi trụ 3 đầu đèn).

**Sửa/thêm đợt này:**
- Texture màng `membrane.webp`: ảnh trích chứa vệt bóng lõm chéo giữa panel; tile nguyên ảnh lên 144 panel sẽ lặp vệt bóng làm mái loang. Nay clone texture chỉ lấy dải sạch v 0,03–0,37 (albedo trung bình ~232/255), màu vật liệu trắng thuần, roughness 0,64 — mặt trên sáng trắng như W-06/V24-02, không xỉn/đen.
- Seam panel: thêm seam dọc tại 7 ranh panel (8 dải ngang 46 m, seam giữa rõ như V24-02) ôm theo độ võng từng nhịp; seam ngang mỗi nhịp 8 m, khớp module nặng hơn tại z = −32/0/+32 ứng với 3 vệt bóng lõm lớn trong W-06. Trước đây chỉ có seam ngang 16 m lơ lửng trên mặt màng.
- Xà gồ dọc đưa xuống **dưới** màng (trước nằm trên màng thành 13 gân kim loại — ảnh thật mặt màng nhẵn, chỉ seam phẳng); độ võng panel giảm 0,15 → 0,07 m cho khớp sóng mái mềm trong ảnh.
- Mép mái: thêm máng thoát nước dọc + gờ trong + fascia trắng hai bên hông, trim sẫm dưới mép đầu hồi (đường bóng tối dưới mép màng trong ảnh), nối đỉnh cột V vào đường máng. Không thêm ống thoát ngoài mặt tiền vì ảnh không thấy.
- Mỗi trụ đèn chùm thêm camera CCTV dưới cụm đèn (P2-2).
- Ngân sách: mọi hình học mới dùng vật liệu đã có (archWhite/trimSteel/darkIron/cableMat) nên batching gộp — **draws +0, tris ước +~10,9K** (chưa đo runtime).

**Giữ nguyên có lý do:**
- **17 nhịp vòm (P1-2):** W-06/V24-02 ở 800px chỉ đếm được seam màng (dọc 8 dải, ngang thưa + 3 vệt module), không đếm được giàn vòm kết cấu — seam màng không chứng minh số nhịp; vệt "11–13" là seam/khớp module, không phải vòm. Đổi xuống ~12 nhịp sẽ dời toàn bộ cột ke ga/nav/bảng cột/ống thoát và vùng rách mái 2126 mà không có bằng chứng chắc. Cần bản vẽ MAUR hoặc ảnh flycam độ phân giải gốc mới chốt lại.
- **Mái nhô ~6,8 m vs công bố 5 m:** không sửa được trong riêng canopy mà không phá số liệu khác — bề rộng mái 46 m khớp công bố (137×46 ≈ 6.300 m², gần 6.200 m² công bố) và khối sảnh rộng 32,3 m (x −24,5…+7,8) thì nhô mỗi bên bắt buộc (46−32,3)/2 ≈ 6,85 m. Thu mái còn nhô 5 m sẽ làm mái rộng 42,3 m, trái số công bố và hở ke ngoài 1/4; muốn đúng 5 m phải nới khối sảnh (lane city) hoặc xác nhận mốc đo "nhô" của báo (có thể đo từ mép ke/cột ngoài, không phải mặt tiền). Cột/nav trong mái không bị ảnh hưởng nếu sau này chốt lại.
- Võng module lớn (~34 m/module) mới thể hiện bằng khớp seam nặng, chưa uốn hình học màng theo sóng dài — ảnh 800px chưa đủ chắc về biên độ, tránh bịa hình học.

**Còn thiếu:** verify runtime/soi mắt mái sáng–chiều–tối + đo draws/tris thật (VM không có Chrome GPU); số nhịp vòm và mốc mái nhô chờ bản vẽ/ảnh nét; mặt dưới màng dùng chung texture mặt trên (chưa có ảnh mặt dưới đủ rõ để trích riêng).
