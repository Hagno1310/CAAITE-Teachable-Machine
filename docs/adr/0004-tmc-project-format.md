# Định dạng file dự án riêng `.tmc`

File dự án là một zip có cấu trúc:

```
manifest.json            # schemaVersion, appVersion, projectType, classes[{id,name,color,enabled,background?,order}], trainingSettings
samples/<classId>/<sampleId>.jpg | .json | .bin   # ảnh 224 px; Pose: + keypoints (.json); Audio: + spectrogram 1 giây (.bin)
model/                   # tuỳ chọn: model.json, weights.bin, metadata.json, stale flag
```

**Không lưu embedding** trong file: embedding được tính lại khi mở dự án, nên file nhỏ hơn và không bị buộc vào phiên bản mô hình nền. Với `schemaVersion`: file cũ hơn thì migrate theo chuỗi các hàm thuần; file mới hơn thì từ chối. Mọi đường dẫn trong zip đều được kiểm tra để chặn path traversal.

**Audio (#14):** mỗi mẫu lưu **spectrogram 1 giây** (43 khung × 232 dải tần, float32 little-endian, đúng đầu vào của Speech Commands) thay vì âm thanh thô. Spectrogram được lấy trực tiếp từ micro theo nhịp đồng hồ âm thanh và không tái tạo được y hệt từ âm thanh thô; lưu nó thì mở lại cho đúng embedding cũ. Ảnh `.jpg` chỉ là hình minh hoạ của spectrogram. Lớp Tiếng ồn nền có `background: true` và phải là lớp đầu tiên.

**Lựa chọn đã cân nhắc:** dùng lại `.tm` của bản gốc. Cấu trúc file đó không được công bố, phải dịch ngược và có thể thay đổi bất cứ lúc nào. Việc đọc `.tm` được để ở mức Could (FR-PRJ-010).
