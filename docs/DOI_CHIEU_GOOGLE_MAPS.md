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
