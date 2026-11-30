# Benchmark hiệu năng (#15)

Đo bằng `node scripts/benchmark.mjs desktop|android` trên bản build thật (EXE đã cài bằng NSIS và APK debug, vì chỉ bản debug bật WebView debugging). Kịch bản: dự án Hình ảnh, 2 lớp × 100 ảnh 224×224 (sinh trong trang), thiết lập mặc định (50 epoch, batch 16), sau đó chạy thử bằng webcam trong 5 giây. Desktop dùng camera giả của Chromium; điện thoại dùng camera thật. Ngày đo: 30/11/2026.

| | Mục tiêu (SRS) | Windows: i5-10310U, Intel UHD, 16 GB, Electron 45.5 | Android: POCO M6 Pro, Helio G99 (MT6789), Android 16, WebView 157 |
|---|---|---|---|
| **NFR-PERF-001** Khởi động đến khi mô hình nền sẵn sàng | ≤ 5 s / ≤ 8 s | **2,7 s** ✅ (mở app 1,3 s + mở dự án 1,4 s). ⚠️ Lần mở đầu tiên sau khi cài: 7,0 s | **6,1 s** ✅ (4,1 s + 2,0 s). ⚠️ Lần mở đầu tiên sau khi cài: ~26 s |
| **NFR-PERF-002** Huấn luyện 2 × 100 mẫu, 50 epoch | ≤ 30 s / ≤ 90 s | **10,8 s** ✅ | **26,3 s** ✅ |
| **NFR-PERF-003** Long task khi thêm mẫu | không có task > 100 ms | **89 ms** lớn nhất ✅ | **71 ms** lớn nhất ✅ |
| **NFR-PERF-004** Số lần nhận biết/giây khi chạy thử | ≥ 15 / ≥ 8 | **15,0** ✅ đúng mức trần 15 lần/giây mà app tự giới hạn (#4); UI 60,2 fps, camera giả | **8,6** ✅ (UI 59,5 fps) |

Mô hình nền chạy trong Web Worker trên cả hai nền tảng (`data-inference="worker"`, [ADR-0006](adr/0006-inference-in-web-worker.md)).

## Sai lệch và lưu ý

- **Lần mở đầu tiên chậm hơn:** 7,0 s trên desktop và khoảng 26 s trên Android ngay sau khi cài. Lần đầu, Chromium phải biên dịch các shader WebGL của mô hình nền (trên desktop đo được 5,1 s chỉ riêng việc nạp mô hình trong worker). Các lần mở sau dùng bộ nhớ đệm shader của Chromium (0,8 s). Bảng trên đo ở lần mở thứ hai. Chấp nhận được vì chỉ xảy ra một lần sau khi cài.
- **Đã sửa nhờ benchmark (NFR-PERF-003):** lần đo đầu ghi được long task tới 433 ms khi thêm 200 ảnh. Nguyên nhân là bản tự động lưu (FR-REC-001) chạy tối đa 2 giây một lần và tuần tự hoá cả dự án trên luồng chính:
  - nén deflate các JPEG (vốn không nén thêm được): 127 ms → 9 ms khi lưu dạng *stored*;
  - giải mã base64 bằng `Uint8Array.from(..., fn)`: khoảng 1 s cộng dồn, nay dùng vòng lặp thường.
  
  Sau khi sửa, không còn task nào vượt 100 ms. Tệp `.tmc` vẫn là zip hợp lệ, chỉ không nén.
- "Mở app" được tính từ lúc khởi chạy tiến trình (Electron) hoặc `am start` (Android) đến khi bấm được nút *Dự án hình ảnh*. "Mở dự án" được tính đến khi nút *Tải ảnh lên* bật.
- Số lần nhận biết trên Android bị giới hạn bởi tốc độ MobileNet trên GPU Mali-G57. Giao diện vẫn giữ khoảng 60 fps nhờ worker.
