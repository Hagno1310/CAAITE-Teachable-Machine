# Định dạng file dự án riêng `.tmc`

File dự án là một zip có cấu trúc:

```
manifest.json            # schemaVersion, appVersion, projectType, classes[{id,name,color,enabled,order}], trainingSettings
samples/<classId>/<sampleId>.jpg | .json | .bin   # ảnh 224 px; Pose: ảnh + keypoints; Audio: âm thanh 1 giây
model/                   # tuỳ chọn: model.json, weights.bin, metadata.json, stale flag
```

**Không lưu embedding** trong file: embedding được tính lại khi mở dự án, nên file nhỏ hơn và không bị buộc vào phiên bản mô hình nền. Với `schemaVersion`: file cũ hơn thì migrate theo chuỗi các hàm thuần; file mới hơn thì từ chối. Mọi đường dẫn trong zip đều được kiểm tra để chặn path traversal.

**Lựa chọn đã cân nhắc:** dùng lại `.tm` của bản gốc. Cấu trúc file đó không được công bố, phải dịch ngược và có thể thay đổi bất cứ lúc nào. Việc đọc `.tm` được để ở mức Could (FR-PRJ-010).
