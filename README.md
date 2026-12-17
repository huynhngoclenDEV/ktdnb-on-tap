# Web ôn tập trắc nghiệm – Những vấn đề kinh tế – xã hội Đông Nam Bộ

Web ôn tập trắc nghiệm chạy offline bằng **HTML + CSS + JavaScript thuần** (không npm, không framework). Dữ liệu lấy từ `data/*.js`. Hộp thoại dùng SweetAlert2 lưu sẵn trong `lib/` (không gọi CDN khi mở trang).

## Có gì trong folder

```
KTĐNB/
├─ index.html         ← mở file này bằng trình duyệt
├─ style.css
├─ app.js
├─ lib/
│  └─ sweetalert2.all.min.js   ← SweetAlert2 11.26.28, dùng offline
├─ fonts/
│  └─ baloo2-*.woff2           ← Baloo 2 (tiêu đề), có chữ Việt, không CDN
├─ PROMPT.md          ← đặc tả đã dùng để dựng web
├─ README.md
├─ data/
│  ├─ questions.js    ← window.QUESTIONS: 199 câu (18 câu chưa chắc chắn)
│  ├─ questions.json  ← bản JSON tương ứng (để xem/sửa)
│  ├─ exams.js        ← window.EXAMS: 6 đề thi thử, mỗi đề 40 câu
│  ├─ exams.json
│  ├─ meta.js         ← window.META: thông tin học phần, 6 phần, link NotebookLM, cấu trúc đề
│  ├─ meta.json
│  ├─ docs.js         ← window.DOCS: danh mục tài liệu (không fetch)
│  └─ docs.json
└─ tai-lieu/          ← file PDF và Word, mở trực tiếp từ web
```

Các file `.js` dùng để web chạy được khi mở trực tiếp `index.html` (không cần server). Các file `.json` chỉ để tham khảo; nếu sửa dữ liệu thì sửa `.json` rồi chép nội dung sang `.js` (giữ dòng `window.QUESTIONS = ...;`).

## Cách dùng

1. **Double-click `index.html`** để mở web bằng Chrome hoặc Edge. Không cần cài đặt, không cần server, không cần mạng (trừ khi bấm Hỏi NotebookLM).
2. Thống kê, danh sách câu sai và giao diện sáng/tối được lưu trong trình duyệt (khóa `dnb_study_v1`).
3. Muốn sửa tính năng: mô tả yêu cầu, giữ nguyên thư mục `data/`.

Không có biến môi trường. Không có lệnh npm.

## Changelog

- 2026-12-17 — Thêm web ôn tập tĩnh (`index.html`, `style.css`, `app.js`): ngẫu nhiên, 6 đề, 6 phần, đáp án, câu sai, flashcard, thống kê, dark mode.
- 2026-12-17 — Hộp thoại và toast chuyển sang SweetAlert2 bản local; chỉnh card, nút đáp án và màu đúng/sai/chưa chắc.
- 2026-12-17 — Thiết kế lại giao diện theo Claymorphism (ui-ux-pro-max): dashboard, bài làm 2 cột, ngăn kéo số câu trên điện thoại, font Baloo 2 local.
- 2026-12-17 — Thêm màn Tài liệu: câu hỏi ôn tập và tài liệu tham khảo, xem hoặc tải file local.
- 2026-12-17 — Thêm hướng dẫn NotebookLM trên màn Tài liệu: 4 lượt theo trang (file 26 trang) và prompt làm tiếp khi câu trả lời bị cắt.

Nếu muốn đưa lên mạng thì chỉ cần upload cả folder lên một hosting tĩnh bất kỳ (không bắt buộc).

## Tính năng web cần có (đã ghi trong PROMPT.md)

- **Ngẫu nhiên**: chọn số câu, xáo trộn câu hỏi và phương án, hẹn giờ tuỳ chọn.
- **Học theo đề**: 6 đề thi thử × 40 câu (theo cấu trúc đề cuối kỳ trong tài liệu học phần: trắc nghiệm, 40 câu / 10 điểm), có đồng hồ, chấm điểm, xem lại.
- **Học theo phần**: 6 phần chủ đề.
- **Xem toàn bộ đáp án**: tìm kiếm, lọc theo phần / chỉ câu chưa chắc chắn, đáp án đúng tô xanh, có Căn cứ.
- **Câu chưa chắc chắn**: vẫn có trong mọi chế độ nhưng **tô vàng**, ghi đáp án đã chọn và phương án thay thế.
- **Hỏi NotebookLM**: nút trên mỗi câu, sao chép câu hỏi rồi mở notebook.
- **Tài liệu**: hướng dẫn hỏi NotebookLM theo 4 lượt trang (1–7, 8–14, 15–21, 22–26) vì câu trả lời bị cắt; xem và tải file PDF/Word.
- **Ôn câu sai** (làm lại + flashcard), **thống kê** lưu trong trình duyệt, **dark mode**, hiển thị tốt trên điện thoại.

## Dữ liệu

- 199 câu, đánh số theo file gốc "CAU CO BAN (SV ON TAP) 2026", chia 6 phần: P1 32, P2 27, P3 31, P4 24, P5 76, P6 9 câu.
- 18 câu chưa chắc chắn (đáp án đã chọn / phương án thay thế): 25 C/B, 26 A/B, 27 B/C, 30 A/C, 54 A/D, 74 A/C, 80 A/B, 115 C/A, 122 C/A, 140 A/B, 141 D/A, 142 A/B, 144 B/A, 145 C/A, 157 A/D, 160 A/C, 192 D/C, 198 D/A.
- NotebookLM: https://notebooklm.google.com/notebook/859e1dc0-c29c-4120-8a9b-ac90c3bf511e?authuser=1

## Cấu trúc đề thi

- Theo tài liệu học phần "KTC009-1A. Bảng mô tả hệ thống KT, đánh giá HP KTXHĐNB (final)" và Đề cương chi tiết: cuối kỳ **thi trắc nghiệm, trọng số 50%**, đề **40 câu / 10 điểm**, độ khó dễ 30% – trung bình 50% – khó 20%.
- Không tìm thấy đề thi cũ chính thức được công khai trên mạng, cũng không thấy ghi thời gian làm bài. Nguồn công khai duy nhất liên quan là quiz Studocu 11 câu: https://www.studocu.vn/vn/quiz/trac-nghiem-nhung-van-de-dong-nam-bo/3486933
- Vì vậy thời gian mỗi đề mặc định **50 phút là giả định**, đổi được trong web. Mỗi đề chia câu theo tỷ lệ số câu của từng phần: 7/5/6/5/15/2.
