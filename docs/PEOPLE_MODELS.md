# Model người 3D — nguồn, giấy phép, tích hợp

Hành khách NPC và người truy cập realtime ở gần dùng model người rigged thật
thay cho thân hộp procedural. Người ở xa vẫn dùng thân instanced cũ (LOD).

## Nguồn và giấy phép

| File | Model gốc | Tác giả | Nguồn | Giấy phép |
| --- | --- | --- | --- | --- |
| `public/models/people/man-casual.glb` | Casual Character (Ultimate Modular Men) | Quaternius | https://poly.pizza/m/kZ3DmIoGip | CC0 1.0 |
| `public/models/people/man-hoodie.glb` | Hoodie Character (Ultimate Modular Men) | Quaternius | https://poly.pizza/m/gKLBoRsyKe | CC0 1.0 |
| `public/models/people/man-business.glb` | Business Man (Ultimate Modular Men) | Quaternius | https://poly.pizza/m/JFrLIKqvCH | CC0 1.0 |
| `public/models/people/woman-casual.glb` | Animated Woman (Ultimate Modular Women) | Quaternius | https://poly.pizza/m/nIItLV9nxS | CC0 1.0 |
| `public/models/people/woman-dress.glb` | Animated Woman (Ultimate Modular Women) | Quaternius | https://poly.pizza/m/qJ2gsTUBHL | CC0 1.0 |

- Bundle gốc: Ultimate Modular Men Pack
  (https://poly.pizza/bundle/Ultimate-Modular-Men-Pack-ZiH8muWqwQ) và
  Ultimate Modular Women Pack
  (https://poly.pizza/bundle/Ultimate-Modular-Women-Pack-aCBDXDdTNN),
  trang tác giả https://quaternius.com. Poly Pizza ghi **CC0 1.0** cho từng
  model trên (kiểm tra 19/12/2026); CC0 cho phép dùng thương mại, sửa đổi và
  phân phối lại file, không bắt buộc ghi công — dự án vẫn ghi công ở đây và
  trong README.
- Lưu ý giấy phép Quaternius: từ 28/08/2026 một số pack mới của Quaternius
  chuyển sang Quaternius Asset License (QAL), cấm phân phối lại file asset
  độc lập. Hai pack Ultimate Modular Men/Women là pack cũ vẫn ghi CC0 trên
  Poly Pizza tại thời điểm tải; chỉ dùng đúng 5 model đã kiểm tra CC0 ở bảng
  trên. Mẫu "Suit" của Women Pack ghi CC-BY 3.0 trên Poly Pizza nên **không**
  lấy. Mixamo không dùng vì điều khoản không cho phân phối lại file model
  trong repo public. Kenney Mini/Blocky Characters (CC0, có clip sit) là ứng
  viên dự phòng nhưng tỉ lệ chibi/blocky, kém "đàng hoàng" hơn cho ga thật.
- File giấy phép kèm theo: `public/models/people/LICENSE.txt`.

## Xử lý file

Model gốc ~1,43–1,53MB/mẫu, 5.776–6.632 tris, 24 clip. Đã xử lý bằng
glTF-Transform: giữ 6 clip `Idle, Idle_Neutral, Walk, Run, Wave, Interact`
(chỉ ship trong `man-casual.glb`, 4 file còn lại dùng chung clip retarget
theo tên xương vì cùng rig), resample animation, weld/dedup/prune, quantize
+ nén meshopt. Kết quả ~337–363KB/mẫu, tổng ~1,7MB tải lười sau khi cảnh
đã chạy (không chặn boot; tải lỗi thì thân instanced cũ vẫn hoạt động).

## Tích hợp (`src/peopleModels.ts`)

- `PeopleModels.resolve(claims, cameraPos)` chọn người gần nhất trong 42m:
  NPC tối đa 20 (desktop) / 12 (cảm ứng), realtime mỗi niên đại 16 / 10.
  Người được chọn ẩn thân instanced, hiện model rigged; còn lại giữ nguyên
  instanced nên 76 NPC + 100 người realtime không sập mobile.
- Chi phí trần khi đủ suất: NPC 20 × ~10 draw / ~6k tris ≈ 200 draw /
  120k tris cộng thêm (mobile 12 ≈ 120 draw / 72k tris); realtime cộng
  tương tự theo số người thật gần. Đây là mức trần lý thuyết khi mọi suất
  đều có người trong 42m — cần đo draws/tris runtime trên máy thật.
- Animation khớp trạng thái: NPC idle/walk (tốc độ clip theo tốc độ đi),
  realtime idle/walk/run; pack không có clip ngồi/ngồi xổm nên `sit/crouch`
  gập xương đùi/cẳng chân procedural sau mixer và hạ gốc model. `Wave` và
  `Interact` đã sẵn trong pool cho tương tác sau này.
- Phân biệt người: 6 suất biến thể nam/nữ (5 file; suất nữ thứ ba dùng lại
  `woman-casual` với tóc đen + tông áo khác) + nhuộm màu áo theo seed ổn định.
  Tóc luôn màu tự nhiên đen/nâu (đặt tuyệt đối, kể cả tóc vàng/đỏ gốc của
  model) để hợp hành khách ga metro Việt Nam. Mẫu `woman-punk` (tóc tím
  dựng, trang phục hở) đã gỡ khỏi pool và xóa file ngày 19/12/2026 vì
  không hợp cảnh ga
  (NPC theo chỉ số, realtime theo id + màu áo đã broadcast). Tên trên đầu
  realtime giữ nguyên. Va chạm, đường đi, lịch tàu và giao thức realtime
  không đổi.
- Chưa soi mắt runtime (VM không có Chrome GPU): hướng mặt model, độ khớp
  chân khi ngồi, tỉ lệ chiều cao 1,7m chuẩn hoá theo bounding box và độ
  mượt cần kiểm chứng trên điện thoại/máy thật sau deploy.
