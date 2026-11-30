# Chạy mô hình nền trong Web Worker

Thay cho câu "Không dùng Web Worker ở v1" trong [ADR-0003](./0003-own-training-layer-compatible-output.md).

Đo ở #4 trên Intel UHD: khi chạy thử bằng webcam, việc dispatch các op WebGL của MobileNet trên luồng chính làm giao diện tụt xuống 49,6 fps (giới hạn 15 lần/giây thì còn 55,7 fps). Vì vậy **mô hình nền của dự án đang mở (MobileNet, PoseNet hoặc Speech Commands) chạy trong một Web Worker** (`src/worker/inference.worker.ts`), dùng backend WebGL của TF.js qua `OffscreenCanvas`. Luồng chính chỉ lấy khung hình (gửi `ImageBitmap`, chuyển quyền sở hữu nên không phải sao chép) hoặc spectrogram, rồi nhận lại embedding và keypoints.

**Phân chia:**
- **Trong worker:** tính đặc trưng khi thu mẫu, khi chạy thử và khi mở `.tmc`, cùng việc xuất gói mô hình (vì mô hình nền nằm ở đây; phần head được gửi sang dưới dạng artifacts).
- **Trên luồng chính:** huấn luyện phần head (đầu vào chỉ là embedding, nhỏ) và dự đoán của head khi chạy thử (một vài lớp Dense). Nhờ vậy dừng huấn luyện, tiến độ từng epoch và báo lỗi bộ nhớ vẫn giữ như cũ (FR-TRN-006/007/008).
- **Fallback:** nếu môi trường không có `Worker`, `OffscreenCanvas` hoặc không chạy được WebGL trong worker, hoặc worker không khởi động được, thì mọi thứ chạy trên luồng chính như trước. Cùng một mã nguồn (`src/core/extractor.ts`) chạy ở cả hai nơi. `<html data-inference="worker|main">` cho biết đường nào đang dùng.

**Lựa chọn đã cân nhắc:**
- Huấn luyện cũng trong worker: phải chuyển toàn bộ embedding qua lại và viết lại phần dừng/tiến độ/lỗi. Huấn luyện head không phải nguyên nhân tụt khung hình.
- Chỉ giới hạn số lần dự đoán mỗi giây: đã làm ở #4, vẫn chưa đạt 60 fps.

**Hệ quả:**
- Hai bản TF.js cùng chạy (luồng chính cho head, worker cho mô hình nền), mỗi bản một WebGL context. Mô hình nền chỉ nằm trong worker nên bộ nhớ không bị nhân đôi; gói build có thêm một chunk worker khoảng 1,9 MB.
- Electron và Capacitor đều hỗ trợ module worker và `OffscreenCanvas` (Chromium); đường dẫn mô hình được truyền dạng tuyệt đối vì worker có base URL khác trang.
- Xuất gói Image tạo một container chứa mô hình nền dùng chung; head chỉ dùng cho một lần xuất được giải phóng trọng số tường minh (NFR-REL-002, có unit test).
- Worker khởi động chậm hơn: khoảng 4,8 giây so với 0,9 giây trên luồng chính (nạp TF.js và biên dịch shader trong một WebGL context mới). Thời gian này nằm trong lúc mở dự án, khi các nút vẫn bị khoá.
- Worker xử lý tin nhắn theo thứ tự: trong lúc xuất mô hình hoặc mở `.tmc`, chạy thử tạm dừng cho đến khi xong.
- Worker bị lỗi, bị tắt hoặc không trả lời (hết thời gian chờ) thì mọi lần gọi sau đều bị từ chối; mở lại dự án sẽ tạo worker mới. Không tự chuyển về luồng chính giữa chừng.
- FR-TRN-008: khi lỗi GPU khiến luồng chính chuyển sang WASM, mô hình nền được nạp lại **trên luồng chính** (WASM), không trong worker.
