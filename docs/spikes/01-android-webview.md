# Spike #1: Android WebView – camera, micro, PoseNet, MobileNet, bộ nhớ huấn luyện

| | |
|---|---|
| Issue | #1 (phần đo trên máy yếu tách sang #16) |
| Ngày | 2026-11-28 |
| Code | `spikes/android-webview/`: code dùng một lần, **không** dùng cho `src/` |
| Số liệu thô | [01-poco-m6-pro.json](./01-poco-m6-pro.json) |

## Thiết bị
| Máy | Chip / RAM | Android / WebView | Nhóm |
|---|---|---|---|
| POCO M6 Pro (2312FPCA6G) | Helio G99, 8 nhân / 8 GB | 16 (API 36) / Chrome 157 | Tầm trung |
| *(chưa có)* | – | – | Yếu, chờ #16 |

Môi trường chạy: Capacitor 7 + tfjs 4.22.0, backend **webgl** (có WebGL2).

## Kết quả

| Bài đo | Kết quả | Đánh giá |
|---|---|---|
| **A. Camera** | Camera trước và sau đều mở được, 640×480 @ 30 fps; liệt kê được 2 camera | ✅ R-01 (camera) đạt |
| **B. Micro** | `getUserMedia` audio chạy được. **Sample rate của máy = 48 000 Hz**, trong khi Speech Commands cần **44 100 Hz**. `BROWSER_FFT` chạy được: 8 lần gọi lại trong 5 giây, điểm cao nhất 1.0 | ✅ R-01 (micro) đạt · ⚠️ R-03 xác nhận lệch sample rate |
| **C. PoseNet** (MobileNetV1 0.75 / 257 / 16) | 81.5 ms/khung (p95 87.6) ≈ **12.3 fps** | ✅ R-02 đạt trên máy tầm trung (yêu cầu ≥ 8/giây). *Số khung có người = 0 là lỗi của chính bài đo: bước A để camera sau mở sau cùng. Không ảnh hưởng thời gian chạy.* |
| **D. MobileNet v2 α0.35 → GAP** | Tải mô hình mất 1.2 s; embedding **1280 chiều**; 74 ms/khung (p95 96) ≈ **13.5 lần/giây** | ✅ Chạy thử đạt NFR-PERF-004 (≥ 8/giây). ⚠️ Sát giới hạn long task 100 ms (NFR-PERF-003) |
| **E. Huấn luyện head** (Dense 100 → softmax, 50 epoch, batch 16) | 100 mẫu: 18.8 s · 300: 40.7 s · 500: 70.9 s · 1000: 131.2 s. Bộ nhớ tăng thêm tối đa **11.8 MB** ở 1000 mẫu; JS heap 23 MB | ✅ **Bộ nhớ không phải giới hạn; thời gian mới là giới hạn** |
| Rò rỉ tensor | Tổng số tensor tăng 11 sau mỗi lần huấn luyện (23 → 56). 1 trong số đó là nhãn `tensor1d` chưa giải phóng (lỗi của spike, đã sửa); **khoảng 10 còn lại thuộc optimizer** | ⚠️ `model.dispose()` không giải phóng biến của optimizer Adam. Bản spike sau khi sửa báo `leakedTensorsSinceStart` tính từ mốc ban đầu |
| Thư viện cũ trên tfjs 4 | `@tensorflow-models/posenet@2.2.2` và `speech-commands@0.5.4` khai báo peer `tfjs ^3`, nhưng **chạy đúng với tfjs 4.22** (cài với `--legacy-peer-deps`) | ✅ Củng cố ADR-0003 |

## Kết luận và thay đổi đề xuất

1. **Giữ Audio trên Android** (R-01 đạt), mức ưu tiên vẫn là Could.
2. **R-03:** khởi tạo `AudioContext({ sampleRate: 44100 })` để thu âm, nhờ đó mẫu ghi trên mọi máy có cùng dạng spectrogram với mô hình Speech Commands và với gói mô hình xuất ra. Phải kiểm chứng lại khi làm #14. Nếu WebView không cho đặt sample rate thì resample bằng `OfflineAudioContext`.
3. **O-2, ngưỡng cảnh báo số mẫu:** bộ nhớ không đáng lo, nên ngưỡng tính theo **thời gian huấn luyện**. Giữ mức **500 mẫu** (khoảng 70 giây trên máy tầm trung) và đổi nội dung cảnh báo thành "Huấn luyện có thể mất hơn 1 phút trên máy này". Chưa tính máy yếu (#16).
4. **Tốc độ ghi webcam trên Android:** embedding mất khoảng 74 ms/mẫu, tức tối đa khoảng 13 mẫu/giây. Mặc định FPS ghi trên Android nên là **10**, và tính embedding qua **hàng đợi bất đồng bộ** (nhận mẫu ngay, tính embedding sau) để không chặn giao diện. Áp dụng ở #4 và #12.
5. **NFR-PERF-002** (200 mẫu ≤ 90 s trên Android) **đạt**: ước tính khoảng 30 s.
6. **NFR-REL-002:** code huấn luyện thật phải `optimizer.dispose()` (hoặc bọc trong `tf.tidy` và theo dõi `numTensors`). Đưa vào tiêu chí test của #3 và #6.

## Ghi chú về công cụ (cho #2 và #15)
- **Capacitor 7 cần JDK 21.** Máy dev có `JAVA_HOME` trỏ tới JDK 27 (Gradle không hỗ trợ) → build với `JAVA_HOME` = JDK 21. CI cần dùng `setup-java@v4` với phiên bản 21.
- `android/local.properties` cần `sdk.dir` (SDK nằm ở `%LOCALAPPDATA%\Android\Sdk`).
- **Xiaomi/POCO:** phải bật *Cài đặt qua USB* trong Tùy chọn nhà phát triển, nếu không sẽ gặp lỗi `INSTALL_FAILED_USER_RESTRICTED`.
- **MIUI không đẩy `console.log` của WebView ra logcat.** Đọc kết quả qua DevTools: `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` rồi dùng CDP `Runtime.evaluate`.
- Cấp quyền camera/micro: chỉ cần khai báo `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS` trong manifest; Capacitor tự chuyển yêu cầu quyền từ WebView sang Android.

## Cách chạy lại (dùng cho #16)
```bash
cd spikes/android-webview
npm i --legacy-peer-deps
npx vite build && npm run android:init   # sinh android/ (không commit) + thêm quyền camera/micro
cd android && JAVA_HOME=<JDK 21> ./gradlew assembleDebug
adb install -r -g app/build/outputs/apk/debug/app-debug.apk
```
Trên máy: bấm **Chạy tất cả** và đứng trước camera trước khi đến bước C (bước C/D tự mở lại camera trước).
