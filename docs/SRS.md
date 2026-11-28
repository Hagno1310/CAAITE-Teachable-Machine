# Đặc tả yêu cầu phần mềm (SRS): CAAITE Teachable Machine

| | |
|---|---|
| Phiên bản | 0.4 (bản nháp để Mentor duyệt) |
| Ngày | 2026-11-28 |
| Chuẩn | ISO/IEC/IEEE 29148:2018 (thay thế IEEE 830) |
| Trạng thái | Chờ duyệt |
| Tài liệu liên quan | [RESEARCH](./RESEARCH.md) · [GLOSSARY](../GLOSSARY.md) · [ADR](./adr/) · [UI-SPEC](./UI-SPEC.md) · [DESIGN](../DESIGN.md) · [DESIGN-REVIEW](./DESIGN-REVIEW.md) |

### Lịch sử thay đổi
| Phiên bản | Ngày | Nội dung |
|---|---|---|
| 0.1 | 2026-11-28 | Bản đầu tiên, tổng hợp từ buổi làm rõ yêu cầu (Q1–Q54) |
| 0.2 | 2026-11-28 | Chốt tên sản phẩm "CAAITE Teachable Machine" (O-1, CON-05) |
| 0.3 | 2026-11-28 | Cập nhật theo kết quả spike #1: R-01…R-04, O-2, FR-SMP-002/015 |
| 0.4 | 2026-11-28 | R-05 đã xử lý (#7) |

---

## 1. Giới thiệu

### 1.1 Mục đích
Tài liệu này đặc tả yêu cầu cho **CAAITE Teachable Machine**, bản làm lại của Google Teachable Machine (sau đây gọi là "bản gốc"). CAAITE Teachable Machine chạy offline dưới dạng ứng dụng Windows (`.exe`) và Android (`.apk`). Người đọc gồm Mentor (người duyệt), nhóm phát triển và người kiểm thử.

### 1.2 Phạm vi
CAAITE Teachable Machine cho phép người dùng tạo **mô hình** phân loại ảnh, tư thế hoặc âm thanh bằng **mẫu** tự thu. Toàn bộ việc thu mẫu, huấn luyện, chạy thử và xuất mô hình diễn ra trên thiết bị, không cần kết nối mạng và không cần tài khoản.

**Mục tiêu:**
1. Tái hiện quy trình Gather → Train → Preview → Export của bản gốc.
2. Gói mô hình xuất ra **tương thích** với thư viện chính thức `@teachablemachine/*`.
3. Không làm mất dữ liệu của người dùng: có tự lưu và khôi phục.
4. Giao diện mượt và dễ tiếp cận (a11y) trên cả desktop lẫn điện thoại.

### 1.3 Tổng quan sản phẩm

#### 1.3.1 Bối cảnh
Đây là sản phẩm độc lập, không có backend. Một codebase web (TypeScript, TensorFlow.js) được đóng gói bằng Electron cho Windows và Capacitor cho Android ([ADR-0001](./adr/0001-single-web-codebase.md)).

```
┌──────────────── Ứng dụng (một codebase web) ────────────────┐
│ UI (React)  ──►  Core: dự án · lớp · mẫu · huấn luyện · xuất │
│                    │            │                           │
│                    ▼            ▼                           │
│             TensorFlow.js   Lưu trữ (IndexedDB)             │
│             + mô hình nền                                   │
│ Platform: Electron (Windows) │ Capacitor (Android)          │
│  - hộp thoại file             │  - Filesystem, Share        │
│                               │  - quyền camera/micro        │
│                               │  - giữ màn hình sáng          │
└──────────────────────────────────────────────────────────────┘
```

#### 1.3.2 Chức năng chính
- Tạo, lưu, mở dự án, gồm ba loại: Image, Pose, Audio.
- Quản lý lớp; thu mẫu từ webcam/micro; nhập mẫu từ file hoặc gói mẫu.
- Huấn luyện với thiết lập tuỳ chỉnh; xem chỉ số trong bảng Bên trong mô hình.
- Chạy thử trực tiếp.
- Xuất gói mô hình TensorFlow.js, kèm code mẫu.
- Tự lưu và khôi phục; giao diện tiếng Việt và tiếng Anh.

#### 1.3.3 Đặc điểm người dùng
| Nhóm | Mô tả | Hệ quả |
|---|---|---|
| Người mới (học sinh, sinh viên, giáo viên) | Không biết ML, không biết lập trình | Dùng từ ngữ đơn giản, có hướng dẫn trong giao diện, mặc định hợp lý |
| Người làm dự án/maker | Biết lập trình cơ bản | Cần gói mô hình và code mẫu để dùng ngoài ứng dụng |
| Mentor/giảng viên | Đánh giá độ giống với bản gốc | Giữ nguyên quy trình và thuật ngữ của bản gốc |

#### 1.3.4 Ràng buộc
| Mã | Ràng buộc |
|---|---|
| CON-01 | Chạy **100% offline**; không có backend, không có tài khoản, không gửi dữ liệu ra ngoài |
| CON-02 | Một codebase: React + TypeScript + Vite + Tailwind v4; TensorFlow.js 4.x |
| CON-03 | Đóng gói: Electron (Windows 10/11 x64) và Capacitor (Android 8.0 / API 26 trở lên) |
| CON-04 | Mô hình nền (MobileNet v2 α0.35, PoseNet, Speech Commands) **đóng gói sẵn trong ứng dụng** |
| CON-05 | Tên sản phẩm: **CAAITE Teachable Machine**. Không dùng logo hay nhận diện thương hiệu của Google, và không ngụ ý được Google bảo trợ (ghi rõ trong trang Giới thiệu: "dựa trên ý tưởng Google Teachable Machine"); giao diện theo [DESIGN.md](../DESIGN.md) |
| CON-06 | Code mẫu lấy từ repo của Google phải tuân thủ license Apache-2.0 và ghi nguồn |

#### 1.3.5 Giả định và phụ thuộc
- A-01: Thiết bị có WebGL2. Nếu không có, ứng dụng chạy bằng WASM và chậm hơn.
- A-02: Android WebView (Chrome ≥ 90) hỗ trợ `getUserMedia` cho camera và micro. **Cần spike để kiểm chứng** (R-01).
- A-03: Thư viện `@teachablemachine/*` trên npm vẫn tải về được để dùng trong test tương thích.

### 1.4 Ngoài phạm vi (Won't, v1)
| Mục | Lý do |
|---|---|
| Xuất Keras (.h5/SavedModel), TFLite (float/quantized/EdgeTPU) | Bản gốc phải chuyển đổi trên server, trái với CON-01. Thay bằng hướng dẫn chuyển đổi thủ công ([ADR-0002](./adr/0002-export-tfjs-only.md)) |
| Image embedded (ảnh xám 96 px), TFLite Micro, input Device/Websocket | Cần phần cứng riêng và chuyển đổi trên cloud |
| Google Drive, upload model lấy link chia sẻ, đăng nhập | Trái với CON-01 |
| Mở gói mô hình đã xuất để chạy thử | Mở lại file dự án là đủ |
| Giao diện sáng | Để sau (Could). Token đã tách sẵn |
| Object detection, regression | Bản gốc cũng không có |
| Phát hành trên Play Store, ký code Windows | Phát hành bằng cách cài trực tiếp (sideload); SmartScreen sẽ cảnh báo |
| Huấn luyện chạy nền trên Android | Huấn luyện bị huỷ khi ứng dụng chuyển sang nền (FR-TRN-009) |

### 1.5 Định nghĩa
Xem [GLOSSARY.md](../GLOSSARY.md). Tài liệu này dùng đúng các thuật ngữ trong đó.

Mức ưu tiên theo **MoSCoW**: **M**ust / **S**hould / **C**ould / **W**on't. Mức ưu tiên của một yêu cầu **không vượt quá** mức của loại dự án mà nó thuộc về (Image = M, Pose = S, Audio = C).

## 2. Tài liệu tham chiếu
- ISO/IEC/IEEE 29148:2018, *Systems and software engineering – Life cycle processes – Requirements engineering*.
- WCAG 2.2, mức AA.
- Google Teachable Machine và repo `teachablemachine-community`: xem [RESEARCH.md](./RESEARCH.md) §0.

---

## 3. Yêu cầu cụ thể

Mỗi yêu cầu có mã ổn định. **Không đánh lại mã**; yêu cầu bị bỏ thì ghi "(huỷ)".

### 3.1 Giao diện ngoài

| Mã | Giao diện | Mô tả |
|---|---|---|
| IF-01 | Giao diện người dùng | Theo [UI-SPEC.md](./UI-SPEC.md) và [DESIGN.md](../DESIGN.md). Desktop bố cục 3 cột; dưới 768 px dùng stepper |
| IF-02 | Camera | `getUserMedia` video; chọn camera trước/sau; lật ngang hình |
| IF-03 | Micro | `getUserMedia` audio, xử lý bằng WebAudio |
| IF-04 | Hệ thống file | Windows: hộp thoại Lưu/Mở của hệ điều hành. Android: bộ chọn file của hệ thống và Share sheet |
| IF-05 | Gói mô hình | `model.json` + `weights.bin` + `metadata.json`, cùng định dạng với bản gốc |
| IF-06 | File dự án | `.tmc`, theo [ADR-0004](./adr/0004-tmc-project-format.md) |

### 3.2 Yêu cầu chức năng

#### 3.2.1 Dự án (PRJ)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-PRJ-001 | Màn hình bắt đầu cho chọn loại dự án mới: Image, Pose, Audio | M | Có 3 thẻ loại dự án; chọn một thẻ sẽ mở dự án trống của loại đó. Pose và Audio chỉ hiện khi tính năng đã bật trong bản build |
| FR-PRJ-002 | Dự án Image và Pose mới có sẵn 2 lớp "Lớp 1", "Lớp 2". Dự án Audio có sẵn lớp Tiếng ồn nền và "Lớp 2" | M | Tạo dự án mới thì thấy đúng các lớp mặc định |
| FR-PRJ-003 | Lưu dự án ra file `.tmc` | M | Lưu rồi mở lại thì giữ đủ lớp, mẫu, thứ tự, trạng thái bật/tắt, thiết lập huấn luyện, và mô hình nếu có |
| FR-PRJ-004 | Mở file `.tmc` | M | Mở file hợp lệ thì khôi phục đúng dự án; embedding được tính lại và có thanh tiến độ |
| FR-PRJ-005 | Hỏi xác nhận trước khi bỏ thay đổi chưa lưu | M | Khi bấm Mới/Mở mà còn thay đổi chưa lưu, hiện hộp thoại Lưu / Không lưu / Huỷ |
| FR-PRJ-006 | Từ chối file dự án hỏng hoặc không hợp lệ | M | Zip hỏng, thiếu `manifest.json` hoặc sai cấu trúc: báo lỗi rõ ràng, **dự án hiện tại giữ nguyên** |
| FR-PRJ-007 | Tương thích phiên bản file | M | `schemaVersion` cũ hơn được migrate tự động. Mới hơn thì từ chối kèm thông báo "Cần cập nhật ứng dụng" |
| FR-PRJ-008 | Xử lý lỗi khi lưu | M | Lưu thất bại (đầy ổ, không có quyền): báo lỗi; dữ liệu trong bộ nhớ và bản tự lưu không bị ảnh hưởng |
| FR-PRJ-009 | Tên file gợi ý an toàn | M | Tên gợi ý không chứa `<>:"/\|?*` hay tên hệ thống (CON, NUL…), được chuyển sang không dấu |
| FR-PRJ-010 | Mở file `.tm` của bản gốc | C | Chỉ làm sau khi khảo sát cấu trúc file `.tm` |

#### 3.2.2 Lớp (CLS)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-CLS-001 | Thêm lớp | M | Lớp mới có tên mặc định "Lớp N" không trùng, được gán một màu lớp riêng |
| FR-CLS-002 | Đổi tên lớp ngay tại chỗ | M | Hỗ trợ Unicode và tiếng Việt; tự cắt khoảng trắng ở hai đầu; tối đa 50 ký tự; để trống thì trả về tên cũ |
| FR-CLS-003 | Tên lớp là duy nhất | M | Hai tên giống nhau sau khi chuẩn hoá NFC và bỏ phân biệt hoa/thường thì bị từ chối, kèm báo lỗi ngay tại chỗ |
| FR-CLS-004 | Xoá lớp, có Hoàn tác | M | Lớp biến mất ngay; toast "Hoàn tác" hiện trong 5 giây và khôi phục đầy đủ |
| FR-CLS-005 | Tắt/bật lớp | M | Lớp tạm tắt hiện mờ và không tham gia huấn luyện; mẫu vẫn được giữ |
| FR-CLS-006 | Xoá toàn bộ mẫu của một lớp | M | Có hộp thoại xác nhận; sau khi xác nhận, lớp còn 0 mẫu |
| FR-CLS-007 | Tải gói mẫu của một lớp | S | Xuất ra một file zip mà FR-SMP-006 nhập lại được |
| FR-CLS-008 | Cảnh báo khi có nhiều lớp | S | Có hơn 30 lớp thì hiện cảnh báo, không chặn |
| FR-CLS-009 | Ràng buộc của lớp Tiếng ồn nền (Audio) | C | Luôn đứng đầu; không xoá hay tắt được; đổi tên được |

#### 3.2.3 Mẫu: thu và nhập (SMP)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-SMP-001 | Ghi mẫu từ webcam bằng cách giữ nút | M | Giữ nút Ghi thì thêm mẫu liên tục theo FPS đã đặt; nhả nút thì dừng |
| FR-SMP-002 | Thiết lập ghi: FPS, chế độ giữ để ghi, Delay, Duration | S | Khi tắt chế độ giữ để ghi, bấm một lần sẽ đếm ngược theo Delay rồi ghi trong khoảng Duration. FPS mặc định trên Android = 10; embedding tính qua hàng đợi bất đồng bộ (spike #1: khoảng 74 ms/mẫu) |
| FR-SMP-003 | Chọn camera và lật hình | M | Liệt kê các camera có sẵn; Android có nút chuyển camera trước/sau; có nút lật ngang |
| FR-SMP-004 | Tải ảnh lên (chọn file hoặc kéo thả) | M | Nhận png/jpg/jpeg/bmp; ảnh được cắt vuông ở giữa rồi thu về 224 px |
| FR-SMP-005 | Báo cáo khi nhập | M | Sau mỗi lần nhập hiện "Đã thêm X, bỏ qua Y"; xem chi tiết được lý do từng file bị bỏ |
| FR-SMP-006 | Nhập gói mẫu (zip) | S | Bỏ qua file lạ và thư mục lồng nhau. Giới hạn ≤ 500 MB và ≤ 10.000 file; vượt giới hạn thì từ chối cả gói |
| FR-SMP-007 | Xem và xoá từng mẫu | M | Lưới hình thu nhỏ; xoá một mẫu có Hoàn tác trong 5 giây |
| FR-SMP-008 | Tính embedding khi thêm mẫu | M | Mỗi mẫu được tính embedding ngay khi thêm; giao diện không đứng quá 100 ms mỗi mẫu (NFR-PERF-003) |
| FR-SMP-009 | Dừng ghi an toàn | M | Mất stream, rút webcam hoặc xoay màn hình: dừng ghi, **giữ các mẫu đã ghi**, báo bằng toast |
| FR-SMP-010 | Thu mẫu Pose | S | Khung hình không có người hoặc độ tin cậy dưới ngưỡng thì không thêm mẫu và hiện "Không nhận diện được người". Có nhiều người thì lấy người có độ tin cậy cao nhất |
| FR-SMP-011 | Ghi âm thanh | C | Mặc định ghi 5 giây rồi tách thành các mẫu 1 giây; hiện spectrogram khi đang ghi |
| FR-SMP-012 | Bị ngắt giữa lúc ghi âm | C | Bỏ đoạn 1 giây đang dở, giữ các đoạn đã đủ |
| FR-SMP-013 | Chỉ nhận gói mẫu âm thanh do ứng dụng tạo | C | Gói không đúng định dạng thì bị từ chối |
| FR-SMP-014 | Nhập file wav bên ngoài | C | Cắt hoặc chèn thêm để đủ 1 giây; cần một yêu cầu riêng khi triển khai |
| FR-SMP-015 | Cảnh báo khi có nhiều mẫu trên Android | S | Hơn 500 mẫu mỗi dự án thì hiện cảnh báo "Huấn luyện có thể mất hơn 1 phút", không chặn. Ngưỡng tính theo thời gian, không theo bộ nhớ ([spike #1](./spikes/01-android-webview.md)) |

#### 3.2.4 Huấn luyện (TRN)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-TRN-001 | Nút Huấn luyện chỉ bật khi đủ điều kiện | M | Cần ≥ 2 lớp đang bật và mỗi lớp có ≥ 1 mẫu (Audio có quy tắc riêng ở FR-TRN-011). Khi chưa đủ, nút bị vô hiệu hoá **và ghi rõ lý do** |
| FR-TRN-002 | Thiết lập huấn luyện | M | Epochs, Batch size (16–512), Learning rate; mặc định theo RESEARCH §2.2; có nút "Khôi phục mặc định" |
| FR-TRN-003 | Chia phần huấn luyện và phần kiểm tra | M | Mỗi lớp chia 85/15. Lớp không có mẫu kiểm tra thì chỉ số hiện "N/A" |
| FR-TRN-004 | Tự giảm batch size | M | Batch size lớn hơn số mẫu thì tự giảm xuống, kèm ghi chú |
| FR-TRN-005 | Hiện tiến độ | M | Hiện epoch hiện tại/tổng, thanh tiến độ, thời gian ước tính |
| FR-TRN-006 | Dừng huấn luyện | M | Mô hình đang dở bị bỏ; **mô hình trước đó (nếu có) được giữ lại** |
| FR-TRN-007 | Khoá thao tác khi đang huấn luyện | M | Không thêm/xoá/đổi tên lớp, không thêm mẫu, không ghi; Chạy thử tắt; nút Huấn luyện không bấm được hai lần |
| FR-TRN-008 | Xử lý lỗi bộ nhớ hoặc mất WebGL | M | Bắt lỗi, giải phóng tài nguyên, gợi ý giảm batch hoặc số mẫu, hoặc chuyển sang WASM. Mẫu không bị mất |
| FR-TRN-009 | Android chuyển sang nền | M | Huỷ huấn luyện; khi quay lại ứng dụng thì báo "Huấn luyện đã bị huỷ vì ứng dụng chạy nền" |
| FR-TRN-010 | Giữ màn hình sáng khi huấn luyện (Android) | M | Màn hình không tự tắt trong lúc huấn luyện |
| FR-TRN-011 | Điều kiện huấn luyện Audio | C | Tiếng ồn nền ≥ 20 giây; mỗi lớp khác ≥ 8 mẫu; hiện tiến độ dạng "12/20 giây" |
| FR-TRN-012 | Bảng Bên trong mô hình | S | Biểu đồ Accuracy và Loss theo epoch (đường train và đường test), Độ chính xác theo lớp, Ma trận nhầm lẫn |
| FR-TRN-013 | Đánh dấu mô hình cũ | M | Lớp hoặc mẫu thay đổi sau khi huấn luyện thì mô hình bị đánh dấu cũ và hiện banner "Dữ liệu đã thay đổi, nên huấn luyện lại" |

#### 3.2.5 Chạy thử (PRV)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-PRV-001 | Khi chưa có mô hình, hiện hướng dẫn | M | "Hãy huấn luyện mô hình ở bước trước để chạy thử tại đây" |
| FR-PRV-002 | Chạy thử trực tiếp | M | Nguồn là webcam (Image, Pose), micro (Audio) hoặc file; mỗi lớp một thanh độ tin cậy, dùng màu lớp |
| FR-PRV-003 | Thanh độ tin cậy được làm mượt | M | Giá trị hiển thị được nội suy (lerp), không nhảy giật mỗi khung hình; mượt mà vẫn phản hồi kịp (NFR-MOT-004) |
| FR-PRV-004 | Bật/tắt nguồn đầu vào | M | Khi tắt nguồn, giải phóng camera/micro và hiện placeholder |
| FR-PRV-005 | Hiển thị keypoints (Pose) | S | Vẽ khung xương lên hình webcam |

#### 3.2.6 Xuất mô hình (EXP)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-EXP-001 | Xuất gói mô hình TensorFlow.js | M | Ra 3 file `model.json`, `weights.bin`, `metadata.json` (zip hoặc thư mục) |
| FR-EXP-002 | Tương thích với thư viện chính thức | M | Gói mô hình load được bằng `@teachablemachine/image` (hoặc pose/audio) và cho cùng lớp dự đoán, sai lệch độ tin cậy ≤ 1% trên bộ mẫu test (NFR-COMP-001) |
| FR-EXP-003 | Code mẫu JavaScript và p5.js | S | Hiển thị theo loại dự án, có nút sao chép; ghi nguồn Apache-2.0 |
| FR-EXP-004 | Cảnh báo khi xuất mô hình cũ | M | Hỏi xác nhận trước khi xuất |
| FR-EXP-005 | Android dùng Share sheet | M | Trên Android, xuất mô hình hoặc lưu dự án mở Share sheet của hệ thống (lưu vào Files, Drive…) |
| FR-EXP-006 | Hướng dẫn chuyển đổi sang Keras/TFLite | S | Có liên kết tới tài liệu hướng dẫn chạy `tensorflowjs_converter` trên máy có Python |

#### 3.2.7 Tự lưu và khôi phục (REC)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-REC-001 | Tự lưu dự án đang mở | M | Mỗi thay đổi được ghi vào bản tự lưu chậm nhất sau 2 giây |
| FR-REC-002 | Khôi phục sau khi ứng dụng bị tắt đột ngột | M | Tắt ứng dụng rồi mở lại thì hỏi "Khôi phục dự án đang làm?"; chọn khôi phục thì dữ liệu đầy đủ |
| FR-REC-003 | Migrate bản tự lưu | M | Cập nhật ứng dụng thì migrate theo `schemaVersion`. Migrate thất bại thì đề nghị xuất bản thô ra file `.tmc`, rồi mở dự án trống |
| FR-REC-004 | Theo dõi dung lượng lưu trữ | S | Gọi `navigator.storage.persist()`; còn dưới 10% hạn mức thì cảnh báo và gợi ý lưu ra file |

#### 3.2.8 Thiết bị, quyền và môi trường (DEV)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-DEV-001 | Xử lý khi bị từ chối quyền hoặc không có thiết bị | M | Hiện trạng thái trống **ngay trong khung**, ghi rõ lý do và có nút "Thử lại". Android có thêm "Mở Cài đặt". Tải file vẫn dùng được |
| FR-DEV-002 | Thiết bị đang bị ứng dụng khác dùng | M | Báo "Camera/Micro đang được ứng dụng khác sử dụng" và có nút "Thử lại" |
| FR-DEV-003 | Tự chuyển backend | M | Không có WebGL2 thì dùng WASM và hiện thông báo một lần "Huấn luyện sẽ chậm hơn trên máy này" |
| FR-DEV-004 | Xoay màn hình và đổi kích thước cửa sổ | M | Bố cục tự sắp lại; đang ghi thì dừng ghi (FR-SMP-009) |

#### 3.2.9 Cài đặt và ngôn ngữ (SET)
| Mã | Yêu cầu | Ưu tiên | Tiêu chí chấp nhận |
|---|---|---|---|
| FR-SET-001 | Hai ngôn ngữ Việt và Anh | M | Mặc định tiếng Việt; đổi trong Cài đặt có hiệu lực ngay, không cần khởi động lại; được ghi nhớ |
| FR-SET-002 | Không có chuỗi viết cứng | M | Mọi chuỗi giao diện đều nằm trong file ngôn ngữ; kiểm tra tự động không tìm thấy chuỗi thiếu |
| FR-SET-003 | Trang Giới thiệu | S | Phiên bản, license, ghi nguồn (Teachable Machine, TensorFlow.js, mô hình nền) |

### 3.3 Yêu cầu phi chức năng

#### Hiệu năng (PERF)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-PERF-001 | Khởi động đến khi dùng được: ≤ 5 giây trên desktop, ≤ 8 giây trên Android tầm trung | M | Đo từ lúc mở đến lúc màn hình bắt đầu tương tác được, gồm cả tải mô hình nền |
| NFR-PERF-002 | Huấn luyện Image 2 lớp × 100 mẫu, 50 epoch: ≤ 30 giây trên desktop (GPU tích hợp), ≤ 90 giây trên Android tầm trung | M | Đo bằng script benchmark |
| NFR-PERF-003 | Thêm một mẫu (gồm tính embedding) không làm giao diện đứng quá 100 ms | M | Dùng Performance panel, long task ≤ 100 ms |
| NFR-PERF-004 | Chạy thử: ≥ 15 lần nhận biết/giây trên desktop, ≥ 8 lần/giây trên Android tầm trung | M | Bộ đếm FPS trong bản build debug |

#### Chuyển động (MOT)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-MOT-001 | Thời lượng và easing theo token Motion trong DESIGN.md (120/200/320 ms) | M | Rà code: không có giá trị viết cứng |
| NFR-MOT-002 | Chỉ animate `transform` và `opacity` | M | Rà code và lint CSS |
| NFR-MOT-003 | Khi bật `prefers-reduced-motion`, các chuyển động lớn được thay bằng hiệu ứng mờ dần hoặc bỏ hẳn | M | Bật tuỳ chọn hệ điều hành rồi kiểm tra |
| NFR-MOT-004 | Giữ 60 fps trên desktop và ≥ 30 fps trên Android khi webcam và mô hình chạy cùng lúc | M | Đo khung hình bằng DevTools |
| NFR-MOT-005 | Khi đang huấn luyện, tắt blur và các animation trang trí | M | Rà code và kiểm tra trực quan |

#### Khả năng sử dụng và truy cập (UX, A11Y)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-UX-001 | Mọi màn hình qua design gate trong [DESIGN-REVIEW.md](./DESIGN-REVIEW.md) | M | Checklist đã ký |
| NFR-UX-002 | Mọi màn hình có đủ trạng thái: trống, đang tải, lỗi, đã có dữ liệu, vô hiệu hoá | M | Đối chiếu UI-SPEC |
| NFR-UX-003 | Người mới tự hoàn thành dự án Image 2 lớp đến bước Chạy thử trong ≤ 5 phút, không cần hướng dẫn ngoài | S | Thử với 3 người dùng |
| NFR-A11Y-001 | Chữ tối thiểu 12 px; nội dung chính trên mobile ≥ 14 px | M | Rà code và axe |
| NFR-A11Y-002 | Tương phản chữ ≥ 4.5:1, phần tử giao diện ≥ 3:1 (WCAG AA) | M | axe hoặc Lighthouse |
| NFR-A11Y-003 | Vùng chạm ≥ 44×44 px | M | Rà trên mobile |
| NFR-A11Y-004 | Dùng được toàn bộ bằng bàn phím; focus ring hiện rõ; nút có nhãn để trình đọc màn hình đọc được | M | Kiểm tra tay bằng Tab và axe |
| NFR-A11Y-005 | Không truyền đạt thông tin chỉ bằng màu (độ tin cậy luôn kèm số %) | M | Rà giao diện |

#### Độ tin cậy (REL)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-REL-001 | Không mất mẫu khi ứng dụng bị tắt đột ngột (theo FR-REC-001) | M | Test: kill tiến trình giữa lúc ghi |
| NFR-REL-002 | Không rò rỉ tensor: số tensor quay về mức nền sau mỗi lần huấn luyện hoặc chạy thử | M | `tf.memory().numTensors` trong test |
| NFR-REL-003 | Lỗi không bắt được không làm trắng màn hình; có màn hình lỗi với nút "Tải lại", và bản tự lưu còn nguyên | M | Ném lỗi giả để kiểm tra |

#### Bảo mật và riêng tư (SEC)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-SEC-001 | Không có kết nối mạng nào lúc chạy | M | Chặn mạng: mọi chức năng vẫn chạy. Kiểm tra network log không có request |
| NFR-SEC-002 | Electron: `contextIsolation` bật, `nodeIntegration` tắt, có CSP chặt, preload chỉ mở các API cần thiết | M | Rà cấu hình |
| NFR-SEC-003 | Giải nén zip an toàn: chặn path traversal (`../`), áp giới hạn kích thước và số file (FR-SMP-006) | M | Test bằng zip độc hại |

#### Tính khả chuyển và tương thích (PORT, COMP)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-PORT-001 | Chạy trên Windows 10/11 x64 (bản cài NSIS và bản portable) | M | Ma trận test tay |
| NFR-PORT-002 | Chạy trên Android 8.0+ có WebGL2. Thử trên ≥ 2 máy thật (một máy yếu, một máy tầm trung) | M | Ma trận test tay |
| NFR-COMP-001 | Gói mô hình tương thích với `@teachablemachine/*` (FR-EXP-002) | M | Test tự động trên CI |
| NFR-COMP-002 | File `.tmc` mở được trên cả Windows lẫn Android | M | Test chéo |

#### Khả năng bảo trì (MNT)
| Mã | Yêu cầu | Ưu tiên | Cách đo |
|---|---|---|---|
| NFR-MNT-001 | `src/core` không import UI hay platform | M | Lint quy tắc import |
| NFR-MNT-002 | Có unit test (Vitest) cho logic core: format dự án, migrate, quy tắc lớp, chia 85/15, cắt âm thanh | M | Chạy trên CI |
| NFR-MNT-003 | GitHub Actions build EXE (runner Windows) và APK (Ubuntu) cho mỗi tag phát hành | M | Có artifact trên CI |

### 3.4 Dữ liệu logic
```
Project 1 ─── * Class 1 ─── * Sample
   │ projectType, schemaVersion        │ id, createdAt, source
   │ trainingSettings                  │ payload (ảnh JPEG 224 px | ảnh + keypoints | âm thanh 1 giây)
   │ model? (gói mô hình + trạng thái cũ) └ embedding (chỉ lưu trong bộ nhớ/bản tự lưu; không ghi vào file .tmc)
   └ Class: id, name, color, enabled, order
```
Cấu trúc file `.tmc` xem [ADR-0004](./adr/0004-tmc-project-format.md).

---

## 4. Kiểm chứng
| Phương pháp | Áp dụng cho |
|---|---|
| Unit test (Vitest) | FR-PRJ-003…009, FR-CLS-002/003, FR-TRN-001…004/011, FR-REC-003, NFR-REL-002, NFR-SEC-003 |
| Test tương thích (CI) | FR-EXP-001/002, NFR-COMP-001 |
| E2E (Playwright, bản web) | Các luồng UC-01…UC-06; chụp màn hình ở 1440/1024/390 phục vụ design gate |
| Design gate | NFR-UX-001/002, NFR-A11Y-*, NFR-MOT-* |
| Test tay trên thiết bị | FR-DEV-*, FR-TRN-009/010, FR-EXP-005, NFR-PERF-*, NFR-PORT-* |

---

## 5. Phụ lục

### 5.1 Use case
| Mã | Tác nhân | Luồng chính | Yêu cầu liên quan |
|---|---|---|---|
| UC-01 Tạo mô hình ảnh | Người mới | Chọn Image → đặt tên 2 lớp → giữ nút để ghi mẫu từ webcam → Huấn luyện → Chạy thử | PRJ-001/002, CLS-001/002, SMP-001/008, TRN-001/005, PRV-002 |
| UC-02 Nhập ảnh có sẵn | Người làm dự án | Kéo thả thư mục ảnh vào một lớp → xem báo cáo nhập | SMP-004/005/006 |
| UC-03 Tinh chỉnh và đánh giá | Người làm dự án | Mở thiết lập huấn luyện → đổi số epoch → Huấn luyện → xem Bên trong mô hình | TRN-002/003/012 |
| UC-04 Xuất mô hình | Người làm dự án | Xuất → chọn TF.js → lưu hoặc Share → sao chép code mẫu | EXP-001…005 |
| UC-05 Lưu và mở dự án | Mọi người | Lưu `.tmc` → mở lại trên máy khác | PRJ-003…008, COMP-002 |
| UC-06 Khôi phục sau sự cố | Mọi người | Ứng dụng bị tắt → mở lại → Khôi phục | REC-001…003 |
| UC-07 Dự án Pose | Người mới | Chọn Pose → ghi tư thế → Huấn luyện → Chạy thử có khung xương | SMP-010, PRV-005 |
| UC-08 Dự án Audio | Người mới | Ghi Tiếng ồn nền 20 giây → ghi các lớp → Huấn luyện → Chạy thử bằng micro | CLS-009, SMP-011/012, TRN-011 |

### 5.2 Truy vết edge case → yêu cầu
| Edge case (buổi làm rõ yêu cầu) | Yêu cầu |
|---|---|
| Q41 Quyền camera/micro, không có thiết bị, mất stream | FR-DEV-001/002, FR-SMP-009 |
| Q42 Điều kiện huấn luyện | FR-TRN-001/003/004 |
| Q43 Dữ liệu đổi sau khi huấn luyện | FR-TRN-013, FR-EXP-004 |
| Q44 Dừng, chạy nền, lỗi bộ nhớ, mất WebGL | FR-TRN-006/008/009 |
| Q45 Khoá thao tác khi huấn luyện | FR-TRN-007 |
| Q46 File đầu vào không hợp lệ, zip bomb | FR-SMP-004/005/006, NFR-SEC-003 |
| Q47 Mở và lưu dự án | FR-PRJ-005…008 |
| Q48 Tên lớp và tên file | FR-CLS-002/003, FR-PRJ-009 |
| Q49 Giới hạn số lượng, dung lượng | FR-CLS-008, FR-SMP-015, FR-REC-004 |
| Q50 Audio | FR-SMP-012/013, FR-TRN-011, R-01, R-03 |
| Q51 Pose | FR-SMP-010 |
| Q52 Xoá có Hoàn tác | FR-CLS-004/006, FR-SMP-007 |
| Q53 Xoay màn hình, đổi kích thước | FR-DEV-004, IF-01 |
| Q54 Migrate bản tự lưu | FR-REC-003 |

### 5.3 Rủi ro
| Mã | Rủi ro | Khả năng | Ảnh hưởng | Cách giảm |
|---|---|---|---|---|
| R-01 | Micro qua WebAudio trong Android WebView không chạy hoặc bị méo | ~~Trung bình~~ **Đã xử lý** | Cao (Audio) | [spike #1](./spikes/01-android-webview.md): camera, micro và `BROWSER_FFT` chạy được trên máy tầm trung → giữ Audio. Máy yếu: #16 |
| R-02 | PoseNet quá chậm trên máy Android yếu | Trung bình | Trung bình | Máy tầm trung: 12.3 fps ([spike #1](./spikes/01-android-webview.md)). Máy yếu chưa đo (#16); nếu < 8 fps thì giảm inputResolution khi chạy thử |
| R-03 | Sample rate khác nhau giữa các thiết bị làm sai đầu vào của Speech Commands | **Xác nhận** | Trung bình | Máy cho 48 kHz, mô hình cần 44,1 kHz ([spike #1](./spikes/01-android-webview.md)). Dùng `AudioContext({sampleRate: 44100})`, dự phòng resample; kiểm chứng ở #14 |
| R-04 | Thiếu bộ nhớ khi huấn luyện trên điện thoại | ~~Trung bình~~ **Thấp** | Trung bình | 1000 mẫu chỉ tốn khoảng 12 MB ([spike #1](./spikes/01-android-webview.md)). Phải giải phóng optimizer để tránh rò rỉ tensor (NFR-REL-002) |
| R-05 | Tự viết lại lớp huấn luyện nhưng đầu ra lệch so với thư viện gốc | ~~Thấp~~ **Đã xử lý** | Cao | #7: gói mô hình nạp được bằng `@teachablemachine/image` 0.8.5 (tfjs 1.3.1), cùng lớp cao nhất, lệch ≤ 1 điểm % (e2e `compat.spec.ts` trên CI). Tiền xử lý phải giữ đúng `x / 127 − 1` |
| R-06 | Windows SmartScreen chặn file EXE chưa ký | Cao | Thấp | Ghi hướng dẫn "More info → Run anyway"; ký code để sau v1 |
| R-07 | Tệp mô hình nền đóng gói sẵn làm ứng dụng nặng | Thấp | Thấp | Chỉ đóng gói đúng các biến thể cần dùng |

### 5.4 Câu hỏi còn mở
| # | Câu hỏi | Khi nào chốt |
|---|---|---|
| O-1 | ~~Tên sản phẩm~~ Đã chốt: **CAAITE Teachable Machine** (2026-11-28) | – |
| O-2 | ~~Ngưỡng cảnh báo số mẫu~~ Đã chốt **500** theo thời gian huấn luyện ([spike #1](./spikes/01-android-webview.md)); xem lại khi có số liệu máy yếu | #16 |
| O-3 | Cấu trúc file `.tm` của bản gốc (FR-PRJ-010) | Khi bắt đầu làm mục Could |
