# Một codebase web, đóng gói bằng Electron và Capacitor

Ứng dụng là một app web (React + TypeScript + Vite + TensorFlow.js 4.x). Bản Windows (`.exe`) được đóng gói bằng **Electron**, bản Android (`.apk`) bằng **Capacitor**. Lý do: bản gốc vốn đã chạy hoàn toàn trên TF.js trong trình duyệt, nên giữ nguyên runtime này giúp tái hiện hành vi sát nhất. Đổi lại, chỉ cần duy trì một codebase.

**Các lựa chọn đã cân nhắc:**
- **Flutter + TFLite:** chạy native và nhanh hơn, nhưng việc huấn luyện ngay trên thiết bị bằng TFLite rất phức tạp, và gói mô hình xuất ra sẽ không tương thích với `@teachablemachine/*`.
- **Python cho desktop + app Android riêng:** phải duy trì hai codebase.
- **Tauri thay cho Electron:** WebView2 với WebGL và webcam kém chắc chắn hơn. Electron nặng hơn nhưng runtime Chromium thì nhất quán.

**Hệ quả:**
- Mọi thao tác với nền tảng phải đi qua module `src/platform`, có hai bản cài đặt: Electron và Capacitor.
- Quyền camera và micro trên Android WebView là rủi ro cần làm spike (SRS R-01).
