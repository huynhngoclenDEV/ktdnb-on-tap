# PROMPT CHO CURSOR – Web ôn tập trắc nghiệm "Những vấn đề kinh tế – xã hội Đông Nam Bộ"

> Cách dùng: mở folder này bằng Cursor, mở Agent/Chat, dán toàn bộ nội dung file này (từ dòng "Bạn là..." trở xuống) và gửi.

---

Bạn là lập trình viên front-end. Hãy xây dựng một **web ôn tập trắc nghiệm chạy local** cho học phần **"Những vấn đề kinh tế – xã hội Đông Nam Bộ"** (mã KTCH009, lớp KTCH.CQ.T115, Trường Đại học Thủ Dầu Một, GV Ngô Minh Sang).

## 1. Nguyên tắc kỹ thuật (bắt buộc)

- Chỉ dùng **HTML + CSS + JavaScript thuần (vanilla)**. **Không** React/Vue/Vite/Tailwind, **không npm, không build step, không framework**.
- **Không CDN, không font/thư viện ngoài**. Dùng font hệ thống.
- Chạy **offline bằng cách double-click `index.html`** (giao thức `file://`). Vì vậy **KHÔNG dùng `fetch()`/XHR để đọc JSON**. Dữ liệu đã có sẵn dạng `.js` gán vào biến toàn cục, nạp bằng thẻ `<script>`.
- Chỉ chạy local, một người dùng → **không cần** các phần bảo mật (CSP, auth, sanitize nâng cao...), không cần PWA/service worker. Ưu tiên **gọn, nhẹ, load nhanh**.
- Giao diện **tiếng Việt có dấu**, mã hoá UTF-8 (`<meta charset="utf-8">`).

## 2. Cấu trúc file

Dữ liệu đã có sẵn trong `data/`, **không sửa nội dung dữ liệu**:

```
./
├─ index.html        ← tạo mới
├─ style.css         ← tạo mới
├─ app.js            ← tạo mới
├─ data/
│  ├─ questions.js   (window.QUESTIONS)   questions.json
│  ├─ exams.js       (window.EXAMS)       exams.json
│  └─ meta.js        (window.META)        meta.json
├─ PROMPT.md
└─ README.md
```

Kết quả cuối chỉ gồm **3 file code**: `index.html`, `style.css`, `app.js` (+ thư mục `data/` có sẵn). Không tạo thêm file khác nếu không thật sự cần.

Trong `index.html` nạp theo thứ tự:

```html
<link rel="stylesheet" href="style.css">
...
<script src="data/questions.js"></script>
<script src="data/exams.js"></script>
<script src="data/meta.js"></script>
<script src="app.js"></script>
```

## 3. Schema dữ liệu

### 3.1 `window.QUESTIONS` – mảng 199 câu
| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | number | Số câu gốc trong file ôn tập (1–199), duy nhất |
| `part` | number | Phần chủ đề 1–6 |
| `question` | string | Nội dung câu hỏi |
| `options` | object | `{A, B, C, D}` – 4 phương án |
| `answer` | "A"\|"B"\|"C"\|"D" | Đáp án đúng (đã chọn) |
| `explanation` | string | "Căn cứ" – giải thích/nguồn của đáp án |
| `uncertain` | boolean | `true` nếu đáp án **chưa chắc chắn** (18 câu) |
| `alternative` | "A"\|"B"\|"C"\|"D"\|null | Phương án thay thế cần lưu ý (chỉ có khi `uncertain = true`) |

Mẫu 1 bản ghi (câu chưa chắc chắn):

```json
{
 "id": 25,
 "part": 4,
 "question": "Trong xã hội thời chiến của Đông Nam Bộ thời kỳ kháng chiến chống thực dân Pháp (1945–1954), nhiệm vụ được ưu tiên hàng đầu là?",
 "options": {
  "A": "Văn hóa, xã hội",
  "B": "Quân sự, kinh tế",
  "C": "Quân sự, chính trị",
  "D": "Kinh tế, chính trị"
 },
 "answer": "C",
 "explanation": "Kháng chiến 1945–1954: xã hội vùng tự do, vùng du kích được tổ chức phục vụ kháng chiến, nhiệm vụ quân sự, chính trị được đặt lên hàng đầu.",
 "uncertain": true,
 "alternative": "B"
}
```

### 3.2 `window.EXAMS` – mảng 6 đề thi thử
| Trường | Kiểu | Ý nghĩa |
|---|---|---|
| `id` | number | 1–6 |
| `name` | string | "Đề 1" … "Đề 6" |
| `count` | number | 40 |
| `durationMinutes` | number | 50 (mặc định, xem mục 4) |
| `questionIds` | number[] | 40 `id` câu hỏi, đã xáo trộn |

Mẫu:

```json
{ "id": 1, "name": "Đề 1", "count": 40, "durationMinutes": 50, "questionIds": [25, 7, 163, "..."] }
```

### 3.3 `window.META` – thông tin chung
- `course`: `{name, code, school, lecturer, semester, credits}`
- `totalQuestions`: 199; `uncertainCount`: 18
- `parts`: mảng 6 phần `{id, name, title, count, uncertainCount, examQuota}`
- `notebookLM`: `{url, note}` – `url = "https://notebooklm.google.com/notebook/859e1dc0-c29c-4120-8a9b-ac90c3bf511e?authuser=1"`
- `examStructure`: cấu trúc đề + nguồn tham khảo

Các phần (`parts`):

| Phần | Tên | Số câu | Chưa chắc | Số câu/đề thi thử |
|---|---|---|---|---|
| 1 | Địa lý tự nhiên, thổ nhưỡng và dân cư Đông Nam Bộ | 32 | 2 | 7 |
| 2 | Thời tiền sử và thời kỳ khẩn hoang | 27 | 3 | 5 |
| 3 | Khai thác thuộc địa thời Pháp thuộc (1862–1945) | 31 | 2 | 6 |
| 4 | Kháng chiến và miền Nam giai đoạn 1945–1975 | 24 | 3 | 5 |
| 5 | Đổi mới và phát triển kinh tế – xã hội (1975–2020) | 76 | 7 | 15 |
| 6 | Quy hoạch vùng 2021–2030, tầm nhìn 2050 và địa giới hành chính mới | 9 | 1 | 2 |

## 4. Cấu trúc đề thi của môn (đã khảo sát)

- Tài liệu học phần **"KTC009-1A. Bảng mô tả hệ thống KT, đánh giá HP KTXHĐNB (final)"**: đánh giá cuối kỳ là **thi trắc nghiệm, trọng số 50%**; đề kiểm tra kết thúc học phần gồm **40 câu / 10 điểm** (mỗi câu 0,25 điểm), đánh giá CLO1; ma trận độ khó: **dễ 30% – trung bình 50% – khó 20%**.
- **Đề cương chi tiết học phần (DCCT)**: mã KTCH009, 2 tín chỉ; đánh giá cuối kỳ: thi trắc nghiệm 50%.
- Nguồn công khai: Studocu "Quiz: TRẮC NGHIỆM NHỮNG VẤN ĐỀ ĐÔNG NAM BỘ - KTCH009" (https://www.studocu.vn/vn/quiz/trac-nghiem-nhung-van-de-dong-nam-bo/3486933) – 11 câu trắc nghiệm 4 phương án lấy từ ngân hàng ôn tập, không phải đề thi chính thức.
- **Không tìm thấy đề thi cũ chính thức được công khai** và **không tìm thấy thời gian làm bài**. Vì vậy: mỗi đề thi thử = **40 câu, thang điểm 10**; thời gian mặc định **50 phút là giả định**, cho người học đổi (ví dụ 30/40/50/60 phút hoặc không giới hạn).
- Tài liệu không chia số câu theo chủ đề, nên 6 đề thi thử trong `exams.json` được chia theo tỷ lệ số câu mỗi phần trong ngân hàng 199 câu (7/5/6/5/15/2). Dữ liệu câu hỏi **không có nhãn độ khó**, nên không cần lọc theo độ khó.
- 6 đề phủ đủ cả 199 câu (một số câu lặp lại ở 2 đề).

## 5. Các màn hình / tính năng

Điều hướng bằng thanh menu (hoặc trang chủ dạng thẻ). Chuyển màn hình bằng JS (ẩn/hiện section hoặc đổi `location.hash`), không reload trang.

### 5.1 Trang chủ
- Tên học phần, mã, trường, giảng viên (lấy từ `META.course`).
- Các thẻ: **Ngẫu nhiên**, **Học theo đề**, **Học theo phần**, **Xem toàn bộ đáp án**, **Ôn câu sai**, **Thống kê**.
- Tóm tắt nhanh: đã làm bao nhiêu/199 câu, tỷ lệ đúng, số câu sai cần ôn.

### 5.2 Chế độ Ngẫu nhiên
- Chọn số câu: 10 / 20 / 40 / 50 / tất cả (199) hoặc nhập số tuỳ ý (1–199).
- Tuỳ chọn: lọc theo phần (một hoặc nhiều phần), chỉ câu chưa chắc chắn, chỉ câu từng làm sai.
- Tuỳ chọn **xáo trộn câu hỏi** và **xáo trộn phương án** (mặc định bật cả hai). Khi xáo trộn phương án, vẫn chấm theo **nội dung/chữ cái gốc** của đáp án (lưu ánh xạ vị trí hiển thị → chữ cái gốc).
- Tuỳ chọn **hẹn giờ** (không giới hạn / 10 / 20 / 30 / 50 phút...).
- Tuỳ chọn **hiện đáp án ngay sau mỗi câu** (chế độ luyện tập) hoặc **chỉ hiện khi nộp bài** (chế độ thi).

### 5.3 Học theo đề
- Danh sách 6 đề từ `window.EXAMS`, mỗi đề hiện: số câu, thời gian, điểm cao nhất đã đạt (nếu có).
- Vào đề: đồng hồ đếm ngược theo `durationMinutes` (cho đổi thời gian trước khi bắt đầu), thanh tiến độ, bảng số câu để nhảy nhanh (câu đã trả lời / chưa trả lời / đánh dấu xem lại).
- Hết giờ → tự nộp bài.
- Nộp bài → **kết quả**: số câu đúng/40, **điểm hệ 10** (đúng × 0,25, làm tròn 2 chữ số), thời gian làm, rồi **xem lại toàn bộ đề**: từng câu hiện lựa chọn của người học, đáp án đúng, Căn cứ, câu chưa chắc chắn tô vàng.
- Lưu lịch sử làm đề (điểm, ngày giờ) vào localStorage.

### 5.4 Học theo phần
- 6 thẻ phần (tên, số câu, số câu chưa chắc chắn, % đã học/đúng từ thống kê).
- Chọn phần → làm lần lượt tất cả câu của phần đó (theo thứ tự `id`), có thể chọn xáo trộn, hiện đáp án ngay sau mỗi câu, có nút "Hỏi NotebookLM".
- Có thể làm theo kiểu từng câu một (bấm chọn → hiện đúng/sai + Căn cứ → "Câu tiếp") hoặc danh sách cuộn.

### 5.5 Xem toàn bộ đáp án
- Liệt kê cả 199 câu theo số câu gốc: nội dung, 4 phương án, **tô xanh phương án đúng**, dòng **Đáp án đúng: X**, dòng **Căn cứ**.
- **Ô tìm kiếm** (không phân biệt hoa thường; nên bỏ qua khác biệt nhỏ, tìm trong câu hỏi + phương án; tìm theo số câu nếu gõ số).
- **Bộ lọc**: theo phần (Tất cả / Phần 1–6), checkbox **"Chỉ câu chưa chắc chắn"**, checkbox "Chỉ câu từng làm sai".
- Hiện số kết quả ("Hiển thị 18/199 câu").
- Nút "Hỏi NotebookLM" trên mỗi câu.
- Có thể thêm bảng tra nhanh đáp án (dạng lưới: số câu – đáp án), ô của câu chưa chắc chắn tô vàng.

### 5.6 Câu chưa chắc chắn (18 câu) – tô vàng
- **Vẫn đưa vào mọi chế độ** (ngẫu nhiên, đề, phần, xem đáp án, ôn câu sai).
- Hiển thị **nền/viền vàng** (light: nền `#fff4c2` hoặc tương tự; dark: nền vàng sẫm vẫn đọc rõ chữ) + nhãn **"⚠ Chưa chắc chắn"**.
- Hiện rõ: **"Đáp án đã chọn: X"** và **"Phương án thay thế cần lưu ý: Y"**.
- Khi chấm điểm vẫn tính theo `answer`; nếu người học chọn `alternative` thì hiện thêm ghi chú "Bạn chọn phương án thay thế – câu này chưa chắc chắn, hãy kiểm tra lại với NotebookLM".
- Nút "Hỏi NotebookLM" nổi bật hơn ở các câu này.

### 5.7 Nút "Hỏi NotebookLM" (trên mọi câu hỏi)
Khi bấm:
1. Tạo nội dung prompt tiếng Việt gồm số câu, nội dung câu hỏi và 4 phương án, rồi **sao chép vào clipboard**.
2. **Mở notebook ở tab mới**: `window.open(META.notebookLM.url, "_blank")`.
3. Hiện thông báo nhỏ (toast): "Đã sao chép câu hỏi – dán (Ctrl+V) vào ô chat của NotebookLM".

Mẫu nội dung sao chép:

```
Dựa trên các nguồn trong notebook, hãy cho biết đáp án đúng của câu hỏi sau và giải thích ngắn gọn, kèm trích dẫn nguồn:

Câu 25. Trong xã hội thời chiến của Đông Nam Bộ thời kỳ kháng chiến chống thực dân Pháp (1945–1954), nhiệm vụ được ưu tiên hàng đầu là?
A. Văn hóa, xã hội
B. Quân sự, kinh tế
C. Quân sự, chính trị
D. Kinh tế, chính trị
```

Với câu chưa chắc chắn, thêm dòng cuối:
`Trong file đáp án đang chọn C, phương án thay thế là B. Phương án nào đúng hơn?`

Lưu ý về clipboard khi mở bằng `file://`: `navigator.clipboard.writeText` có thể bị chặn. Hãy thử `navigator.clipboard` trước; nếu lỗi thì dùng cách dự phòng: tạo `<textarea>` ẩn, gán nội dung, `select()`, `document.execCommand("copy")`, rồi xoá. Nếu vẫn thất bại thì hiện hộp thoại chứa nội dung để người dùng tự copy. NotebookLM không có link riêng cho từng câu, nên chỉ mở link notebook chung.

### 5.8 Ôn câu sai
- Tự động lưu các câu làm sai (và câu bỏ trống khi nộp bài) vào danh sách "Câu sai".
- Màn hình ôn câu sai: làm lại các câu sai (xáo trộn được); khi làm lại **đúng** thì cho chọn giữ hoặc bỏ khỏi danh sách.
- Chế độ **flashcard**: mặt trước là câu hỏi + phương án, bấm lật để xem đáp án + Căn cứ; nút "Đã nhớ" / "Chưa nhớ".
- Nút xoá danh sách câu sai (có hỏi xác nhận).

### 5.9 Thống kê (localStorage)
- Lưu trong localStorage với một key có tiền tố, ví dụ `dnb_study_v1`.
- Theo từng câu: số lần làm, số lần đúng, số lần sai, lần làm gần nhất.
- Hiển thị: tổng số câu đã làm /199, tỷ lệ đúng chung, **thống kê theo từng phần** (đã làm, đúng, sai, tỷ lệ đúng – dạng thanh %), số câu sai đang cần ôn, lịch sử các lần làm đề (đề, điểm, thời gian).
- Nút "Đặt lại thống kê" (có xác nhận).
- Nếu localStorage không dùng được thì app vẫn chạy bình thường (bọc try/catch, dùng object tạm trong bộ nhớ).

### 5.10 Giao diện chung
- **Responsive**: dùng tốt trên điện thoại (≤ 480px), máy tính bảng và desktop; nút đủ lớn để bấm trên điện thoại.
- **Dark mode**: nút chuyển Sáng/Tối trên header, lưu lựa chọn vào localStorage; lần đầu theo `prefers-color-scheme`. Màu vàng của câu chưa chắc chắn và màu xanh đáp án đúng phải dễ đọc ở cả hai chế độ.
- Màu gợi ý: đúng = xanh lá, sai = đỏ, chưa chắc chắn = vàng.
- Có thể dùng phím tắt trên desktop: A/B/C/D hoặc 1/2/3/4 để chọn, mũi tên trái/phải để chuyển câu (không bắt buộc).

## 6. Gợi ý tổ chức `app.js` (ngắn gọn)
- Một object trạng thái `state` (màn hình hiện tại, danh sách câu đang làm, thứ tự phương án đã xáo, câu trả lời, chỉ số câu, đồng hồ...).
- Hàm render cho từng màn hình, dựng HTML bằng template string rồi gán `innerHTML`; dùng **event delegation** trên phần tử gốc thay vì gắn listener cho từng nút.
- Hàm dùng chung: `shuffle(arr)`, `getQuestion(id)`, `renderQuestion(...)` (gắn class `uncertain` khi `q.uncertain`), `askNotebookLM(q)`, `saveStats()`, `loadStats()`.
- Đồng hồ dùng `setInterval` 1 giây, xoá interval khi rời màn hình hoặc nộp bài.

## 7. Checklist nghiệm thu
- [ ] Double-click `index.html` mở được offline (file://), không cần server, không cần mạng (trừ khi bấm mở NotebookLM).
- [ ] Console trình duyệt **không có lỗi**; không có request `fetch` tới file JSON.
- [ ] Chỉ có `index.html`, `style.css`, `app.js` là file code; không CDN, không thư viện ngoài.
- [ ] Hiển thị đủ 199 câu; dữ liệu lấy từ `window.QUESTIONS`, `window.EXAMS`, `window.META`.
- [ ] **Ngẫu nhiên**: chọn được số câu, xáo trộn câu/phương án, hẹn giờ hoạt động, chấm đúng cả khi phương án bị xáo.
- [ ] **Học theo đề**: có 6 đề, mỗi đề 40 câu; đồng hồ đếm ngược, hết giờ tự nộp; hiện số câu đúng, điểm hệ 10 và trang xem lại.
- [ ] **Học theo phần**: có 6 phần với đúng số câu 32/27/31/24/76/9.
- [ ] **Xem toàn bộ đáp án**: đủ 199 câu, tìm kiếm hoạt động, lọc theo phần và "chỉ câu chưa chắc chắn" hoạt động, đáp án đúng tô xanh, có Căn cứ.
- [ ] 18 câu chưa chắc chắn (25, 26, 27, 30, 54, 74, 80, 115, 122, 140, 141, 142, 144, 145, 157, 160, 192, 198) **xuất hiện ở mọi chế độ**, được **tô vàng**, có nhãn "Chưa chắc chắn", hiện đáp án đã chọn và phương án thay thế.
- [ ] Nút **"Hỏi NotebookLM"** có trên mọi câu (nổi bật ở câu chưa chắc chắn); bấm thì sao chép prompt có câu hỏi + 4 phương án và mở `https://notebooklm.google.com/notebook/859e1dc0-c29c-4120-8a9b-ac90c3bf511e?authuser=1` ở tab mới; hoạt động cả khi mở bằng file://.
- [ ] **Ôn câu sai**: câu làm sai được lưu, làm lại được, có flashcard.
- [ ] **Thống kê** lưu trong localStorage, còn nguyên sau khi tải lại trang; có thống kê theo phần; đặt lại được.
- [ ] **Dark mode** chuyển được và được ghi nhớ.
- [ ] **Responsive** trên màn hình điện thoại, không bị tràn ngang.
