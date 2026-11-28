# Design gate: checklist duyệt giao diện

Một màn hình hoặc component chỉ được coi là **xong** khi qua đủ 5 bước dưới đây (NFR-UX-001). Mỗi lần duyệt, chép khối "Phiếu duyệt" ở cuối file này vào PR.

## Quy trình

| # | Bước | Công cụ | Đầu ra |
|---|---|---|---|
| 1 | Dựng theo [DESIGN.md](../DESIGN.md) (App Layer) và [UI-SPEC](./UI-SPEC.md) | code | Đủ mọi trạng thái được liệt kê trong UI-SPEC |
| 2 | Critique: thứ bậc thị giác, UX, nội dung chữ, trạng thái | skill `impeccable` (critique) | Danh sách vấn đề đã xếp ưu tiên |
| 3 | Audit: a11y, hiệu năng, responsive, anti-pattern | `impeccable` (audit) + checklist của `ui-ux-pro-max` | Báo cáo đạt/không đạt theo mục B bên dưới |
| 4 | Chụp màn hình ở **1440 · 1024 · 390** px, mỗi trạng thái một ảnh | Playwright (`e2e/screens.spec.ts`) | Ảnh trong artifact của CI |
| 5 | Polish: sửa toàn bộ vấn đề mức Cao và Trung bình, chạy lại bước 3–4 | `impeccable` (polish) | Phiếu duyệt đã ký |

Khi xong một giai đoạn (milestone), cập nhật DESIGN.md theo những gì **thực sự đã dựng**: dùng agent `impeccable-documenter`, rồi đối chiếu lại với App Layer.

## A. Token và hệ thống
- [ ] Không có giá trị màu, khoảng cách, radius hay thời lượng nào viết cứng; tất cả lấy từ token.
- [ ] Mỗi panel có tối đa **một** nút chính (Bone).
- [ ] Màu trạng thái dùng đúng vai trò: Blue = đang hoạt động, Mint = thành công, Coral = lỗi hoặc phá huỷ.
- [ ] Màu lớp chỉ dùng để nhận diện lớp, không dùng làm màu trạng thái.

## B. Truy cập (a11y)
- [ ] Chữ ≥ 12 px; nội dung chính trên mobile ≥ 14 px.
- [ ] Tương phản ≥ 4.5:1 cho chữ, ≥ 3:1 cho phần tử giao diện (axe: 0 lỗi).
- [ ] Vùng chạm ≥ 44×44 px.
- [ ] Dùng được toàn bộ bằng bàn phím; focus ring hiện rõ; lớp phủ giữ focus bên trong và trả focus khi đóng.
- [ ] Nút icon có `aria-label`; tiến độ huấn luyện có `aria-live`.
- [ ] Không truyền đạt thông tin chỉ bằng màu.
- [ ] Tiếng Việt có dấu hiển thị đúng ở mọi weight; chuỗi tiếng Anh dài không vỡ bố cục.

## C. Chuyển động
- [ ] Chỉ animate `transform` và `opacity`.
- [ ] Thời lượng và easing lấy từ token `--dur-*` và `--ease-*`.
- [ ] Bật `prefers-reduced-motion`: không còn chuyển động trượt hay phóng to/thu nhỏ.
- [ ] Đang huấn luyện: không có blur và không có animation trang trí.
- [ ] Đo khung hình khi webcam và mô hình chạy cùng lúc: ≥ 60 fps desktop, ≥ 30 fps Android.
- [ ] Thanh độ tin cậy mượt, không giật, không đổi thứ tự.

## D. Trạng thái và nội dung
- [ ] Có đủ các trạng thái: trống, đang tải, lỗi, có dữ liệu, vô hiệu hoá, bị khoá khi huấn luyện.
- [ ] Nút bị vô hiệu hoá luôn có lý do hiện ngay cạnh nút.
- [ ] Thông báo lỗi có đủ "chuyện gì xảy ra · vì sao · làm gì tiếp".
- [ ] Không có chuỗi viết cứng; dùng đúng thuật ngữ trong [GLOSSARY](../GLOSSARY.md).

## E. Responsive
- [ ] 1440 / 1024 / 390 px: không cuộn ngang, không chữ chồng chữ.
- [ ] Dưới 768 px dùng stepper; khung thu mẫu mở dạng bottom sheet.
- [ ] Có xử lý safe-area trên Android; xoay màn hình thì bố cục sắp lại đúng.
- [ ] Màn hình DPR < 2 dùng viền 1 px.

---

## Phiếu duyệt (chép vào PR)

```md
### Design gate — <Màn hình/Component> (<mã UI-SPEC>)
- Trạng thái đã dựng: …
- Critique (impeccable): <link/tóm tắt> — vấn đề còn lại: …
- Audit (impeccable + ui-ux-pro-max): A ☐ B ☐ C ☐ D ☐ E ☐
- Ảnh chụp 1440/1024/390: <link artifact CI>
- FPS đo được: desktop … / Android …
- Người duyệt: … · Ngày: …
```
