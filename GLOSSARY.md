# CAAITE Teachable Machine

Ứng dụng giúp người không chuyên tự dạy máy tính nhận biết ảnh, tư thế hoặc âm thanh bằng mẫu do chính họ thu, ngay trên máy và không cần mạng.

Quy ước: **Thuật ngữ chuẩn (EN)** / tên tiếng Việt dùng trong giao diện và tài liệu. Dòng _Tránh_ liệt kê những từ không được dùng thay thế.

## Dự án

**Project** / Dự án:
Một phiên làm việc hoàn chỉnh gồm một loại dự án, danh sách lớp, các mẫu và model đã huấn luyện (nếu có).
_Tránh_: Workspace, session, bài

**Project type** / Loại dự án:
Loại dữ liệu mà dự án nhận biết: Image, Pose hoặc Audio. Loại dự án cố định từ lúc tạo.
_Tránh_: Mode, chế độ, template

**Project file** / File dự án:
File `.tmc` chứa trọn một dự án để lưu, mở lại hoặc chuyển sang máy khác.
_Tránh_: Backup, archive, file .tm (đó là định dạng của Google)

**Autosave** / Bản tự lưu:
Bản sao của dự án đang mở mà ứng dụng tự giữ lại trên máy để khôi phục sau khi ứng dụng bị đóng đột ngột.
_Tránh_: Cache, draft, bản nháp

## Dữ liệu

**Class** / Lớp:
Một nhóm nhãn mà model phải phân biệt, ví dụ "Mèo" hoặc "Giơ tay".
_Tránh_: Label (dùng cho tên của lớp), category, nhãn, nhóm

**Class name** / Tên lớp:
Tên hiển thị của một lớp. Tên lớp là duy nhất trong dự án và không phân biệt hoa/thường.
_Tránh_: Label

**Disabled class** / Lớp tạm tắt:
Lớp vẫn giữ mẫu nhưng không tham gia huấn luyện.
_Tránh_: Lớp ẩn, lớp xoá tạm

**Background Noise class** / Lớp Tiếng ồn nền:
Lớp bắt buộc của dự án Audio, chứa âm thanh môi trường khi không có âm cần nhận biết. Lớp này luôn đứng đầu và không xoá hay tắt được.
_Tránh_: Silence, lớp im lặng, lớp mặc định

**Sample** / Mẫu:
Một đơn vị dữ liệu thuộc một lớp: một ảnh, một khung hình tư thế hoặc một đoạn âm thanh dài 1 giây.
_Tránh_: Example, data point, ảnh mẫu (khi nói chung)

**Sample source** / Nguồn mẫu:
Cách đưa mẫu vào dự án: webcam, micro, file tải lên hoặc gói mẫu.
_Tránh_: Input (dùng cho Preview), đầu vào

**Sample pack** / Gói mẫu:
File zip chứa các mẫu của một lớp, dùng để tải về hoặc nhập lại.
_Tránh_: Dataset, bộ dữ liệu

**Recording** / Phiên ghi:
Một lần thu liên tục nhiều mẫu từ webcam hoặc micro.
_Tránh_: Capture, chụp (khi ghi nhiều mẫu)

**Keypoints** / Điểm khớp:
Toạ độ các bộ phận cơ thể được nhận diện trong một mẫu Pose.
_Tránh_: Landmark, skeleton

## Huấn luyện

**Training** / Huấn luyện:
Quá trình tạo model từ các mẫu của những lớp đang bật.
_Tránh_: Learning, fit, học (trong giao diện)

**Training settings** / Thiết lập huấn luyện:
Bộ ba thông số Epochs, Batch size và Learning rate, mỗi loại dự án có giá trị mặc định riêng.
_Tránh_: Hyperparameters (trong giao diện), config

**Epoch**:
Một lượt mà model duyệt qua toàn bộ mẫu huấn luyện.
_Tránh_: Vòng lặp, iteration

**Training split / Test split** / Phần huấn luyện / Phần kiểm tra:
Phần mẫu của mỗi lớp (85% và 15%) dùng để huấn luyện, và phần giữ lại để đo độ chính xác.
_Tránh_: Validation set (trong giao diện)

**Base model** / Mô hình nền:
Mô hình đã được huấn luyện sẵn, dùng để trích đặc trưng cho từng loại dự án.
_Tránh_: Pretrained model, backbone (trong giao diện)

**Embedding** / Đặc trưng:
Dãy số mà mô hình nền rút ra từ một mẫu, dùng làm đầu vào cho bước huấn luyện.
_Tránh_: Feature vector, activation

**Model** / Mô hình:
Kết quả của một lần huấn luyện; nhận một đầu vào và trả về độ tin cậy cho từng lớp.
_Tránh_: Classifier, network, AI

**Stale model** / Mô hình cũ:
Mô hình được huấn luyện trước một thay đổi về lớp hoặc mẫu, nên không còn phản ánh dữ liệu hiện tại.
_Tránh_: Outdated, model hỏng

**Under the hood** / Bên trong mô hình:
Bảng chỉ số của lần huấn luyện gần nhất: độ chính xác theo lớp, confusion matrix, accuracy và loss theo epoch.
_Tránh_: Debug panel, metrics

**Confusion matrix** / Ma trận nhầm lẫn:
Bảng đếm số mẫu kiểm tra của mỗi lớp bị model đoán thành từng lớp.
_Tránh_: Error table

## Chạy thử và xuất

**Preview** / Chạy thử:
Dùng mô hình vừa huấn luyện để nhận biết đầu vào trực tiếp ngay trong ứng dụng.
_Tránh_: Test, inference, demo

**Confidence** / Độ tin cậy:
Mức chắc chắn (0–100%) mà model gán cho từng lớp với một đầu vào.
_Tránh_: Probability, score, xác suất (trong giao diện)

**Export** / Xuất mô hình:
Ghi mô hình ra file để dùng ngoài ứng dụng.
_Tránh_: Download model, publish, upload

**Model package** / Gói mô hình:
Bộ file mô hình xuất ra theo định dạng TensorFlow.js, gồm cấu trúc, trọng số và metadata (danh sách tên lớp).
_Tránh_: Model file (số ít), artifact

**Code snippet** / Code mẫu:
Đoạn mã hướng dẫn cách dùng gói mô hình trong ứng dụng khác.
_Tránh_: Example code, SDK

## Quan hệ giữa các khái niệm

- Một **Project** có đúng một **Project type** và nhiều **Class**.
- Một **Class** có nhiều **Sample**. Mỗi **Sample** có một **Embedding** được tính từ **Base model**.
- **Training** dùng các **Sample** của những **Class** đang bật và tạo ra một **Model**.
- Khi **Class** hoặc **Sample** thay đổi sau lần **Training** gần nhất, **Model** trở thành **Stale model**.
- **Export** tạo ra một **Model package**. Ngược lại, **Project file** chứa toàn bộ dự án.
