# Tự viết lớp huấn luyện trên tfjs 4.x nhưng giữ đầu ra tương thích với `@teachablemachine/*`

Thư viện `@teachablemachine/image|pose|audio` ghim tfjs 1.3.1 (năm 2019) và ít được bảo trì. Nhóm tự viết một lớp huấn luyện mỏng trên tfjs 4.x, dùng đúng mô hình nền (MobileNet v2 α0.35 cắt ở `out_relu`, PoseNet MobileNetV1 0.75/257/16, Speech Commands BROWSER_FFT), đúng cấu trúc phần head và đúng định dạng `metadata.json` như bản gốc. Thư viện chính thức được dùng làm **chuẩn kiểm tra** trên CI: gói mô hình xuất ra phải load được bằng thư viện đó và cho cùng kết quả (SRS FR-EXP-002).

**Audio (#14):** phần head là **một lớp Dense softmax** trên đầu ra `dense_1` (2000) của Speech Commands — đúng như transfer learning của `@tensorflow-models/speech-commands` 0.4.0 (thư viện mà gói Audio của Teachable Machine dùng), không phải dense(100) + softmax như Image/Pose. Khung spectrogram lấy theo nhịp đồng hồ âm thanh (mỗi 1024 mẫu ở 44,1 kHz) thay vì `setInterval` của thư viện, nên không trùng hay mất khung; các ô -Infinity (im lặng tuyệt đối) được thay bằng -160 dB thay vì bỏ cả khung.

**Hệ quả:**
- Không "nâng cấp" mô hình nền (ví dụ MoveNet thay cho PoseNet) nếu thay đổi đó phá vỡ tương thích. Mọi thay đổi về mô hình nền phải có ADR mới.
- Embedding được tính ngay khi thêm mẫu. Khi huấn luyện chỉ train phần head trên luồng chính, nhường frame bằng `tf.nextFrame`. Mô hình nền chạy trong Web Worker: xem [ADR-0006](./0006-inference-in-web-worker.md) (thay cho "không dùng Web Worker ở v1").
