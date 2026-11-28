# Tự lưu dự án đang mở vào IndexedDB

Bản gốc mất toàn bộ dữ liệu khi đóng tab. Trên Android, hệ điều hành còn thường xuyên tắt ứng dụng đang chạy nền. Vì vậy dự án đang mở (gồm mẫu và embedding) được ghi liên tục vào IndexedDB và được đề nghị khôi phục khi mở lại ứng dụng. Lưu ra file `.tmc` vẫn là thao tác chủ động của người dùng. IndexedDB được chọn thay cho filesystem vì chạy giống nhau trên cả Electron lẫn Capacitor mà không cần đi qua lớp platform.

**Hệ quả:**
- Bản tự lưu dùng chung cơ chế `schemaVersion` và migrate với file `.tmc`.
- Phải gọi `navigator.storage.persist()` và theo dõi dung lượng để tránh trình duyệt tự xoá dữ liệu.

**Cập nhật khi làm #9 (2026-11-28):**
- Bản tự lưu là **chính nội dung file `.tmc`** (không có embedding), cất thành một bản ghi trong IndexedDB. Như vậy nó dùng chung bộ đọc, phần kiểm tra an toàn và chuỗi migrate với file dự án (FR-REC-003). Khi khôi phục, embedding được tính lại, có thanh tiến độ, giống lúc mở file. Đổi lại, khôi phục chậm hơn một chút, và chỉ cần duy trì một format.
- Bản tự lưu chỉ tồn tại khi còn thay đổi chưa lưu. Nó được ghi chậm nhất 2 giây sau mỗi thay đổi; với chuỗi thay đổi liên tục (khi ghi webcam), cứ ≤ 2 giây ghi một lần. Lưu ra file, hoặc chọn "Không lưu" khi rời dự án, sẽ xoá bản tự lưu.
