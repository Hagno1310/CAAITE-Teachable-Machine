# Tự lưu dự án đang mở vào IndexedDB

Bản gốc mất toàn bộ dữ liệu khi đóng tab. Trên Android, hệ điều hành còn thường xuyên tắt ứng dụng đang chạy nền. Vì vậy dự án đang mở (gồm mẫu và embedding) được ghi liên tục vào IndexedDB và được đề nghị khôi phục khi mở lại ứng dụng. Lưu ra file `.tmc` vẫn là thao tác chủ động của người dùng. IndexedDB được chọn thay cho filesystem vì chạy giống nhau trên cả Electron lẫn Capacitor mà không cần đi qua lớp platform.

**Hệ quả:**
- Bản tự lưu dùng chung cơ chế `schemaVersion` và migrate với file `.tmc`.
- Phải gọi `navigator.storage.persist()` và theo dõi dung lượng để tránh trình duyệt tự xoá dữ liệu.
