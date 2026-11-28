# Chuyển gói mô hình TF.js sang Keras hoặc TensorFlow Lite

CAAITE Teachable Machine chỉ xuất **TensorFlow.js** vì phải chạy hoàn toàn offline ([ADR-0002](../adr/0002-export-tfjs-only.md)). Bản gốc của Google thực hiện các chuyển đổi khác trên server. Nếu cần Keras (`.h5`, SavedModel) hoặc TFLite, bạn tự chuyển trên một máy có Python (FR-EXP-006).

## 1. Cài công cụ
```bash
python -m pip install tensorflowjs
```

## 2. Giải nén gói mô hình
Giải nén `tm-my-image-model.zip` vào thư mục `my_model/`. Thư mục sẽ có `model.json`, `weights.bin`, `metadata.json`.

## 3. Sang Keras
```bash
# .h5
tensorflowjs_converter --input_format=tfjs_layers_model --output_format=keras my_model/model.json keras_model.h5
# SavedModel
tensorflowjs_converter --input_format=tfjs_layers_model --output_format=keras_saved_model my_model/model.json saved_model/
```

## 4. Sang TensorFlow Lite (từ Keras)
```python
import tensorflow as tf
model = tf.keras.models.load_model("keras_model.h5")
open("model.tflite", "wb").write(tf.lite.TFLiteConverter.from_keras_model(model).convert())
```

## Lưu ý khi dùng mô hình
- Đầu vào là ảnh RGB **224×224**, cắt vuông ở giữa, chuẩn hoá theo `x / 127 − 1` (giống `@teachablemachine/image`).
- Đầu ra là độ tin cậy theo thứ tự `labels` trong `metadata.json`.
- Bản quantized, EdgeTPU và Micro chưa được kiểm thử với gói của ứng dụng này.
