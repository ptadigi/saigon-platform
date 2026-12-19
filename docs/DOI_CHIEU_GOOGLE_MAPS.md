# Đối chiếu cảnh xung quanh Ga Tân Cảng với bản đồ tham chiếu (Lane C đợt 2)

Ngày lập: 19/12/2026. Phạm vi sửa: chỉ `src/city.ts`, `src/cityStreet.ts` và file này.
Không commit, không deploy.

## 1. Phương pháp và giới hạn nguồn

- Tra cứu bằng browser search/open các trang công khai mô tả vị trí trên
  Google Maps/Street View/ảnh vệ tinh (địa chỉ, tọa độ, khoảng cách, số tầng,
  chiều cao công bố) quanh Ga Tân Cảng: Võ Nguyên Giáp, Điện Biên Phủ,
  Nguyễn Hữu Cảnh, cầu Sài Gòn, sông Sài Gòn, Vinhomes Central Park,
  Landmark 81, The Manor, Saigon Pearl, Pearl Plaza, bãi xe ga, công viên
  bờ sông, bến tàu buýt sông.
- **Chỉ tham chiếu để đo vị trí/tỉ lệ/màu. Không chép tile/ảnh Google Maps
  vào sản phẩm hay repo, không tải hàng loạt.** Mọi hình khối thêm vào đều là
  khối đơn giản tự dựng (box/rod/paving) với màu ước lượng.
- Giới hạn thật: công cụ search không trả về trang Google Maps trực tiếp để
  mở đo trên tile; đối chiếu dựa trên tọa độ/địa chỉ/khoảng cách công khai
  (nguồn mục 5) + quan hệ vị trí tương đối. Số đo suy ra từ tọa độ ghi rõ là
  ước lượng. Cần soi mắt runtime sau khi các lane song song xong để chốt
  màu/va chạm thị giác.
- Hệ trục mô hình: `+z` = hướng Thảo Điền/qua sông (ĐB thật), `-z` = hướng
  Bến Thành (TN thật), `+x` = phía Nguyễn Hữu Cảnh/Vinhomes (ĐN thật),
  `-x` = phía mặt tiền Tây Điện Biên Phủ (TB thật), mặt đất `y=-11,2`.
  Mô hình nén khoảng cách có chủ đích (ga 137m đúng tỉ lệ, cảnh xung quanh
  nén ~0,3–0,65) để giữ góc toàn cảnh và khả năng đi bộ; bảng dưới ghi rõ
  chỗ nào giữ nén và vì sao.

Mốc tọa độ: ga 10,79861 / 106,72306; Landmark 81 10,79500 / 106,72194 →
thật cách ga ~418m về phía Nam-Tây-Nam (400m nam, 122m tây). Trong hệ trục
mô hình đó là `+x/-z`, mô hình đặt tại (185,-195), cách ~269m (nén 0,64) —
đúng hướng tương đối, giữ nguyên.

## 2. Bảng đối chiếu

| Hạng mục | Thực tế (bản đồ/nguồn công khai) | Mô hình trước | Đã sửa / thêm / giữ nguyên (lý do) |
|---|---|---|---|
| Landmark 81 | 461,2m, 81 tầng, 720A Điện Biên Phủ, trong Vinhomes Central Park, phía nam cầu Sài Gòn, ~418m SSW của ga | (185,-195), đỉnh đúng 461,2m, podium Vincom 68×68m, không biển tên | **Giữ vị trí/chiều cao** (đúng hướng, nén 0,64); **thêm biển "LANDMARK 81"** trên mặt podium hướng về ga |
| Tháp Vinhomes Central Park | 18 tháp gồm Landmark 81; tháp cao nhất còn lại 184,5m (Landmark 2, Park 6), Landmark 3 180m, nhiều tháp ~176m; >1km mặt sông, 208 Nguyễn Hữu Cảnh | 16 tháp, thân 154–205m (5 tháp vượt trần thật 184,5m) | **Sửa chiều cao**: 188→180, 194→184, 198→176, 205→185, 192→180; **thêm tháp thứ 17** tại (214,-108) 172m lấp khoảng trống ĐB của Landmark 81. Mặt bằng tháp 22–26m giữ nguyên (thật lớn hơn nhưng giãn ra sẽ va chạm hàng tháp kề) |
| Công viên Vinhomes Central Park | 14ha, bờ sông ~1km, cầu gỗ đỏ kiểu Nhật, vườn bonsai, đài quan sát, bến du thuyền The Marina | Chỉ dải cỏ ven sông phía đông x314–342, không cầu đỏ/hồ/bến | **Thêm**: hồ + cầu đỏ vòng cung tại (328,-80) trên dải cỏ đông, cây xanh dọc dải cỏ, pontoon marina + cầu dẫn từ kè x343,6 và tàu buýt sông màu vàng neo tại (374,-120) |
| Bến tàu buýt sông Tân Cảng | Bến Tân Cảng nằm trong quy hoạch bổ sung tuyến buýt sông số 1; nguồn công khai cho thấy bến này chưa vận hành thường xuyên (tuyến hiện dừng Bạch Đằng–Thủ Thiêm–Ba Son–Bình An–Thảo Điền–Thanh Đa…) | Không có bến/pontoon nào | **Thêm pontoon marina** (mục trên) — ghi rõ đây là bến du thuyền The Marina, **không khẳng định bến buýt sông Tân Cảng đang khai thác**. Tàu vàng là dấu nhận diện Saigon Waterbus khi neo |
| Nguyễn Hữu Cảnh | Dài 3,2km, rộng ~30m, 6 làn, có dải phân cách giữa, chạy dọc sông từ Tôn Đức Thắng tới Điện Biên Phủ ngay đầu cầu Sài Gòn; hội tụ về Điện Biên Phủ ở phía bắc ga | Đường song song phía đông ga x14–29, rộng 15m, 4 làn, vạch vàng đôi, không phân cách; kéo dài thẳng qua ga | **Thêm dải phân cách trồng cây** rộng 1,2m tại x21,5 (cỏ + bụi cây + cọ mỗi 36m) + đảo trú chân ở vạch qua đường z=-14,2. **Giữ bề rộng 15m/4 làn và tuyến song song**: mở rộng lên 30m sẽ đè plaza phía đông, cầu thang skybridge và lane xe `life.ts` (x16,0/19,2/23,8/27,0) ngoài phạm vi lane này. Đây là nén lớn nhất còn tồn tại phía đông |
| Điện Biên Phủ / Võ Nguyên Giáp | Trục huyết mạch; phía Bình Thạnh là Điện Biên Phủ, qua cầu Sài Gòn phía Thủ Đức là Võ Nguyên Giáp (xa lộ Hà Nội cũ) | Hai chiều x-58..-29, dải phân cách bê tông + đèn cao áp + cổng biển xanh z=-74/348 | **Giữ nguyên** kết cấu/vạch kẻ/đèn/cổng biển — đúng quan hệ vị trí; đổi tên đường theo đoạn chỉ là nhãn, không đổi hình khối |
| Cầu Sài Gòn 1 & 2 | Cầu 1 dài 986,12m rộng 24m (4 làn, mở rộng 2000); cầu 2 dài >987m rộng 23,5m (6 làn, 2013), song song cách cầu cũ ~3m về hạ lưu; nhịp chính 267,45m; tổng bề ngang cặp cầu ~50,5m | Hai mặt cầu 13,2m + 13,4m, khe ~1,6m, tổng 29m; sông rộng 140m; mặt cầu y=-4,2 (7m trên mặt đất, 8,4m trên mặt nước mô hình); trụ đôi, lan can bê tông, không vòm/dây văng | **Giữ nguyên bề ngang nén**: nới lên ~50m sẽ đè mặt tiền Tây x-71,6 và mặt tiền ga x-24,5, vỡ lane xe `life.ts` và skybridge. Đúng các dấu nhận diện quan trọng: cặp cầu song song, cầu 2 phía hạ lưu (đông), trụ bê tông, không tháp/vòm. Ghi nhận nén ~0,57 bề ngang, chiều dài cầu nén theo bề rộng sông |
| Sông Sài Gòn + kè | Sông uốn cong ôm Vinhomes phía đông/nam; nước xanh-nâu đục; kè bê tông + đường dạo ven sông phía Vinhomes | Sông thẳng z115–255 (140m) + nhánh đông x>345; nước xanh teal 0x1e4a52; kè bê tông hai bờ + dải cỏ đông | **Sửa màu nước** sang xanh-nâu đục 0x2f4f42. **Giữ bề rộng 140m và khúc cong đơn giản hoá** (nới sông phải dời Thảo Điền, cầu, viaduct — ngoài phạm vi). Kè giữ nguyên |
| Công viên đầu cầu / bờ sông phía nam | Khu xanh dưới dốc cầu + khu du lịch Tân Cảng/Văn Thánh gần ga; đường dạo ven sông nối về Vinhomes | Công viên z66–112, promenade + lan can chỉ tới x=+56, phía đông là sân bê tông trống tới Vinhomes | **Kéo dài promenade + lan can + đèn** từ x56 tới x182, thêm thảm cỏ/đường dạo/cây z77–95 nối Công viên đầu cầu với dải cỏ Vinhomes |
| Pearl Plaza | 561A Điện Biên Phủ, ~600m TN của ga, tháp văn phòng 32 tầng + tháp căn hộ 24 tầng + podium 5 tầng | Một tháp 130m tại (-125,-165), cách ga ~207m | **Thêm tháp căn hộ phụ** 86m (~24 tầng) tại (-154,-192). Giữ vị trí nén; đúng phía TB trục Điện Biên Phủ |
| Mặt tiền Tây Điện Biên Phủ | Nhà phố + tòa văn phòng trung cao (ASG Tower 685 Điện Biên Phủ sát ga, CII Tower, Cantavil Hoàn Cầu…) | Nhà phố 3–8 tầng 3 hàng + tháp phụ trợ xa | **Thêm tháp văn phòng** 108m tại (-148,-96) kiểu ASG/CII sau hàng nhà phố. Nhà phố giữ nguyên (đúng mật độ/màu mái tôn/biển hiệu) |
| Saigon Pearl | 92 Nguyễn Hữu Cảnh, ~10,3ha, 6 tháp Ruby/Sapphire/Topaz 37–41 tầng (~135m tối đa theo CTBUH) + Opal Tower 41 tầng phía sông | 5 tháp 136–158m tại x76–118, z-370..-418 (cao hơn thật) | **Hạ chiều cao** về 122–135m; **thêm Opal Tower** 138m tại (140,-394) phía sông — đủ 6 tháp |
| The Manor | 91 Nguyễn Hữu Cảnh, đối diện Saigon Pearl phía đất liền, kiến trúc Pháp cổ điển màu kem, mái mansard sẫm, block 11–29 tầng (Manor 1 ~25 tầng, Manor 2 block G 29 tầng) | **Thiếu hoàn toàn** | **Thêm 2 khối slab kem** 92m/84m tại (36,-448) và (36,-502), podium + mái mansard slate hai dốc — đúng phía tây (đất liền) so với Saigon Pearl phía sông |
| Bitexco | 262m, quận 1, ~3km TN của ga, sân đỗ trực thăng cantilever | (-95,-620), 262m + helipad | **Giữ nguyên** (đúng chiều cao/hướng, nén khoảng cách ~0,2 để còn thấy trong skyline) |
| Thảo Điền (bờ bắc) | Nhà thấp tầng/biệt thự + cụm tháp Masteri/Thảo Điền Pearl gần cầu phía đông Võ Nguyên Giáp | Nhà phố mặt tiền + tháp 122–168m z320–460 | **Hạ 2 tháp cao nhất** 164→152, 168→156 (kiểu Masteri ~45 tầng). Còn lại giữ |
| Bãi xe ga | Bãi xe máy/xe đạp dưới ga (~350 chỗ), vạch ô vàng, cột bê tông | Bãi dưới ga 5 khu, vạch vàng gộp geometry, xe máy instancing, kiosk + barrier | **Giữ nguyên** — đã khớp ảnh thật V24-11/12 (xem KIEM_CHUNG_ANH_THAT.md P1-9) |
| Vỉa hè + cây xanh + biển hiệu lớn | Vỉa hè gạch, cây bóng mát/cọ, billboard nhà phố, cổng biển xanh trên trục chính, biển khu đô thị | Vỉa hè gạch PBR, cây hố trồng hai phía, billboard mái nhà phố, cổng biển xanh Điện Biên Phủ/Nguyễn Hữu Cảnh | **Giữ + bổ sung**: cọ dải phân cách Nguyễn Hữu Cảnh, biển cổng "VINHOMES CENTRAL PARK" mặt vỉa hè đông (34,-64) hướng ra đường, biển LANDMARK 81 (mục 1) |
| Phía đông Nguyễn Hữu Cảnh sát ga | Hàng rào/cây xanh khu Vinhomes khép kín, không nhà phố thương mại mở | Plaza thương mại vỉa hè + nhà phố x46,4 (quán ăn, bàn ghế nhựa) | **Giữ nguyên có lý do**: đây là không gian đi bộ/tương tác của mô hình; đổi thành hàng rào khép kín sẽ xoá plaza mà lane walk/ui đang dùng. Ghi nhận sai khác thực tế tại đây |
| Trụ điện 110kV + sà lan | Đường dây vượt sông gần cầu; sà lan chở hàng trên sông | 5 trụ lattice + dây catenary, 3 sà lan | **Giữ nguyên** |

## 3. Ngân sách hiệu năng (ước lượng, chưa đo runtime)

- Thêm ~350 box/rod nhỏ + 4 tháp qua vòng lặp `metroTowers` sẵn có +
  2 khối Manor + cầu đỏ/marina. Vật liệu mới: hồ, đỏ cầu, vàng tàu,
  2 biển label (vào atlas). Còn lại dùng `paint()` đã pool theo màu và
  vật liệu sẵn có → `batchScene` gộp theo vật liệu.
- Ước lượng: **draws +≤6, tris +<10K** — trong trần 460 draws / 800K tris
  nếu baseline trước đợt này ≤454 draws. Chưa đo runtime được trong đợt này
  (tsc toàn repo đang đỏ ở `src/walk.ts` do lane song song sửa dở; Chrome
  headless trên VM không dựng WebGL). Cần chạy `scripts/verify.mjs` sau khi
  các lane gộp xong để xác nhận số thật.
- RNG: cây cọ dải phân cách dùng LCG cục bộ, không tiêu thụ RNG dùng chung,
  tránh xáo trộn layout procedural nhà phố/skyline hiện tại. Vòng skyline
  nền thêm vùng loại trừ quanh Saigon Pearl/Opal, The Manor, Pearl Plaza để
  tháp nền ngẫu nhiên không đè cụm có tên.

## 4. Verify

- `npx tsc --noEmit`: **không lỗi ở `src/city.ts` / `src/cityStreet.ts`**;
  lỗi còn lại duy nhất ở `src/walk.ts` (7 lỗi, lane song song đang sửa dở,
  ngoài phạm vi lane C).
- Không commit, không deploy, không sửa file ngoài phạm vi.

## 5. Nguồn tham chiếu (chỉ đo vị trí/tỉ lệ/màu, không chép ảnh/tile)

- Ga Tân Cảng — tọa độ 10,79861/106,72306, 687 Điện Biên Phủ, xung quanh gồm
  Vinhomes/Landmark 81, Pearl Plaza, bến buýt sông Tân Cảng:
  https://vi.wikipedia.org/wiki/Ga_T%C3%A2n_C%E1%BA%A3ng
  https://en.wikipedia.org/wiki/Tan_Cang_station
  https://hochiminhcitymetro.com/station/tan-cang/
- Landmark 81 — 461,2m, 720A Điện Biên Phủ, tọa độ 10,79500/106,72194:
  https://en.wikipedia.org/wiki/Landmark_81
  https://www.travlr.earth/explore/loc/101193
- Chiều cao tháp Vinhomes (Landmark 2/Park 6 184,5m, Landmark 3 180m,
  Saigon Pearl Tower 135m):
  https://www.skyscrapercenter.com/buildings?status=completed&material=all&function=all&location=country-vietnam&year=2023
  https://en.wikipedia.org/wiki/List_of_tallest_buildings_in_Ho_Chi_Minh_City
- Vinhomes Central Park — 208 Nguyễn Hữu Cảnh, >1km mặt sông, công viên 14ha
  cầu đỏ, bến du thuyền The Marina:
  https://vpiofficial.com/projects/vinhomes-central-park-208-nguyen-huu-canh-ward-22-binh-thanh-district-hcmc-pj1000243
  https://market.vinhomes.vn/blog/cong-vien-vinhomes-central-park
- Cầu Sài Gòn 1/2 — 986,12m×24m và >987m×23,5m, cách nhau ~3m, nhịp chính
  267,45m:
  https://vi.wikipedia.org/wiki/C%E1%BB%A7u_S%C3%A0i_G%C3%B2n
  https://news.tuoitre.vn/print/hcmc-based-saigon-2-bridge-opened-to-traffic-1033131.htm
- Nguyễn Hữu Cảnh — 3,2km, rộng ~30m, 6 làn:
  https://cafef.vn/tphcm-chi-500-ty-dong-nang-cap-duong-nguyen-huu-canh-20190315205706539.chn
  https://vi.wikipedia.org/wiki/%C4%90%C6%B0%E1%BB%9Dng_Nguy%E1%BB%85n_H%E1%BB%AFu_C%E1%BA%A3nh,_Th%C3%A0nh_ph%E1%BB%91_H%E1%BB%93_Ch%C3%AD_Minh
- Pearl Plaza — 561A Điện Biên Phủ, 32 tầng văn phòng + 24 tầng căn hộ +
  podium 5 tầng, ~600m từ ga Tân Cảng:
  https://naivietnam.com/product/pearlplaza/
  https://rsquare.vn/en/office-for-lease-ho-chi-minh/pearl-plaza-en/
- Saigon Pearl / Opal — 92 Nguyễn Hữu Cảnh, 6 tháp 37–41 tầng, Opal 41 tầng:
  https://apartment.vn/project/saigon-pearl/
  https://naivietnam.com/product/opaltower/
- The Manor — 91 Nguyễn Hữu Cảnh, Pháp cổ điển, block 11–29 tầng:
  https://diakythuatvietnam.com/vi/thuong-tang/the-manor-tp-hcm
  https://naivietnam.com/product/the-manor/
- Buýt sông — tuyến số 1 và bến Tân Cảng trong quy hoạch bổ sung, chưa vận
  hành thường xuyên:
  https://tuoitre.vn/giaoduc/buyt-duong-song-chinh-thuc-hoat-dong-10865900.htm
  https://localvietnam.com/ho-chi-minh-city/saigon-waterbus/

## 6. Lane A (19/12/2026 chiều): thành phố bán kính ~5 km

Anh Thành chê góc toàn cảnh trên cao nhà lẹt đẹt thưa thớt. Đợt này dựng
thêm lớp thành phố xa `src/cityFar.ts` (gọi từ cuối `buildCity` trong
`src/city.ts`), phủ đĩa bán kính ~1.015 đơn vị mô hình quanh ga. Phạm vi
sửa: `src/cityFar.ts` (mới), `src/city.ts`, `src/nav.ts` (chỉ
`OVERVIEW_VIEW.maxRadius`, theo yêu cầu lane B), file này. Không commit,
không deploy, không đụng `optics.ts`/`main.ts`/`ui.ts`/`cityStreet.ts`.

### 6.1 Tham chiếu và nén tỉ lệ

- Nguồn: tọa độ/vị trí tương đối công khai (Wikipedia, trang dự án/cầu,
  OpenStreetMap được trích trong các trang đó) + quan hệ địa lý đã ghi ở
  mục 1–5. **Chỉ đo vị trí/tỉ lệ/màu; không chép tile/ảnh Google Maps hay
  bất kỳ ảnh vệ tinh nào vào repo.** Mọi khối đều tự dựng procedural.
- Hệ trục giữ nguyên mục 1: `+z` ĐB (Thảo Điền), `-z` TN (Bến Thành),
  `+x` ĐN (Nguyễn Hữu Cảnh/Vinhomes/Thủ Thiêm), `-x` TB (Bình Thạnh/
  Thanh Đa).
- **Nén khoảng cách:** gần ga giữ nguyên hiện trạng (ga 137 m đúng tỉ lệ,
  cảnh kề nén 0,3–0,65 như mục 1). Lớp xa đặt các khu ở bán kính mô hình
  ~450–985 cho khoảng cách thật ~1,5–5 km, tức nén hướng tâm ~0,2–0,5
  tùy khu (càng xa càng nén mạnh): cầu Thủ Thiêm thật ~1,5 km → mô hình
  r≈746 (0,49); cầu Ba Son thật ~2,5 km → r≈826 (0,33); tâm Thủ Thiêm
  thật ~3,0 km → r≈971 (0,33); tâm Bình Quới–Thanh Đa thật ~3,6 km →
  r≈880 (0,25); Bitexco giữ nguyên vị trí cũ r≈627 cho ~3,6 km thật
  (0,17). **Chiều cao nhà giữ đúng tỉ lệ thật** như skyline hiện có, nên
  tháp xa trông cao tương xứng khi zoom toàn cảnh.
- `OVERVIEW_VIEW.maxRadius` nâng 430 → **2.800** (`src/nav.ts`) để zoom
  ra bao quát cả đĩa (đường kính ~2.030) ở cả góc top-down lẫn góc xiên
  mặc định; bán kính khởi đầu vẫn 220. Lane B đã làm near/far/sương tự
  theo bán kính orbit (far tới ~7,5 km+), nên không cần sửa thêm
  `main.ts`/`illumination.ts`/`optics.ts` cho việc này.

### 6.2 Khu vực đã dựng

| Khu | Thực tế tham chiếu | Đã dựng (mô hình) |
|---|---|---|
| Sông Sài Gòn | Uốn cong ôm Vinhomes, chảy xuống phía nam qua Thủ Thiêm/quận 1; vòng ôm bán đảo Bình Quới–Thanh Đa 3 mặt, kênh Thanh Đa cắt cổ bán đảo (~550 ha, làng du lịch Bình Quới, cư xá Thanh Đa cũ) | Ribbon mặt nước: đoạn chính + khúc cong đông + bờ tây Thủ Thiêm chảy xuống nam + **vòng sông quanh Thanh Đa** + kênh Thanh Đa; bán đảo phủ xanh, nhà thấp thưa (fill 0,34), dãy chung cư cũ 5 tầng phía nam, 2 mảng công viên/làng Bình Quới nhiều cây |
| Kênh Nhiêu Lộc–Thị Nghè | ~9 km, chảy TB→ĐN đổ ra sông ở Ba Son; chi lưu rạch Văn Thánh, rạch Xuyên Tâm | 3 ribbon kênh + cây hai bờ + cầu đường nhỏ tại 3 chỗ đường xa cắt kênh |
| Cầu Thủ Thiêm (2008) | 6 làn, dây văng, nối Nguyễn Hữu Cảnh (Bình Thạnh) với Mai Chí Thọ (Thủ Thiêm), tọa độ 10,78583/106,71833 | Cầu dây văng 1 trụ tháp ~82 m, mặt cầu rộng 21, dốc dẫn 2 đầu, đèn mép cầu ban đêm |
| Cầu Ba Son (2022) | 6 làn, dây văng 1 trụ tháp **nghiêng 113 m** về phía Thủ Thiêm, Tôn Đức Thắng ↔ Trần Bạch Đằng, tọa độ 10,77955/106,71017 | Đúng dấu nhận diện: trụ tháp 113 m nghiêng 26 m về phía Thủ Thiêm, quạt cáp, đèn mép cầu |
| Cầu Sài Gòn 1 & 2 | Đã có ở gần ga (mục 2) | Giữ nguyên |
| Bình Thạnh (tây/tây-bắc) | Nhà phố 2–6 tầng dày đặc, chung cư dọc kênh, công viên Gia Định/Văn Thánh | Lưới jitter ~14 m, fill 0,84–0,86, nhà 2–6 tầng mái ngói/tôn đỏ-xám-xanh, ~16% khối 7–14 tầng, ~3,5% tháp 52–114 m, tháp dọc kênh có tên chiều cao (88–104 m) |
| Quận 1 xa | Bitexco 262,5 m (đã có), Saigon Marina IFC 240 m, Vietcombank 206 m, IFC One 195,3 m, Saigon Centre 2 193,7 m, Times Square 164,9 m, Saigon Trade Center 145 m | 10 tháp đúng chiều cao công bố quanh Bitexco + cụm tháp ngẫu nhiên 55–210 m theo mật độ lõi (gaussian quanh Bitexco), nhà phố dày phía nam |
| Thủ Thiêm | Bán đảo đối diện quận 1, công viên bờ sông ~14 ha, Empire City/Metropole/Sala đã có tháp ở; **Empire 88 (333 m) chưa xây** nên không dựng | Đất bán đảo phủ lên mặt nước chữ nhật cũ phía đông, tháp 58–175 m cao dần về bờ tây (Metropole ~148 m, Empire residences 124–138 m…), lõi trong thưa hơn (fill 0,58), công viên bờ sông + cây, đại lộ Mai Chí Thọ/Trần Bạch Đằng phát sáng |
| An Khánh | Tháp dọc Mai Chí Thọ (Sun Avenue/Cantavil type ~94–118 m) | Đất phủ bờ đông, tháp dọc đại lộ + nhà phố, fill 0,66 |
| Thảo Điền / An Phú | Biệt thự/nhà thấp nhiều cây xanh Thảo Điền; tháp Masteri/Vista/Estella phía An Phú | Biệt thự 2–4 tầng mái dốc fill 0,78 + tháp An Phú 58–146 m (5 tháp 104–148 m), đường Nguyễn Văn Hường/Song Hanh |
| Đường chính | Võ Nguyên Giáp/Điện Biên Phủ, Nguyễn Hữu Cảnh kéo dài xuống nam, Mai Chí Thọ, Tôn Đức Thắng, Xô Viết Nghệ Tĩnh/Phạm Văn Đông, Lê Duẩn, Võ Văn Kiệt, Nam Kỳ Khởi Nghĩa, Ung Văn Khiêm… (Nguyễn Văn Linh ngoài bán kính, không dựng) | 18 tuyến ribbon nhựa đường + 2 vệt đèn mép + chấm đèn đường mỗi ~30 m (ngoài lõi gần ga), phát sáng ban đêm qua cơ chế `exteriorEmissive` sẵn có |
| Cây xanh | Công viên Gia Định, Văn Thánh, bờ sông Thủ Thiêm, Thảo Điền, An Phú, Thảo Cầm Viên, Tao Đàn, Sala, Thanh Đa/Bình Quới | 12 mảng công viên ellipse + cây trong công viên/bờ sông/bờ kênh/ven đường/rải trong khu dân cư |

Nhà xa: khối hộp merged theo vật liệu (không phải từng mesh), tường
vertex-color pastel, mái đa dạng đỏ/xám/xanh (dốc 2 mái cho nhà thấp,
phẳng + khối thang máy/bồn nước trên mái), cửa sổ bằng texture canvas
256² tự vẽ (tile 4×4 cửa, UV theo kích thước thật) + emissiveMap cửa sổ
sáng ấm/lạnh ban đêm. Texture anisotropy 16; UV lặp (>1) nên `batch.ts`
không đưa vào atlas — không có bleed atlas. RNG riêng (seed cố định)
nên layout procedural gần ga không bị xáo trộn; vùng lõi gần ga, hành
lang đường/sông/kênh/công viên và footprint tháp có tên đều bị loại trừ
khỏi lưới nhà xa, không phá va chạm/tương tác gần ga (lớp xa không đăng
ký collider/nav nào).

### 6.3 Số lượng và ngân sách (đo bằng Node stub, không phải runtime GPU)

| | Desktop | Mobile (`isMobile` hoặc `?city=low`) |
|---|---|---|
| Khối nhà xa | 6.048 | 2.549 |
| Trong đó tháp | 543 | 239 |
| Cây xa | 2.741 | 1.480 |
| Triangles cộng thêm | 165.542 | 80.182 |
| Draw calls cộng thêm | **8** | **8** |

8 mesh merged: mặt đất, mặt nước, đường, nhà, cây, bê tông cầu, cáp cầu,
glow ban đêm. Trong ngân sách lane (≤15 draws, ≤350K tris). Mật độ theo
thiết bị qua `isMobile` sẵn có (`src/device.ts`), ghi đè bằng
`?city=low|high`. Tổng toàn cảnh mục tiêu ≤520 draws/≤1,2M tris cần đo
lại bằng `scripts/verify.mjs` sau khi gộp lane (VM không có Chrome GPU,
không khẳng định soi mắt runtime ở đợt này). `castShadow=false` cho toàn
bộ lớp xa để không phá shadow map gần ga.

### 6.4 Năm 2126 và giới hạn còn lại

- 2126: cửa sổ/đèn đường tắt (cơ chế emissive chết sẵn có + tint riêng
  trong `reclaimCityFor2126`), nhà/đất/đường/cầu nhuộm xám-xanh rêu,
  cây giữ xanh (thành phố bị thiên nhiên chiếm lại). Mặt nước ngập
  chi tiết vẫn chỉ ở gần ga; khu xa không có mặt nước ngập riêng và
  không có rêu procedural từng khối (vertex-color bị loại khỏi ageing
  trong `materials.ts`) — ghi nhận là giới hạn, đổi lại rẻ.
- Vị trí khu/tháp là xấp xỉ theo quan hệ tương đối + nén hướng tâm,
  không phải bản đồ đo đạc 1:1; một số tháp ngẫu nhiên của vòng skyline
  cũ (r 400–570) có thể giao nhau với khối nhà xa thấp — đọc như podium,
  chấp nhận ở LOD xa.
- Chưa soi mắt runtime: cần chụp overview ở bán kính ~1.200 và ~2.800,
  ban ngày + ban đêm + 2126, kiểm tra mép đĩa, shoreline Thủ Thiêm/
  An Khánh, vòng Thanh Đa và độ sáng cửa sổ sau khi gộp lane.

### 6.5 Nguồn bổ sung đợt này (chỉ đo vị trí/tỉ lệ/màu)

- Bình Quới–Thanh Đa: bán đảo ~550 ha, sông ôm 3 mặt + kênh Thanh Đa,
  tọa độ 10,82750/106,73694, làng du lịch Bình Quới, cư xá cũ:
  https://en.wikipedia.org/wiki/B%C3%ACnh_Qu%E1%BB%9Bi
  https://theinvestor.vn/forgotten-peninsula-in-hcmc-left-in-limbo-d4237.html
  https://vietcetera.com/en/a-30-year-old-urban-dream-returns-could-thanh-da-finally-catch-up-with-thao-dien
- Cầu Ba Son: 10,77955/106,71017, mở 28/04/2022, trụ tháp 113 m nghiêng
  về Thủ Thiêm, 6 làn:
  https://en.wikipedia.org/wiki/Ba_Son_Bridge
  https://www.wsp.com/en-sg/projects/thu-thiem-2-cable-stayed-bridge
- Cầu Thủ Thiêm: 10,78583/106,71833, mở 2008, 6 làn, Bình Thạnh ↔ Thủ Thiêm:
  https://en.wikipedia.org/wiki/Th%E1%BB%A7_Thi%C3%AAm_Bridge
- Thủ Thiêm/Empire City: tháp ở đã bàn giao, Empire 88 333 m **chưa xây**,
  công viên bờ sông ~14 ha:
  https://futuresoutheastasia.com/empire-city/
  https://www.oftmw.com/projects/empire-88-tower/
  https://saigon-scene.com/thu-thiem/
- Quận 1: Bitexco 262,5 m tại 10,77167/106,70444; Marina IFC 240 m;
  Vietcombank 206 m; IFC One 195,3 m; Saigon Centre 2 193,7 m;
  Times Square 164,9 m:
  https://en.wikipedia.org/wiki/Bitexco_Financial_Tower
  https://en.wikipedia.org/wiki/List_of_tallest_buildings_in_Ho_Chi_Minh_City
- Kênh Nhiêu Lộc–Thị Nghè ~9 km, đổ ra sông ở Ba Son, chi lưu Văn Thánh/
  Xuyên Tâm, hai bờ Hoàng Sa/Trường Sa trồng cây:
  https://en.wikipedia.org/wiki/Nhi%C3%AAu_L%E1%BB%99c%E2%80%93Th%E1%BB%8B_Ngh%C3%A8_Canal

## 7. Đợt dữ liệu OpenStreetMap thật 5 km (19/12/2026)

Anh Thành hỏi đường xá đã chính xác tuyệt đối chưa — bản trước là xấp xỉ
tương đối + nén hướng tâm, **chưa tuyệt đối**. Đợt này thay lớp cảnh xa
procedural bằng dữ liệu OpenStreetMap thật:

- Nguồn: OSM API `api/0.6/map` tải theo 96 ô ~1 km, một lần lúc build
  bằng `scripts/osm_build.py` (Overpass không truy cập được từ VM nên
  dùng API chính thức theo ô); trang chỉ đọc file tĩnh
  `public/data/osm-city.json.gz` (1,17 MB nén), không gọi OSM khi người
  dùng vào. Dữ liệu © OpenStreetMap contributors, giấy phép ODbL 1.0
  (https://www.openstreetmap.org/copyright); ghi công trong trang
  (thanh hướng dẫn + gợi ý toàn cảnh) và README.
- Toạ độ: gốc tại ga Tân Cảng (10,79865; 106,72332 theo node metro OSM),
  trục +z theo hướng tuyến metro thật (bearing 81,6° đo từ way subway
  qua ga), 1 đơn vị mô hình = 1 mét thật, **không nén hướng tâm**.
  Zoom toàn cảnh mở tới bán kính 6.500 để bao đĩa 5 km.
- Số lượng thật: **37.509 footprint nhà**, **21.136 đoạn đường** tổng
  ~1.970 km (gồm hai chiều đường đôi, đường nội bộ, hẻm, lối đi bộ),
  194 đa giác nước, 585 đa giác công viên/cây xanh, 28 đoạn metro/ray.
  Tuyến có tên đo được trong đĩa: Mai Chí Thọ 26,6 km (hai chiều),
  Phạm Văn Đồng 26,5 km, Võ Nguyên Giáp 17,6 km, Điện Biên Phủ 13,9 km,
  Nguyễn Hữu Cảnh 5,7 km, Xa lộ Hà Nội nằm trong Võ Nguyên Giáp/
  Song Hành, Trần Não + Nguyễn Văn Hưởng (Thảo Điền) 9,2 km.
- Dựng: mặt đường đúng tuyến tâm OSM + độ rộng theo thẻ `width`/`lanes`
  (thiếu thì theo cấp đường), vỉa hè + dải phân cách cho đường lớn,
  cầu nâng mặt cầu + trụ + trụ tháp/dây văng cho cầu có tên
  (Sài Gòn, Thủ Thiêm, Ba Son...), nhà đúng footprint OSM đùn theo
  chiều cao, sông/kênh/công viên đúng đa giác, tuyến metro/cầu cạn
  đúng tuyến. Gộp 9 mesh (+9 draw calls); ước tính tam giác lớp OSM
  ~0,62 triệu desktop / ~0,31 triệu mobile sau LOD (chưa đo runtime).
  LOD điện thoại bỏ nhà nhỏ xa + đường nhỏ xa (`?city=low|high` ghi đè).
- Vùng gần ga dựng tay (ga, Vinhomes, Saigon Pearl, The Manor, Pearl
  Plaza, bờ sông) giữ nguyên; nhà/đường OSM trong hình chữ nhật
  x[-300,430] z[-570,370] bị loại để không chồng lấn (412 nhà bị loại
  vì vùng này). Hệ quả: mạng đường thật nối vào đường gần ga dựng tay
  ở rìa vùng này, có thể lệch vài mét tại điểm nối.

### Mức chính xác trung thực

- **Khớp OSM 1:1**: vị trí/tuyến đường, footprint nhà, hình sông/kênh/
  công viên trong sai số của chính dữ liệu OSM (thường vài mét) +
  lượng tử hoá 0,5 m + đơn giản hoá đường cong 1–3 m.
- **Vẫn suy đoán**: chiều cao nhà — chỉ 247 nhà có thẻ `height` và 797
  nhà có `building:levels`, còn **36.465/37.509 nhà (97%) suy chiều cao**
  theo loại nhà + diện tích; độ rộng đường khi thiếu thẻ; màu tường/mái;
  vị trí cây trong công viên; cao độ mặt cầu.
- **Thiếu dữ liệu**: nhà chưa được vẽ trên OSM thì không có trong cảnh;
  hẻm nhỏ có thể thiếu; nhà trong vùng gần ga là bản dựng tay cũ,
  vị trí nén tương đối nên không khớp tuyệt đối với lớp OSM ở rìa.
- Đối chiếu Google Maps (tham chiếu vị trí, không chép ảnh): các tuyến
  Võ Nguyên Giáp, Điện Biên Phủ, Nguyễn Hữu Cảnh, Xa lộ Hà Nội,
  Mai Chí Thọ, đường Thảo Điền và cầu Sài Gòn/Thủ Thiêm/Ba Son nằm đúng
  vị trí tương đối theo dữ liệu OSM; chưa soi mắt runtime trên máy GPU
  thật để đối chiếu từng điểm nối.

## 8. Chuẩn hoá theo lớp bán kính + mặt đất/mật độ gần ga (19/12/2026)

Phương pháp anh Thành chốt: chuẩn hoá từ trung tâm ga Tân Cảng ra dần
theo lớp bán kính, chụp cắt lớp bản đồ/vệ tinh tham chiếu từng lớp rồi
tái tạo, QA kỹ từng lớp trước khi mở rộng tiếp. Ảnh vệ tinh chỉ là tham
chiếu; không chép ảnh Google vào sản phẩm, mặt đất và nhà lấp đầy dựng
procedural từ dữ liệu OSM thật (footprint/đường hẻm/công viên).

- **Lớp 0–300 m (ưu tiên đợt này):** trước đây nhà/đường OSM trong hình
  chữ nhật dựng tay x[-300,430] z[-570,370] bị loại hết nên khu Tân Cảng
  bắc ga trống trơn trên nền cát. Nay `scripts/osm_near_build.py` lấy
  lại dữ liệu OSM thật trong vùng này, trừ các hình chữ nhật loại trừ
  quanh ga, cầu cạn, Điện Biên Phủ/Cầu Sài Gòn, Nguyễn Hữu Cảnh, dãy
  nhà phố dựng tay, Vinhomes/Landmark 81, Pearl Plaza, Saigon Pearl,
  The Manor và lòng sông: **161 footprint nhà thật + 182 đoạn đường
  hẻm/đường nhỏ thật + 13 đa giác cây xanh** (`public/data/osm-near.json.gz`,
  7 KB nén). OSM chỉ gắn thẻ ~160 nhà trong vùng trong khi vệ tinh cho
  thấy nhà phố dày đặc, nên lấp thêm nhà phố procedural theo mạng hẻm
  thật (tránh footprint/đường thật bằng spatial hash, tránh vùng loại
  trừ và sông): tối đa 1.900 nhà desktop / 850 điện thoại, mái đủ tông
  đỏ/xám/xanh/be như vệ tinh, cây sân nhà rải kèm. Mức chuẩn: tuyến
  hẻm và 161 nhà thật khớp OSM; nhà lấp đầy đúng mật độ/tông màu khu
  dân cư nhưng vị trí từng căn là procedural, chưa khớp từng nhà trên
  vệ tinh.
- **Mặt đất mọi lớp:** bỏ đĩa cát một màu. Nền đô thị ô màu theo khu
  (bê tông ấm, sân xám, ô xanh, đất trống): ô 16 m trong 700 m, ô 64 m
  (điện thoại 96 m) tới 5,25 km; sân nhà (apron) quanh footprint trong
  1,4 km; vỉa hè/dải phân cách đường lớn đã có từ đợt OSM. Không thêm
  draw call (gộp chung mesh mặt đất/nhà/cây sẵn có), ước tính cộng
  ~93 nghìn tam giác desktop / ~45 nghìn điện thoại, chưa đo runtime.
- **Lớp 300 m–1 km:** nhà/đường OSM thật đã có từ đợt 5 km; đợt này
  thêm ô nền 16 m tới 700 m, sân nhà tới 1,4 km, một dải nhà lấp đầy
  phía tây tới ~700 m. Còn xấp xỉ: chiều cao nhà suy đoán, nhà chưa vẽ
  trên OSM vẫn thiếu ngoài dải lấp đầy.
- **Lớp 1–3 km và 3–5 km:** giữ nguyên dữ liệu OSM thật đợt trước, chỉ
  đổi nền ô màu và mái đa tông. Chưa QA từng lớp theo vệ tinh; chiều
  cao/màu mái vẫn suy đoán, LOD điện thoại bỏ nhà/đường nhỏ xa.

Giới hạn: chưa soi mắt runtime trên máy GPU thật; điểm nối nhà lấp đầy
với dãy nhà phố dựng tay và mép Vinhomes/Pearl Plaza cần anh chụp toàn
cảnh 0–300 m đối chiếu vệ tinh để QA lớp đầu trước khi chuẩn hoá tiếp
lớp 300 m–1 km.

## 9. Lớp quanh ga theo ảnh anh chụp 19/12 tối (khúc bắc–tây ga)

Ảnh toàn cảnh anh gửi: mảng cát trống lớn, công viên xanh phẳng ít cây,
tháp đen cửa sổ sáng đèn, nhà lấp đầy thưa ở mép. Đối chiếu dữ liệu:

- **Mảng trống ngoài đời là khu dân cư nhà phố dày đặc** Tân Cảng–Bình
  Thạnh (Nguyễn Văn Thương, Xô Viết Nghệ Tĩnh, Đinh Bộ Lĩnh) — OSM chỉ
  gắn thẻ khoảng 30 footprint mỗi ô 200 m ở đây trong khi vệ tinh là
  nhà san sát, và nhà lấp đầy procedural trước đây chỉ phủ tới 330 m.
  Đã mở vùng lấp đầy lớp 300 m–1,2 km phía bắc/tây (trần 4.300 nhà
  desktop / 1.700 điện thoại), mặt đất tông đô thị sẫm hơn, ô mịn 16 m
  tới 1.150 m. Vị trí từng căn lấp đầy vẫn là procedural theo mật độ,
  chưa khớp từng nhà trên vệ tinh.
- **Công viên:** lỗi đếm cây theo tổng toàn cục khiến các công viên sau
  gần như không có cây. Đã sửa đếm theo từng công viên, mật độ cây tán
  + cây tầng dưới, lối đi bộ cắt qua công viên lớn, tông cỏ đa dạng.
- **Tháp/nhà ban ngày:** kính vẽ cứng màu vàng sáng vào albedo và mặt
  tiền tháp tối. Đã đổi kính ban ngày xanh xám phản chiếu, đèn vàng chỉ
  còn ở lớp phát sáng ban đêm, mặt tiền tháp tông sáng tự nhiên.
