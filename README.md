# CAAITE Teachable Machine

Dạy máy tính nhận biết hình ảnh, tư thế và âm thanh ngay trên máy của bạn, **không cần Internet**: thu mẫu, huấn luyện, chạy thử rồi xuất mô hình TensorFlow.js dùng được với thư viện Teachable Machine chính thức. Có bản Windows và Android.

## Cài đặt

Tải tệp từ trang [Releases](https://github.com/Hagno1310/CAAITE-Teachable-Machine/releases) (bản mới nhất).

### Windows 10/11 (64-bit)

| Tệp | Dùng khi |
|---|---|
| `CAAITE-Teachable-Machine-<phiên bản>-setup.exe` | Cài vào máy, có lối tắt trong Start menu và gỡ được trong *Settings → Apps*. Chọn được thư mục cài. |
| `CAAITE-Teachable-Machine-<phiên bản>-portable.exe` | Chạy luôn, không cần cài (USB, máy phòng lab không có quyền cài đặt). |

**Windows SmartScreen.** Bản cài chưa được ký số, nên lần đầu mở Windows có thể hiện *"Windows protected your PC"*. Bấm **More info** (Thông tin thêm) → **Run anyway** (Vẫn chạy). Chỉ làm vậy với tệp tải từ trang Releases ở trên.

### Android 8 trở lên

1. Tải `CAAITE-Teachable-Machine-<phiên bản>.apk` về điện thoại.
2. Mở tệp. Nếu máy hỏi, cho phép trình duyệt hoặc ứng dụng Files **cài ứng dụng không rõ nguồn gốc** (*Install unknown apps*), rồi bấm **Cài đặt**.
3. Khi dùng webcam hoặc micro lần đầu, cho phép ứng dụng truy cập Máy ảnh và Micro.

Các bản phát hành sau được ký bằng cùng một khoá, nên cài đè lên bản cũ mà không mất dữ liệu.

## Dùng mô hình đã xuất

*Chạy thử → Xuất mô hình* tạo một gói TensorFlow.js (`model.json`, `weights.bin`, `metadata.json`) kèm code mẫu cho `@teachablemachine/image`, `@teachablemachine/pose` hoặc `@tensorflow-models/speech-commands`.

Cần **Keras** hoặc **TensorFlow Lite**? Ứng dụng không tự chuyển (vì chạy offline). Hãy tự chuyển trên một máy có Python theo hướng dẫn [docs/guides/convert-model.md](docs/guides/convert-model.md). Bước chính:

```bash
python -m pip install tensorflowjs
tensorflowjs_converter --input_format=tfjs_layers_model --output_format=keras my_model/model.json keras_model.h5
```

## Riêng tư

Ứng dụng không kết nối mạng khi chạy. Mô hình nền đã đóng gói sẵn, và mẫu, dự án (`.tmc`) cùng mô hình xuất ra chỉ nằm trên máy bạn. Bản Windows chặn mọi yêu cầu ra ngoài máy, và có e2e test kiểm tra điều này (`e2e/offline.spec.ts`).

## Phát triển

```bash
npm ci
npm run dev                  # web, http://localhost:5173
npm run typecheck && npm test && npm run e2e
npm run dist:win             # release/: bản cài NSIS + portable
npm run android:init         # tạo android/ (một lần), rồi:
npm run dist:android         # APK debug
```

- **Phát hành:** đẩy một tag `vX.Y.Z` để GitHub Actions dựng bản cài Windows, bản portable và APK đã ký, rồi tạo Release (`.github/workflows/release.yml`). Khoá ký APK nằm trong GitHub Secrets.
- **Đo hiệu năng:** `node scripts/benchmark.mjs desktop|android`. Kết quả ở [docs/benchmark.md](docs/benchmark.md).
- **Thiết bị đã kiểm thử:** xem [docs/test-matrix.md](docs/test-matrix.md).
- **Yêu cầu, thiết kế, quyết định kiến trúc:** [docs/SRS.md](docs/SRS.md), [docs/UI-SPEC.md](docs/UI-SPEC.md), [docs/adr/](docs/adr/).
