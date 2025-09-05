# Xiangqi Realtime Server (Node.js + Socket.IO)

Server bao gồm 3 namespace:
- `/game`: Cờ tướng (Xiangqi) online – **server-authoritative** (xác thực luật ở server)
- `/whiteboard`: Vẽ real-time (lưu stroke theo room)
- `/rtc`: WebRTC signaling (gọi audio/video)

## Yêu cầu
- Node.js >= 18, npm

## Cài đặt & chạy
```bash
npm install
cp .env.example .env     # (sửa PORT nếu muốn)
npm run dev              # hoặc: npm start
```

Server mặc định chạy ở `http://localhost:3000`.

## Kết nối từ client
```js
import { io } from "socket.io-client";

// Game (cờ tướng)
const game = io("http://localhost:3000/game");

// Whiteboard
const wb = io("http://localhost:3000/whiteboard");

// WebRTC signaling
const rtc = io("http://localhost:3000/rtc");
```

---

## API: /game (cờ tướng)

**Tạo phòng**
```js
game.emit("game:create", { roomId: "abc", base: 600, increment: 2 }); // base (giây), increment (giây)
```

**Vào phòng**
```js
game.emit("game:join", { roomId: "abc" });  // Trả về vai trò: red/black/spectator
```

**Gửi nước đi**
```js
// Tọa độ dùng hệ 0-index: r (0..9), c (0..8)
game.emit("game:move", { roomId: "abc", move: { from: { r: 9, c: 0 }, to: { r: 8, c: 0 } } });
```

**Đầu hàng**
```js
game.emit("game:resign", { roomId: "abc" });
```

**Yêu cầu state hiện tại**
```js
game.emit("game:requestState", { roomId: "abc" });
```

**Sự kiện server gửi về**
- `game:state` → trạng thái phòng (board, turn, fen, lịch sử, người chơi, thời gian còn lại)
- `game:clock` → cập nhật đồng hồ mỗi giây
- `game:invalid` → nước đi không hợp lệ (msg)
- `game:over` → ván kết thúc `{ winner, reason }`

> Luật: tượng không qua sông, sĩ/soái ở trong cung, xe/pháo/mã chặn chân/nhãn, tốt qua sông đi ngang, cấm tướng đối mặt, không được để tướng mình bị chiếu sau khi đi, v.v.

---

## API: /whiteboard

**Tham gia & đồng bộ**
```js
wb.emit("join", { roomId: "board-1" });
wb.on("whiteboard:sync", (strokes) => { /* render lại tất cả */ });
```

**Vẽ stroke**
```js
wb.emit("draw:stroke", { roomId: "board-1", stroke: { id: "s1", points: [{x:10,y:10,t:0},{x:20,y:12,t:5}], color: "#fff", width: 3 } });
```

**Xóa bảng**
```js
wb.emit("clear:board", { roomId: "board-1" });
```

**Server events**
- `draw:stroke` (phát cho người khác)
- `clear:board`

---

## API: /rtc (signaling)

**Join & signal**
```js
rtc.emit("join", { roomId: "call-1" });
rtc.emit("webrtc:signal", { roomId: "call-1", data: offerOrAnswerOrIce });
```

**Server events**
- `peer:join` / `peer:left`
- `webrtc:signal`

---

## Cấu trúc thư mục
```
src/
  index.js
  namespaces/
    game.js
    whiteboard.js
    rtc.js
  xiangqi/
    engine.js
```

> Đây là MVP có thể triển khai ngay. State giữ trong RAM để đơn giản. Bạn có thể đưa vào Redis/Postgres và phát triển tiếp (lưu PGN/FEN, ELO, khán giả, undo/redo, v.v.).