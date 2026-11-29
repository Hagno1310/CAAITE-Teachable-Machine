# Đặc tả giao diện (UI-SPEC): CAAITE Teachable Machine

> Mô tả **màn hình, luồng, trạng thái và tương tác**. Phần nhìn (màu, chữ, khoảng cách, chuyển động) lấy từ [DESIGN.md](../DESIGN.md). Yêu cầu và mã FR/NFR theo [SRS](./SRS.md); thuật ngữ theo [GLOSSARY](../GLOSSARY.md).
> Bản hi-fi được dựng trực tiếp bằng code và phải qua [design gate](./DESIGN-REVIEW.md).

## 1. Danh sách màn hình và lớp phủ

| Mã | Tên | Loại | Ghi chú |
|---|---|---|---|
| S0 | Bắt đầu | Màn hình | Chọn loại dự án, mở file, gần đây chỉ có bản tự lưu |
| S1 | Không gian làm việc | Màn hình | Desktop 3 cột; mobile stepper 3 bước |
| S2 | Lỗi nghiêm trọng | Màn hình | Ứng dụng gặp lỗi không bắt được (NFR-REL-003) |
| M1 | Khôi phục dự án | Hộp thoại | Hiện khi mở ứng dụng mà có bản tự lưu (FR-REC-002) |
| M2 | Xác nhận | Hộp thoại | Còn thay đổi chưa lưu / xoá toàn bộ mẫu / dự án mới |
| M3 | Xuất mô hình | Modal (mobile: full-screen sheet) | FR-EXP-* |
| M4 | Cài đặt | Modal | Ngôn ngữ, giới thiệu |
| D1 | Bên trong mô hình | Drawer bên phải (mobile: full-screen sheet) | FR-TRN-012 |
| D2 | Tất cả mẫu | Drawer (mobile: sheet) | Lưới đầy đủ của một lớp |
| T | Toast | Lớp phủ | Hoàn tác, báo cáo nhập, cảnh báo; tối đa 3 toast chồng nhau |

## 2. Luồng màn hình

```mermaid
flowchart LR
  Launch((Mở app)) --> HasAuto{Có bản tự lưu?}
  HasAuto -- có --> M1[M1 Khôi phục?]
  HasAuto -- không --> S0
  M1 -- Khôi phục --> S1
  M1 -- Bỏ qua --> S0
  S0 -- chọn loại / mở .tmc --> S1
  S1 -- Xuất --> M3
  S1 -- Bên trong mô hình --> D1
  S1 -- Mới / Mở --> M2 --> S0
  S1 -. lỗi không bắt được .-> S2 -- Tải lại --> Launch
```

Trên mobile, S1 là stepper: **① Thu mẫu → ② Huấn luyện → ③ Chạy thử**. Thanh bước cố định ở trên cùng. Vuốt ngang **không** dùng để chuyển bước, tránh xung đột với cử chỉ trên khung webcam. Chỉ chuyển bước bằng nút "Tiếp" hoặc bằng thanh bước.

## 3. S0 – Bắt đầu

**Bố cục:** tiêu đề display (weight 400), 3 thẻ loại dự án xếp ngang (mobile xếp dọc), bên dưới là nút ghost "Mở dự án (.tmc)".

| Phần tử | Nội dung | Tương tác |
|---|---|---|
| Thẻ Image | Icon, "Dự án hình ảnh", mô tả một dòng | Hover: viền sáng lên Ring Blue, nhấc lên 2 px (120 ms). Bấm: vào S1 |
| Thẻ Pose | "Dự án tư thế" | Như trên. Ẩn khi tắt bằng cờ build |
| Thẻ Audio | "Dự án âm thanh" | Như trên. Ẩn khi tắt bằng cờ build |
| Mở dự án | Nút ghost | Mở hộp thoại file. File lỗi thì toast lỗi và ở lại S0 |
| Cài đặt | Icon góc phải | Mở M4 |

**Trạng thái:** mặc định · đang mở file (overlay có thanh tiến độ "Đang tính đặc trưng 120/300") · lỗi file (toast).

## 4. S1 – Không gian làm việc

### 4.1 Bố cục
**Desktop (≥ 1024 px):**
```
┌ Thanh trên: [≡ Dự án ▾] Tên dự án •(chưa lưu)            [Cài đặt] ┐
├──────────────────────┬────────────────┬─────────────────────────────┤
│ CỘT LỚP (cuộn)       │ HUẤN LUYỆN      │ CHẠY THỬ                     │
│ ┌ Thẻ lớp 1 ───────┐ │ [Huấn luyện]    │ [Nguồn: Webcam ▾] [⏻]        │
│ │ ● Tên  ⋯         │ │ Tiến độ         │ ┌ khung webcam ┐             │
│ │ [Webcam][Tải lên]│─┼─► Thiết lập ▸   │ └──────────────┘             │
│ │ ▢▢▢▢▢▢ 24 mẫu    │ │ Bên trong ▸     │ Lớp 1 ███████░░ 72%          │
│ └──────────────────┘ │                 │ Lớp 2 ██░░░░░░░ 28%          │
│ [+ Thêm lớp]         │                 │ [Xuất mô hình]               │
└──────────────────────┴────────────────┴─────────────────────────────┘
```
**Sơ đồ luồng (#18, như bản gốc):**
- Mỗi thẻ lớp có một đường cong mảnh (1,5 px, trắng 16%) đi từ mép phải, ngang dòng tiêu đề thẻ, hội tụ vào mép trái của Huấn luyện. Đầu đường có chấm màu lớp.
- Một đường nối từ Huấn luyện sang Chạy thử.
- Lớp tạm tắt: nét đứt, mờ 35%.
- Đang huấn luyện: các đường của lớp đang bật nhấp nháy opacity, lệch pha 120 ms giữa các lớp; tắt khi bật reduced-motion.
- Đã huấn luyện và mô hình chưa cũ: đường Huấn luyện → Chạy thử chuyển sang Signal Blue.
- Huấn luyện và Chạy thử **sticky, căn giữa theo chiều dọc màn hình**; cột tự cuộn nếu thẻ cao hơn màn hình. Cột lớp cũng căn giữa khi ngắn hơn màn hình.
- Đường được vẽ lại khi cuộn, đổi kích thước, hoặc thay đổi danh sách lớp. Dưới 1024 px không vẽ đường.
- Nút **Xuất mô hình** nằm ở đầu thẻ Chạy thử.

**768–1023 px:** hai cột. Cột trái là Lớp; cột phải xếp chồng Huấn luyện ở trên, Chạy thử ở dưới.
**< 768 px:** stepper 1 cột (§2).

### 4.2 Menu Dự án
Gồm: Mới · Mở… · Lưu (Ctrl+S) · Lưu thành… · Xuất mô hình… Khi còn thay đổi chưa lưu, tên dự án có dấu chấm "•". Bấm tên dự án để đổi tên (như tên lớp: Enter/bỏ chọn là lưu, Esc là huỷ, để trống thì giữ tên cũ); đổi tên cũng là thay đổi chưa lưu, và lần lưu sau hỏi chỗ lưu với tên mới.

### 4.3 Thẻ lớp
| Phần tử | Hành vi |
|---|---|
| Chấm màu lớp | Màu lớp cố định, dùng cho cả thanh độ tin cậy |
| Tên | Bấm vào để sửa ngay tại chỗ. Enter hoặc rời ô thì lưu; Esc thì huỷ. Tên trùng: viền Coral và dòng lỗi bên dưới, không lưu (FR-CLS-003) |
| Menu ⋯ | Tắt/Bật lớp · Xoá toàn bộ mẫu (M2) · Tải gói mẫu · Xoá lớp (toast Hoàn tác) |
| Nút Webcam / Micro | Mở rộng thẻ (320 ms, tăng chiều cao bằng transform/clip) và hiện khung thu mẫu |
| Nút Tải lên | Bộ chọn file. Có thể kéo thả lên toàn bộ thẻ; khi kéo vào, viền Signal Blue nét đứt |
| Dải mẫu | Tối đa 12 hình thu nhỏ gần nhất; "+N" mở D2. Hover một hình hiện nút × |
| Bộ đếm | "24 mẫu"; Audio Tiếng ồn nền hiện "12/20 giây" |

**Trạng thái thẻ:** trống (gợi ý "Thêm mẫu bằng webcam hoặc tải ảnh lên") · có mẫu · đang thu mẫu (viền Signal Blue, chấm đỏ nhấp nháy khi ghi) · tạm tắt (opacity 0.5, nhãn "Đã tắt") · bị khoá khi huấn luyện (mọi nút bị vô hiệu hoá, con trỏ not-allowed) · lỗi tên.

### 4.4 Khung thu mẫu (trong thẻ lớp)
| Phần tử | Hành vi |
|---|---|
| Khung webcam (vuông) | Hiện vùng sẽ được cắt. Pose vẽ keypoints chồng lên |
| Nút "Giữ để ghi" | Nhấn giữ (chuột, chạm, hoặc phím Space khi đang focus): ghi theo FPS. Nhả ra thì dừng. Khi tắt chế độ giữ, nút đổi thành "Ghi Ns" và có đếm ngược Delay |
| ⚙ Thiết lập | Popover: FPS, giữ để ghi, Delay, Duration |
| Đổi camera / Lật | Icon button 44 px |
| Đóng | Thu thẻ lại và giải phóng camera |

**Trạng thái:** đang xin quyền (skeleton + "Đang chờ quyền camera…") · bị từ chối (trạng thái trống: icon, lý do, [Thử lại], [Mở Cài đặt] trên Android) · không có thiết bị · thiết bị bận · đang ghi · Pose không thấy người (nhãn Coral "Không nhận diện được người", không thêm mẫu) · mất stream (toast, tự đóng khung, giữ mẫu).

Riêng **Audio**: thay khung webcam bằng spectrogram chạy ngang; nút "Ghi 5 giây"; sau khi ghi xong hiện "Tách thành 5 mẫu" để xác nhận.

### 4.5 Panel Huấn luyện
| Phần tử | Hành vi |
|---|---|
| Nút "Huấn luyện" (Bone, chính) | Khi chưa đủ điều kiện, nút bị vô hiệu hoá và **dòng lý do hiện ngay bên dưới**, không giấu trong tooltip (FR-TRN-001) |
| Trong lúc huấn luyện | Nút đổi thành "Dừng". Có thanh tiến độ, "Epoch 12/50", thời gian còn lại |
| Thiết lập ▸ | Accordion: Epochs (ô nhập số), Batch size (dropdown), Learning rate (ô nhập), [Khôi phục mặc định], biểu tượng ⓘ giải thích từng thông số |
| Bên trong mô hình ▸ | Mở D1. Chỉ bật khi đã có mô hình |
| Banner mô hình cũ | Viền trái Signal Blue: "Dữ liệu đã thay đổi, nên huấn luyện lại" |

**Trạng thái:** chưa đủ điều kiện · sẵn sàng · đang chuẩn bị (tính embedding còn thiếu) · đang huấn luyện · hoàn tất (dấu ✓ Mint, 200 ms, rồi chuyển về trạng thái sẵn sàng) · đã dừng · lỗi (thẻ lỗi Coral kèm gợi ý và nút [Thử với WASM]) · bị huỷ do chạy nền (Android).

### 4.6 Panel Chạy thử
| Phần tử | Hành vi |
|---|---|
| Nguồn ▾ | Webcam / Micro / File. [⏻] bật/tắt nguồn và giải phóng thiết bị |
| Thanh độ tin cậy | Mỗi lớp một thanh: chấm màu, tên, thanh màu lớp, **số %** (NFR-A11Y-005). Giá trị nội suy với hệ số khoảng 0.25 mỗi khung hình |
| Lớp dẫn đầu | Thanh cao nhất có tên đổi sang chữ Snow, các thanh khác Fog. Không nhảy thứ tự, thứ tự luôn theo thứ tự lớp |
| Nút "Xuất mô hình" (đầu thẻ) | Mở M3. Nếu mô hình cũ thì hỏi xác nhận trước |

**Trạng thái:** chưa có mô hình (minh hoạ nhỏ + "Hãy huấn luyện mô hình ở bước trước…") · đang huấn luyện (khung mờ + "Đang huấn luyện…") · nguồn tắt · đang chạy · lỗi thiết bị (như §4.4).

### 4.7 Mobile stepper
- Bước ① liệt kê các thẻ lớp. Khung thu mẫu mở dạng **bottom sheet** cao 90%, vì camera cần khung lớn.
- Bước ② là panel Huấn luyện chiếm toàn màn hình. Huấn luyện xong hiện nút "Tiếp: Chạy thử".
- Bước ③ là panel Chạy thử; nút Xuất mô hình rộng hết panel, nằm cuối panel (không ghim cố định: ghim thì che kết quả nhận biết).
- Thanh bước có ✓ cho bước đã xong. Bước ③ bị khoá cho đến khi có mô hình.
- Chuyển bước: trượt ngang 320 ms. Khi bật reduced-motion thì chỉ mờ dần 200 ms.

## 5. Lớp phủ

**M1 Khôi phục:** "Tìm thấy dự án chưa lưu từ {thời gian}, {N} lớp, {M} mẫu." [Khôi phục] (chính) · [Bỏ qua] (ghost). Bấm Bỏ qua sẽ hỏi lại một lần "Bản tự lưu sẽ bị xoá".

**M2 Xác nhận:** Tiêu đề nói rõ hậu quả. Nút phá huỷ dùng chữ Coral trên nền ghost (không dùng nền đỏ đặc). Focus mặc định đặt vào nút **an toàn**.

**M3 Xuất mô hình:**
1. Tab định dạng: **TensorFlow.js** (đang chọn). "Keras / TFLite" hiện mờ, kèm liên kết "Cách tự chuyển đổi" (FR-EXP-006).
2. Nút [Tải gói mô hình] (desktop) / [Chia sẻ] (Android). Trạng thái: đang đóng gói → xong (✓) → lỗi.
3. Khối code mẫu có tab JavaScript / p5.js và nút [Sao chép] (bấm xong đổi thành "Đã chép" trong 1.5 giây). Dòng ghi nguồn Apache-2.0.

**D1 Bên trong mô hình:** Gồm hai biểu đồ đường (Accuracy, Loss; đường train dùng màu đặc, đường test dùng nét đứt), bảng Độ chính xác theo lớp, và Ma trận nhầm lẫn dạng heatmap. Mỗi ô có số; màu tăng dần theo một tông Signal Blue. Biểu đồ theo skill `dataviz`.

**Toast:** nằm góc dưới phải (mobile: dưới cùng, phía trên thanh an toàn). Toast Hoàn tác có thanh đếm ngược 5 giây. Toast báo cáo nhập có liên kết "Chi tiết". Hover thì tạm dừng đếm giờ.

## 6. Bàn phím và truy cập
| Phím | Hành động |
|---|---|
| Ctrl+S / Ctrl+O / Ctrl+N | Lưu / Mở / Mới |
| Space (đang focus nút ghi) | Giữ để ghi |
| Esc | Đóng lớp phủ trên cùng, huỷ sửa tên |
| Tab | Thứ tự: thanh trên → cột Lớp → Huấn luyện → Chạy thử |

- Mỗi lớp phủ giữ focus bên trong (focus trap) và trả focus về nút đã mở nó khi đóng.
- Có `aria-live="polite"` cho tiến độ huấn luyện và cho lớp dẫn đầu khi chạy thử (tối đa một lần mỗi giây).

## 7. Nội dung chữ
- Văn phong ngắn và thân thiện, xưng "bạn". Tránh thuật ngữ ML trong nhãn chính; giải thích trong ⓘ.
- Thông báo lỗi luôn có đủ: **chuyện gì xảy ra · vì sao · làm gì tiếp**.
- Mọi chuỗi đều nằm trong `locales/vi.json` và `locales/en.json` (FR-SET-002).
