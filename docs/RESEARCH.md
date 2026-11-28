# Nghiên cứu tính năng Google Teachable Machine

> Tài liệu đầu vào cho [SRS](./SRS.md). Khảo sát ngày 2026-11-28.
> Thuật ngữ theo [GLOSSARY](../GLOSSARY.md).

## 0. Phương pháp và nguồn

Teachable Machine (TM) là ứng dụng web một trang (SPA). Tải trang `/faq` thông thường chỉ nhận về tiêu đề, nên dữ liệu được lấy từ ba nguồn sau:

| Ký hiệu | Nguồn | Dùng cho |
|---|---|---|
| [S1] | `https://teachablemachine.withgoogle.com/assets/i18n/en.json` | Toàn bộ chuỗi giao diện và FAQ (nguyên văn) |
| [S2] | `https://teachablemachine.withgoogle.com/dist/index.bundle.js` | Giá trị mặc định trong bundle |
| [S3] | `https://github.com/googlecreativelab/teachablemachine-community` | Thư viện `@teachablemachine/image|pose|audio`, code mẫu |

Mục nào đánh dấu **(chưa xác minh)** là suy luận, chưa đối chiếu trực tiếp trên giao diện.

## 1. Loại dự án

| Loại | Đầu vào mẫu | Nguồn dữ liệu | Ràng buộc | Nguồn |
|---|---|---|---|---|
| **Image – standard** | Ảnh màu 224×224 (tự cắt vuông) | Webcam (có lật camera), tải file .png/.jpg/.jpeg/.bmp, kéo thả, zip mẫu, Google Drive | Tối thiểu 1 mẫu/lớp; model khoảng 5 MB | S1, S2 |
| **Image – embedded** | Ảnh xám 96×96 | Như trên, thêm input "Device" (Arduino + Processing, localhost:8889) và "Websocket" | Model khoảng 500 KB, dành cho vi điều khiển | S1, S2 |
| **Audio** | Đoạn âm thanh 1 giây | Micro (ghi 5 giây rồi tách thành các mẫu 1 giây), zip do chính TM tạo, Drive. **Không nhận mp3 bên ngoài** | Bắt buộc lớp **Background Noise** đứng đầu, không xoá/tắt được, cần ≥ 20 giây. Mỗi lớp khác cần ≥ 8 mẫu. Cần ≥ 2 lớp | S1, S2 |
| **Pose** | Khung hình chứa người | Webcam, tải file | PoseNet nhạy với vị trí của người trong khung hình | S1 |

## 2. Quy trình: Gather → Train → Preview → Export

### 2.1 Gather – quản lý lớp và mẫu [S1]
- Đổi tên lớp ngay tại chỗ; tên phải là duy nhất.
- Thêm lớp, xoá lớp, tắt/bật lớp (Disable/Enable).
- Remove All Samples, Download Samples (zip), Save Samples to Drive, "See all samples".
- **Webcam:** nút *Hold to Record*. Settings gồm FPS, Hold to Record ON/OFF, Delay (s), Duration (s). Bộ ghi hẹn giờ trong bundle mặc định fps 60, delay 0, duration 1 **(chưa xác minh đây có phải mặc định của panel webcam)**.
- **Audio:** mặc định ghi 5 giây, có nút "Extract Sample"; khi Preview dùng Overlap Factor 0.5.

### 2.2 Train [S1, S2]
- Nút "Train Model" và "Stop Training", kèm cảnh báo *"Don't switch tabs!"*.
- **Advanced settings:** Epochs, Batch Size (16/32/64/128/256/512), Learning Rate, nút "Reset Defaults".

| Loại | Epochs | Batch size | Learning rate |
|---|---|---|---|
| Image | 50 | 16 | 0.001 |
| Pose | 50 | 16 | 0.0001 |
| Audio | 50 | -1 | -1 (có thể là *không dùng*, chưa xác minh) |

- Chia **85% train / 15% test** theo từng lớp (`VALIDATION_FRACTION = 0.15`) [S3].
- **Under the hood:** độ chính xác theo từng lớp (Accuracy per class), Confusion matrix, biểu đồ Accuracy và Loss theo epoch (đường train và đường test), mục "Vocab" giải thích epoch, overfit, underfit.

### 2.3 Preview [S1]
- Chọn Input (webcam/micro/file).
- Output là các thanh độ tin cậy, mỗi lớp một thanh.
- Trước khi train, khung Preview hiện: *"You must train a model on the left before you can preview it here."*

### 2.4 Export [S1, S3]

| Định dạng | Cách làm trong TM | Ghi chú |
|---|---|---|
| TF.js – Upload | Đăng model lên server Google, có link công khai | Ai có link đều dùng được; mẫu không được upload |
| TF.js – Download | `model.json`, `weights.bin`, `metadata.json` | **Chạy hoàn toàn trên máy** |
| TensorFlow (Keras .h5 / SavedModel) | **Chuyển đổi trên cloud** | Upload model |
| TFLite float | Chuyển đổi trên cloud | Upload model |
| TFLite quantized / EdgeTPU / Micro | Chuyển đổi trên cloud | **Upload thêm một phần dữ liệu mẫu** |

Code mẫu có sẵn theo từng loại dự án (theo `snippets/markdown/index.json` [S3]):

| Loại | TF.js | TensorFlow | TFLite |
|---|---|---|---|
| Image | JavaScript, p5.js | Keras, OpenCV Keras | Android, Coral |
| Embedded | JavaScript | – | TFLite Micro |
| Audio | JavaScript, p5.js | – | Android |
| Pose | JavaScript | – | – |

## 3. Lưu và mở dự án [S1, S2]
- Menu gồm: New Project, Save/Open/Copy project in Drive, "Download project as file", "Open project from file".
- File dự án có đuôi **`.tm`**, thực chất là zip chứa các mẫu.
- Nếu không lưu, không có dữ liệu nào được giữ lại trong trình duyệt hay trên server: đóng tab là **mất dữ liệu**.

## 4. Kiến trúc kỹ thuật [S1, S2, S3]
- TensorFlow.js; việc train và chạy model đều diễn ra trong tab trình duyệt.
- **Transfer learning:**
  - Image standard: **MobileNet v2, α = 0.35**, đầu vào 224 px, cắt ở tầng `out_relu`. Phần head dùng optimizer Adam và hàm loss categorical cross-entropy.
  - Embedded: `mobilenet_v1_grayscale_025_96`, cắt ở tầng `conv_pw_13_relu`.
  - Pose: **PoseNet** (MobileNetV1, outputStride 16, inputResolution 257, multiplier 0.75), sau đó train một bộ phân loại trên đầu ra của PoseNet.
  - Audio: **Speech Commands**, chế độ `BROWSER_FFT` (thư viện 0.4.0).
- README của các thư viện trên npm ghim **tfjs 1.3.1**. Repo ghi rõ "not an official Google product".

## 5. Hạn chế của bản gốc
1. Audio chỉ hỗ trợ mẫu 1 giây, không import được file âm thanh bên ngoài.
2. Model nhạy với nền, ánh sáng, micro và cách đứng trong khung hình.
3. Phải giữ tab mở và đang hiển thị khi train.
4. Mọi định dạng export ngoài TF.js đều cần server; một số định dạng còn phải upload dữ liệu mẫu.
5. Link model upload lên là link công khai.
6. Chỉ có phân loại (classification), không có object detection hay regression.
7. Không tự lưu: đóng tab là mất dữ liệu.

## 6. Hệ quả đối với CAAITE Teachable Machine

| Phát hiện | Quyết định | Tham chiếu |
|---|---|---|
| Chỉ TF.js export được mà không cần server | Chỉ export TF.js; Keras/TFLite là Won't, kèm hướng dẫn chuyển đổi thủ công | [ADR-0002](./adr/0002-export-tfjs-only.md) |
| Thư viện ghim tfjs 1.3.1 | Tự viết lớp train trên tfjs 4.x, tương thích đầu ra với bản gốc | [ADR-0003](./adr/0003-own-training-layer-compatible-output.md) |
| Embedded cần phần cứng và chuyển đổi trên cloud | Bỏ | SRS §1.4 |
| Drive và cloud trái với yêu cầu offline | Bỏ; thay bằng file `.tmc` | [ADR-0004](./adr/0004-tmc-project-format.md) |
| Mất dữ liệu khi đóng tab | Tự lưu và khôi phục | [ADR-0005](./adr/0005-autosave-indexeddb.md) |
