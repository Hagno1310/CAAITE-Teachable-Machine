# Chỉ xuất gói mô hình TensorFlow.js

Ở bản gốc, chỉ có định dạng TF.js được xuất ngay trên máy. Keras (.h5/SavedModel) và TFLite đều được **chuyển đổi trên server của Google**; riêng TFLite quantized, EdgeTPU và Micro còn phải upload thêm một phần dữ liệu mẫu. Vì ứng dụng phải chạy 100% offline (SRS CON-01), v1 chỉ xuất TF.js và kèm hướng dẫn tự chuyển đổi bằng `tensorflowjs_converter` trên máy có Python.

**Các lựa chọn đã cân nhắc:**
- Nhúng Python và converter vào bản EXE: ứng dụng nặng thêm hàng trăm MB, và trên Android không làm được.
- Viết bộ chuyển đổi sang TFLite trong JavaScript: không có thư viện ổn định, công sức bỏ ra lớn hơn nhiều so với lợi ích.
