# STATE_LOG — Cơ Chế Lưu Tiến Độ Dài Hạn & Đề Xuất Phiên Tiếp Theo

> **Mục đích:** Vì hệ thống chạy theo **lộ trình mở** (không chia theo tuần hay đếm ngược ngày), `STATE_LOG` đóng vai trò "bộ nhớ dài hạn" để AI Coach biết bạn đã học gì, hay vấp lỗi nào khi nghe–nói và cụm từ nào đến hạn ôn lại.

---

## 1. Khối mẫu STATE_LOG (Copy & điền cuối mỗi phiên)

```yaml
STATE_LOG:
  Ngày: YYYY-MM-DD
  Mã phiên: [Ví dụ: C01]
  Chủ đề đã học: [Tên chủ đề Việt – Anh]
  Lỗi ngữ pháp lặp lại:
    - [Mô tả lỗi 1 — ví dụ: Dùng sai giới từ sau danh từ "effect" (nói "effect to" thay vì "effect on")] [Số lần lặp: 1]
    - [Mô tả lỗi 2 — ví dụ: Quên chia thì quá khứ đơn khi kể sự việc đã xảy ra] [Số lần lặp: 1]
  Lỗi Listening lặp lại:
    - [Mô tả lỗi 1 — ví dụ: Không nhận ra nối âm phụ âm–nguyên âm (held‿up‿at)] [Số lần lặp: 1]
    - [Mô tả lỗi 2 — ví dụ: Bỏ lỡ từ bị nuốt âm /t/ giữa phụ âm (doesn'(t) clear, ask(t) for)] [Số lần lặp: 1]
  Từ vựng cần ôn (Spaced Repetition: sau 1 – 3 – 7 – 14 – 30 ngày):
    - "[cụm từ 1]" | Mốc ôn: [ ] +1d (YYYY-MM-DD) | [ ] +3d | [ ] +7d | [ ] +14d | [ ] +30d
    - "[cụm từ 2]" | Mốc ôn: [ ] +1d (YYYY-MM-DD) | [ ] +3d | [ ] +7d | [ ] +14d | [ ] +30d
    - "[cụm từ 3]" | Mốc ôn: [ ] +1d (YYYY-MM-DD) | [ ] +3d | [ ] +7d | [ ] +14d | [ ] +30d
    - "[cụm từ 4]" | Mốc ôn: [ ] +1d (YYYY-MM-DD) | [ ] +3d | [ ] +7d | [ ] +14d | [ ] +30d
  USED_SCENARIOS:            # mã chủ đề + biến thể đã làm (chống trùng lặp)
    - E07-friction (pitch60)
  REGISTER_FOCUS: [Informal | Neutral | Formal]   # văn phong luyện trong phiên
  LEXICAL_BANK_USED:          # cụm đã dùng ĐÚNG khi nói → giãn lịch ôn
    - "flag a risk early"
  COLLOCATION_ERRORS:         # cụm dùng sai/quên → gài lại phiên sau theo Spaced Repetition
    - "do a mistake" → "make a mistake" [Số lần lặp: 1]
  Ghi chú: [Điểm làm tốt, phản xạ còn chậm ở đâu, bối cảnh muốn luyện thêm ở phiên sau]
```

> **Cách đánh dấu lịch Spaced Repetition (Lặp lại ngắt quãng):**
> - Sau khi hoàn thành phiên học vào ngày **D**, ôn nhanh cụm từ (đọc to ví dụ + tự đặt 1 câu mới) vào các mốc **D+1, D+3, D+7, D+14, D+30**.
> - Ôn xong mốc nào, đổi `[ ]` thành `[x]`. Nếu ở một mốc bạn quên nghĩa hoặc không dùng tự nhiên được, đánh dấu `(!)` để AI Coach gài lại cụm đó vào Block 4–5 của phiên tiếp theo.

---

## 2. Quy tắc chọn phiên tiếp theo (AI Coach Decision Rules)

Khi người học dán khối `STATE_LOG` mới nhất và gõ **`Đề xuất phiên tiếp theo`**, AI Coach chọn bài theo đúng thứ tự ưu tiên sau:

1. **Ưu tiên 1 — Vá lỗi lặp ≥ 2 lần (Targeted Repair):**
   - Kiểm tra mục `Lỗi ngữ pháp lặp lại` và `Lỗi Listening lặp lại`.
   - Nếu bất kỳ lỗi nào đạt **`Số lần lặp ≥ 2`**:
     - **Lỗi Listening ≥ 2 lần** (ví dụ: liên tục hụt nối âm/nuốt âm hoặc không bắt được ý chính): ưu tiên chọn ngay 1 phiên thuộc **Nhóm D** tương ứng (`D01`, `D02`, `D03`, `D04`) hoặc thiết kế Block 1 của phiên tới dày hơn ở đúng bẫy âm đó.
     - **Lỗi ngữ pháp / giao tiếp ≥ 2 lần** (ví dụ: câu phản hồi quá cụt, ngại ngắt lời hoặc nói quá thẳng): lồng ghép 1 kỹ năng **Nhóm A** (`A01`–`A05`) và đặt ràng buộc trực tiếp vào Block 4–5 để buộc người học dùng đúng cấu trúc vừa sửa.

2. **Ưu tiên 2 — Xen kẽ Nhóm D với Nhóm B / C (Listening-Speaking Balance):**
   - Vì người học đang yếu Listening, **không học quá 2 phiên B/C liên tiếp** mà bỏ quên Nhóm D.
   - Nhịp gợi ý: `1–2 phiên B hoặc C` → `1 phiên Nhóm D` → quay lại `B hoặc C` (xen kẽ Đời sống và Công sở tùy nhu cầu thực tế từng giai đoạn).

3. **Ưu tiên 3 — Không lặp chủ đề cũ (No Redundant Repeats):**
   - Đối chiếu với `00_Bang_dieu_khien.md`, chỉ đề xuất các mã đang có trạng thái `☐ Chưa học`.
   - **Ngoại lệ duy nhất:** Chỉ quay lại mã đã học nếu người học chủ động yêu cầu, hoặc chuyển sang **phiên biến thể nâng cấp (Level-up C1)** với tình huống hoàn toàn mới (ví dụ: `C01-v2` với khách hàng quốc tế thay vì họp nội bộ).

4. **Ưu tiên 3b — Chống trùng lặp kịch bản (Task 2):**
   - Đối chiếu `USED_SCENARIOS`: không lặp lại cặp *mã chủ đề + biến thể* đã làm.
   - Mỗi bài mới phải đổi **ít nhất 1 yếu tố**: bối cảnh, số người tham gia, sắc thái (`REGISTER_FOCUS`) hoặc bẫy nghe; và đổi dạng bài so với phiên trước.

5. **Ưu tiên 4 — Tái kích hoạt từ vựng đến hạn Spaced Repetition:**
   - Nhắc lại đúng các cụm trong `COLLOCATION_ERRORS`; **không** lặp lại cụm đã nằm trong `LEXICAL_BANK_USED` từ 2 phiên trở lên (đã dùng thành thạo).
   - Chọn 2–3 cụm từ đang ở mốc ôn `+1 / +3 / +7 / +14 / +30 ngày` (hoặc có dấu `(!)`) từ các phiên trước để gài tự nhiên vào hội thoại Block 1 hoặc đặt thành "từ khóa thưởng" cần sử dụng trong Block 5.

---

## 3. Cách sử dụng nhanh mỗi lần mở phiên mới

1. Mở cuộc trò chuyện với AI Coach.
2. Copy **1–2 khối `STATE_LOG` gần nhất** trong mục **Nhật ký** bên dưới.
3. Dán vào khung chat kèm 1 trong 2 lệnh:
   - `Đề xuất phiên tiếp theo` *(để AI tự chọn bài theo 4 quy tắc trên)*
   - `Bài mới: [Mã chủ đề]` *(nếu bạn muốn chủ động chọn 1 chủ đề cụ thể, vẫn dán STATE_LOG để AI biết cần vá lỗi gì)*.
4. Sau khi học xong phiên mới, dán khối `STATE_LOG` AI xuất ra vào đầu mục **Nhật ký** bên dưới và cập nhật trạng thái trong `00_Bang_dieu_khien.md`.

---

## 4. Nhật ký (Dán STATE_LOG từng phiên tại đây)

*(Dán khối `STATE_LOG` mới nhất lên trên cùng sau mỗi lần học.)*

```yaml
STATE_LOG
Ngày: 2026-12-21
Phiên: C01 – Báo cáo tiến độ / Stand-up (Nhóm C – Công sở)
Đã học: Listening drill, Lexical Bank 8 cụm, Shadowing 4 câu, Scenario PO 5120, 2 lượt AI Loop (Claude làm mẫu)
Lỗi ngữ pháp cần chú ý:
  - custom ≠ customs (hải quan)
  - effect to → affect / an effect on
  - ask somebody TO do something
  - thiếu mạo từ a / the / our trước danh từ đếm được
  - "more expensive about 15%" → "roughly 15% more"
Lỗi Listening cần chú ý:
  - Nối âm: held‿up‿at
  - Nuốt âm /t/: asked for, doesn't clear → nghe theo ngữ cảnh
Từ vựng ôn (Spaced Repetition):
  on track, behind schedule, flag a risk, chase the supplier, have a knock-on effect,
  held up at customs, a workaround, keep someone in the loop,
  as far as I know, we'd be looking at, worth the extra cost, partial order
Lịch ôn: 2026-12-22 → 2026-12-24 → 2026-12-28 → 2027-01-04 → 2027-01-20
Ghi chú: người học chưa tự nói lượt nào → phiên sau ưu tiên tự trả lời.
Đề xuất phiên tiếp theo: D01 – Nối âm và nuốt âm
```
