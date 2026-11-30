# Ma trận kiểm thử trên thiết bị thật (#15)

Biên bản kiểm thử tay và kiểm thử tự động trên bản build thật, ngoài bộ e2e chạy trên CI (Chromium headless, SwiftShader). Thiết bị Android thứ hai (máy yếu) được chuyển sang #16; thử NFR-UX-003 với 3 người dùng được tách sang #20.

| Thiết bị | Cấu hình |
|---|---|
| **PC Windows** | Windows 11 Pro 26200, Intel Core i5-10310U, Intel UHD Graphics, 16 GB RAM. EXE 0.1.0 (Electron 45.5): bản cài NSIS và bản portable |
| **Android 1** | POCO M6 Pro (2312FPCA6G), MediaTek Helio G99 (MT6789), Android 16, Android System WebView 157. APK đã ký (release) và APK debug |

## Kết quả

| Hạng mục | PC Windows | POCO M6 Pro | Ghi chú |
|---|---|---|---|
| Cài đặt | ✅ NSIS cài im lặng (`/S /D=…`), có lối tắt Start menu và trình gỡ cài đặt. Portable chạy không cần cài | ✅ APK debug cài và chạy, quyền Máy ảnh và Micro hỏi khi dùng lần đầu | APK release ký bằng khoá dự án, đã kiểm tra bằng `apksigner verify`. Chưa cài lên POCO vì chữ ký khác bản debug, phải gỡ app (mất dữ liệu) mới cài được |
| Màn chào (splash), logo, giao diện Sáng/Tối/Hệ thống | ✅ | ✅ Thanh trạng thái và thanh điều hướng đổi theo theme, header không đè thanh trạng thái | #19 |
| Dự án Hình ảnh: tải ảnh, webcam, huấn luyện, chạy thử | ✅ | ✅ Chọn được camera trước và sau | #4, #12 |
| Dự án Tư thế: thu mẫu, khung xương, chạy thử | ✅ | ✅ | #13 |
| Dự án Âm thanh: tiếng ồn nền, ghi 1 s, chạy thử bằng micro | ✅ | ✅ Micro 44,1 kHz | #14 |
| Lưu và mở `.tmc`, tự động lưu và khôi phục | ✅ | ✅ | #8 |
| Xuất gói mô hình | ✅ | ✅ Lưu vào máy | #7, #12 |
| Đổi tên dự án | ✅ | ✅ | #12 |
| Mô hình nền trong Web Worker | ✅ `worker`, 60 fps | ✅ `worker`, 59,5 fps | #17 |
| Hiệu năng NFR-PERF-001..004 | ✅ | ✅ | [benchmark.md](benchmark.md) |
| Không kết nối mạng (NFR-SEC-001) | ✅ Electron huỷ mọi request không phải `file:` | ✅ Mọi tài nguyên phục vụ từ `https://localhost` trong APK | `e2e/offline.spec.ts`: mở cả Image, Pose, Audio (nạp mô hình nền); trên Image thêm huấn luyện, chạy thử, lưu, xuất. Không có request ra ngoài origin |

## Vấn đề phát hiện và đã sửa trong quá trình test thiết bị

- Android: các shard mô hình không có đuôi tệp bị WebView trả về `index.html`. Đã sửa bằng cách đổi tên shard sang `.bin`.
- Android: header bị đè dưới thanh trạng thái; nút xuất mô hình che nội dung trên điện thoại.
- Android: camera hiển thị là "camera 0/1". Nay hiển thị là camera trước và camera sau.
- Desktop: tự động lưu gây long task tới 433 ms với 200 mẫu (xem [benchmark.md](benchmark.md)).
