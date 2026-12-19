# Realtime nhiều người — Ga Tân Cảng 3D

Người truy cập thấy lẫn nhau trực tiếp trong ga: mỗi người là một **model
người 3D đầy đủ** (đầu, thân, tay, chân chuyển động như hành khách NPC),
không phải biểu tượng/avatar phẳng. Tên hiển thị trên đầu chỉ là nhãn phụ.

## Trải nghiệm

- **Mặc định giờ thật:** đồng hồ ga = giờ thật Việt Nam
  (`Asia/Ho_Chi_Minh`) chạy đúng tốc độ thật. Ánh sáng nội suy liên tục
  giữa các mốc Sáng 07:30 / Chiều 17:26 / Tối 20:30 theo giờ thật; tàu và
  bảng LED theo lịch thật tại giờ thật (tàu chỉ xuất hiện ~15 giây trước
  phút lịch). Mọi người thấy cùng một chuyến tàu.
- **Mốc giờ có sẵn là riêng từng màn hình:** bấm Sáng/Chiều/Tối (phím
  1/2/3, L) thì timelapse + đồng hồ x60 + tàu/bảng theo giờ đã chọn **chỉ
  trên màn của người đó**. Model 3D của họ vẫn hiện bình thường cho người
  khác. Nút **Giờ thật** quay về đồng hồ thật.
- **Đặt tên:** lần đầu vào trang gợi ý đặt tên (thẻ không chặn màn hình),
  đổi tên bất cứ lúc nào bằng nút tên trên HUD, tên nhớ trong
  `localStorage` trên máy của họ. Không tài khoản/mật khẩu. Giới hạn 24 ký
  tự, lọc từ thô tục (Việt + Anh), trùng tên trong phòng thì server thêm
  hậu tố nhẹ (`Thành #2`).
- **Model người:** màu áo + kiểu tóc (ngắn/dài/mũ/búi) phân biệt từng
  người; trạng thái đồng bộ gồm vị trí, hướng nhìn, tốc độ và tư thế
  `stand/walk/run/crouch/sit/aboard/overview` (đứng/đi/chạy/ngồi thấp/
  ngồi ghế/lên tàu/toàn cảnh) nên tay chân cử động đúng. Nhảy khu vực
  (5–9) thì model nhảy theo, không trượt xuyên ga. Người ở năm 2126 chỉ
  thấy nhau trong cảnh 2126, người 2026 thấy nhau ở 2026.
- HUD hiện số người đang trong ga; nút **Nhiều người** tắt/bật chế độ này
  (nhớ lựa chọn). Server lỗi/chưa deploy thì trang chạy một mình bình
  thường và tự nối lại ngầm (backoff 1–15 giây).

## Kiến trúc

```
Trình duyệt A ──wss /realtime──┐
Trình duyệt B ──wss /realtime──┼─ OpenResty (443, TLS) ── ws 127.0.0.1:8787
Trình duyệt C ──wss /realtime──┘        server/realtime.mjs (Node, 0 dependency)
```

- **Server relay** (`server/realtime.mjs`): Node thuần, tự viết khung
  WebSocket RFC 6455, không framework/dependency. Một phòng chung "ga",
  tối đa **100 người/phòng** (`MAX_PEERS`); đầy phòng thì client nhận
  `full`, hiện "Ga đã đủ người" và chơi một mình. Không lưu trữ gì: người
  chơi chỉ tồn tại khi socket còn mở; không log IP, không lịch sử.
- **Client** (`src/realtime.ts`): gửi trạng thái **10 lần/giây**, nội suy
  vị trí/hướng phía nhận (damp ~12/s, nhảy >8m thì snap), dựng model bằng
  `InstancedMesh` theo bộ phận cơ thể (14 mesh/cảnh, tối đa 100 người,
  không thêm draw call theo số người). Va chạm nhẹ với người thật như NPC.
- **Đồng hồ** (`src/schedule.ts`, `src/illumination.ts`): hai chế độ
  `real` (mặc định) và `preset` (x60, riêng từng màn). Lịch tàu/bảng LED
  dùng chung một `sceneNow()` nên tự khớp chế độ đang chọn.

## Giao thức (JSON, mỗi tin ≤ 2 KB)

| Chiều | Tin | Nội dung |
|---|---|---|
| C→S | `hello` | `{name?}` — vào phòng, nhận danh tính |
| S→C | `welcome` | `{id, name, shirt, hair, count, peers[]}` |
| S→C | `join` / `leave` | người vào/ra + `count` |
| C→S | `state` | `{state:{x,y,z,yaw,pitch,speed,pose,zone,era}}` 10 Hz |
| S→C | `state` | relay kèm `id` người gửi |
| C→S | `name` | đổi tên bất cứ lúc nào |
| S→C | `rename` / `name` | tên mới của người khác / của mình (đã lọc + chống trùng) |
| C→S/S→C | `ping`/`pong` | giữ kết nối, đo độ trễ |
| S→C | `full` | phòng đủ 100 người |
| S→C | `error` | `rate-limit` rồi ngắt |

Server kiểm tra + kẹp mọi trường trạng thái (tọa độ hữu hạn trong biên ga,
tư thế/khu vực/năm theo danh sách cho phép), giới hạn **30 tin/giây/client**,
tin >2 KB hoặc khung không mask thì ngắt. Heartbeat ping 20 giây, socket
im lặng 45 giây bị dọn (tab treo/mất mạng di động).

## Riêng tư / an toàn

- Không tài khoản, không mật khẩu, không cookie; tên + lựa chọn bật/tắt chỉ
  nằm trong `localStorage` của trình duyệt người dùng.
- Server không ghi đĩa, không log IP/tên/tọa độ; restart là quên sạch.
- Tên hiển thị lọc ký tự điều khiển/markup + danh sách từ thô tục cơ bản;
  đây là lọc nhẹ cho nhãn công khai, không thay kiểm duyệt.
- Chống spam: giới hạn tần suất/kích thước như trên, trần 100 người/phòng,
  trạng thái bị kẹp biên nên client xấu không phá được màn hình người khác.
- Chưa có chat văn bản/giọng nói (tránh bề mặt lạm dụng ở bản đầu).

## Chi phí vận hành trên VPS .88

Rất nhẹ: một tiến trình Node, RAM vài chục MB (giới hạn systemd 256 MB),
CPU gần như 0 khi ít người. Băng thông: trạng thái ~150 byte × 10 Hz =
~12 kbps/người gửi; phát lại cho 99 người còn lại ở phòng đầy ≈ 1,2 Mbps
ra — vẫn nhỏ so với tải trang 3D. Không cần database/Redis ở quy mô này;
muốn >100 người/phòng hoặc nhiều phòng thì mới cần sharding/pub-sub.

## Deploy (agent chính duyệt rồi mới làm — lane này chưa deploy server)

1. Chép repo (hoặc riêng `server/`) lên VPS, ví dụ `/opt/saigon-platform`.
2. Cài service: chép `server/tancang-realtime.service` vào
   `/etc/systemd/system/`, sửa `User`/`WorkingDirectory` nếu cần,
   `systemctl daemon-reload && systemctl enable --now tancang-realtime`.
   Kiểm tra: `curl http://127.0.0.1:8787/healthz`.
3. Thêm `server/openresty-realtime.conf` vào server block 443 của
   `tancang.leadsfinder.vn`, `openresty -t && openresty -s reload`
   (trong container 1Panel: `docker exec 1Panel-openresty-5TMf ...`).
4. Deploy bản web mới như thường lệ (build + rsync `dist/`). Thứ tự không
   quan trọng: web mới + server chưa có = chơi một mình; server có trước
   cũng vô hại.
5. Kiểm chứng: mở trang ở hai trình duyệt/điện thoại, đặt hai tên khác
   nhau, đi lại trong ga và nhìn thấy model 3D của nhau; HUD đếm đúng số
   người; bấm Tối ở một máy thì máy kia vẫn giờ thật.

Docker thay systemd cũng được: `node:22-alpine`, chạy
`node server/realtime.mjs`, publish `127.0.0.1:8787:8787`,
`restart: unless-stopped`.

## Kiểm chứng đã chạy

- `node server/test-realtime.mjs` — 2 client giả lập thật qua socket:
  handshake, welcome, thấy nhau khi vào, relay di chuyển/tư thế, trạng
  thái lỗi bị bỏ + kẹp biên, đổi tên, trùng tên thêm `#2`, lọc thô tục,
  ping/pong, rời phòng. **ALL PASS.**
- `node scripts/test-schedule.mjs` — gồm kiểm tra giờ Việt Nam
  (`vnNow`, qua nửa đêm VN), mặc định real, preset x60. **ALL PASS.**
- `npm run build` — **PASS.**
- Chưa soi mắt runtime trên máy GPU thật (VM không có Chrome GPU): độ mượt
  model người, nhãn tên và va chạm cần kiểm chứng trên điện thoại sau deploy.
