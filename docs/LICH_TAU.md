# Lịch tàu thật tại Ga Tân Cảng (L1-05)

Tàu trong cảnh và bảng LED chạy theo biểu đồ chạy tàu Metro số 1
(Bến Thành – Suối Tiên) **áp dụng từ 02/12/2026**, phê duyệt tại
**Quyết định 1848/QĐ-TTQLGTCC ngày 01/12/2026**, **áp dụng đến hết
31/12/2026**. Sau mốc này biểu đồ có thể thay đổi; số liệu trong
`src/schedule.ts` cần cập nhật theo biểu đồ mới.

## Nguồn và mức chắc chắn

- Khung biểu đồ 02/12/2026 (giờ mở/đóng tuyến, giãn cách cao điểm,
  tổng lượt theo loại ngày) đối chiếu chéo từ: thông báo chính thức
  HURC1 ngày 02/12/2026, cổng thông tin điện tử TP.HCM, Tuổi Trẻ,
  Dân trí, Vietnamnet (01–02/12/2026) và trang tổng hợp
  mrtdi.com/lich-tau-chay-metro-hcm. Các nguồn thống nhất tổng lượt:
  **246 lượt** thứ Hai–Năm, **254 lượt** thứ Sáu, **250 lượt**
  thứ Bảy–Chủ nhật, **264 lượt** ngày 24/12 và 31/12/2026.
- Giờ từng phút chiều Bến Thành thứ Hai–Năm lấy từ ảnh lịch biểu đồ
  **02/01/2026** (cùng số chuyến và giãn cách với biểu đồ mới, mrtdi
  đối chiếu với biểu đồ 02/12/2026). Đây **không** phải ảnh lịch
  chính thức tháng 12/2026; mức chắc chắn là "trùng số chuyến/giãn
  cách đã công bố", không khẳng định trùng từng phút với bản in
  tháng 12.
- Chiều Suối Tiên → Bến Thành và bảng thứ Bảy–Chủ nhật không có giờ
  từng phút công bố trong các nguồn trên: được **suy ra** từ giãn cách
  và khung cao điểm đã công bố (xem dưới), giữ đúng tổng lượt.

## Khung vận hành

- Tàu đầu rời hai đầu tuyến **05:00**. Chuyến cuối rời đầu tuyến
  **22:00** thứ Hai–Năm, **23:00** thứ Sáu–Chủ nhật và ngày đặc biệt.
- Toàn tuyến ~29 phút, 14 ga. Tân Cảng cách Bến Thành 8 phút, cách
  Suối Tiên 21 phút, nên giờ rời Tân Cảng = giờ rời Bến Thành + 8
  phút (chiều Suối Tiên) hoặc giờ rời Suối Tiên + 21 phút (chiều
  Bến Thành). Chuyến đầu qua Tân Cảng: 05:08 đi Suối Tiên, 05:21 đi
  Bến Thành; chuyến cuối: 22:08/23:08 và 22:21/23:21 tương ứng.
- Ke 2 (sân ga A, phía trong) đi Bến Thành; ke 3 (sân ga B, phía
  trong) đi Bến xe Suối Tiên. Ke 1/4 phía ngoài chờ Metro số 5,
  không có tàu.

## Theo loại ngày

Loại ngày lấy theo ngày thật của người xem (cộng số ngày cảnh đã
trôi qua nửa đêm).

| Loại ngày | Lượt/ngày | Khung giờ | Ghi chú |
|---|---|---|---|
| Thứ Hai–Năm | 246 (123/hướng) | 05:00–22:00 | Cao điểm 6 phút 07:00–09:00 và 17:00–19:00 tại Bến Thành |
| Thứ Sáu | 254 (127/hướng) | 05:00–23:00 | Như thứ Hai–Năm, thêm 22:15/22:30/22:45/23:00 (giãn cách 15 phút sau 22:00) |
| Thứ Bảy–CN | 250 (125/hướng) | 05:00–23:00 | Suy ra: giãn cách 7–8 phút cao điểm 10:07–13:02 và 15:10–20:40, thường 10 phút, **12 phút sau 22:00** |
| 24/12 & 31/12/2026 | 264 (132/hướng) | 05:00–23:00 | Cao điểm chiều 17:00–19:30 giãn cách 6 phút, sau 22:00 giãn cách 10–12 phút; suy ra từ bảng ngày thường cộng chuyến |

Chiều Suối Tiên → Bến Thành suy ra theo pha cao điểm đã công bố tại
Suối Tiên (06:28–09:24, 11:32–12:52, 16:30–19:34 thứ Hai–Sáu):
giãn cách 6–7 phút trong cao điểm, 8–15 phút ngoài cao điểm, cùng
tổng lượt từng loại ngày.

## Cách cảnh vận hành

- **Đồng hồ cảnh x60**: bắt đầu ở giờ preset đang chọn
  (07:30/17:26/20:30), chạy 1 giây thật = 1 phút cảnh. Chuyển preset
  bằng timelapse thì đồng hồ chạy theo hiệu ứng rồi tiếp tục x60 từ
  giờ preset mới. HUD hiển thị giờ cảnh đang chạy.
- **Tàu**: vào ga giảm tốc, dừng đón khách, cửa tàu và PSD mở/đóng
  đồng bộ, rời ga tăng tốc, neo quanh phút rời ga theo lịch. Vì đồng
  hồ x60, dwell thật ~30 giây cảnh chỉ còn 0,5 giây thật nên chuyển
  động tàu được nới trong thời gian thật: vào ga 8 giây, dừng 7 giây
  (cửa mở trọn ~4,6 giây), rời ga 8 giây. Giờ cao điểm giãn cách
  6 phút cảnh = 6 giây thật, ngắn hơn một chu trình tàu, nên không
  phải chuyến cao điểm nào cũng có đoàn tàu riêng xuất hiện; bảng LED
  vẫn đúng lịch từng chuyến. Hai chiều có thể có tàu cùng lúc.
- **Bảng LED**: đúng mẫu đen/chữ cam trong ảnh thật. Ke 2/ke 3 mỗi
  ke 3 bảng treo (số ke lớn, hai chuyến kế tiếp của hướng đó, đồng
  hồ tích hợp). Sảnh vé có **2 bảng rộng, một bảng cho mỗi hàng cổng
  soát vé**, treo trước hàng cổng dưới tuyến biển "Cửa vào": nửa trái
  "2 Ben Thanh" hai chuyến, đồng hồ ở giữa, nửa phải "Suoi Tien
  Terminal 3" hai chuyến — đối chiếu ảnh Google Maps 09/2026 anh gửi
  và V24-07. Trước đợt rà soát 19/12 số lượng/vị trí bảng sảnh là
  **ước lượng** (2 bảng đồng hồ 3,1m + 5 đồng hồ rời ở ke ga), không
  theo bản vẽ vì bản vẽ MAUR không công khai; nay bỏ đồng hồ rời,
  đồng hồ tích hợp trong bảng như ảnh thật. Ngoài giờ vận hành bảng
  hiện chuyến đầu ngày mai. Canvas chỉ vẽ lại khi phút cảnh hoặc
  trạng thái tàu đổi.

## Kiểm chứng

`node scripts/test-schedule.mjs` kiểm tra logic lịch: tổng lượt
246/254/250/264, chuyến đầu/cuối qua Tân Cảng, giãn cách sau 22:00,
chuyến kế tiếp tại các giờ preset, qua nửa đêm, ngày đặc biệt
24/12 + 31/12/2026, đồng hồ cảnh x60 và nhảy preset.
