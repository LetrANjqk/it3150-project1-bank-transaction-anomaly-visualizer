# Bank Transaction Anomaly Visualizer

> Web-app minh họa phân tích và phát hiện giao dịch ngân hàng bất thường (chạy hoàn toàn phía client, không framework, không build tool).

![Stack](https://img.shields.io/badge/Stack-HTML%20%7C%20CSS%20%7C%20JS%20ES%20Modules-2563eb)
![Graph](https://img.shields.io/badge/Visualization-Cytoscape.js-0f766e)
![Dependencies](https://img.shields.io/badge/Dependencies-Zero-16a34a)
![Tests](https://img.shields.io/badge/Tests-38%2F38%20passing-16a34a)

---

## Thông tin đồ án

| Mục | Nội dung |
| :--- | :--- |
| **Tên đề tài** | Xây dựng Web-app minh họa phân tích và phát hiện giao dịch ngân hàng bất thường |
| **Học phần** | IT3150 — Project I |
| **Sinh viên thực hiện** | Lê Trần Mạnh Tiến (MSSV: `202416620`) |
| **Giảng viên hướng dẫn** | Nguyễn Kiêm Hiếu |
| **Triển khai mục tiêu** | GitHub Pages (thuần HTML + CSS + JavaScript + Cytoscape.js) |

---

## Giới thiệu tổng quan

Dự án mô hình hóa mạng giao dịch ngân hàng dưới dạng **đồ thị có hướng có trọng số** (`TransactionGraph`), trong đó các giao dịch song song cùng chiều `A -> B` được gộp tổng số tiền thành một cạnh duy nhất nhưng vẫn lưu lại đầy đủ từng bản ghi gốc (`money`, `timePoint`, `timeSeconds`, `atm`).

Toàn bộ cấu trúc dữ liệu và thuật toán trong `src/core/` được **tách sạch khỏi giao diện**, viết bằng ES Modules thuần để chạy đồng nhất trên cả Node.js CLI lẫn trình duyệt. Hai thuật toán duyệt đồ thị (DFS và Edmonds-Karp) dùng cơ chế **ghi trước danh sách bước (`steps[]`) tự chứa** thay vì `setTimeout`, sẵn sàng cho trình phát mô phỏng **Play / Pause / Prev / Next / Speed** ở các tuần kế tiếp.

---

## Các tính năng chính

| Tính năng | Mô tả & Độ phức tạp | Module | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Bộ phân tích & kiểm tra đầu vào** | Đọc dữ liệu theo dòng, quy đổi `HH:MM:SS` sang giây (`0..86399`), kiểm tra cú pháp chặt và phân tách lỗi / cảnh báo | `src/core/parser.js` | Hoàn thành |
| **Cấu trúc dữ liệu đồ thị** | Danh sách kề dạng `Map` (`O(V + E)`), gộp cạnh song song giữ giao dịch chi tiết, `ResidualGraph` cặp cạnh đối xứng qua chỉ số `rev` | `src/core/graph.js` | Hoàn thành |
| **Chức năng 1 — Thống kê & Lọc ATM** | Thống kê tổng tiền đi/đến (`O(1)`), sắp xếp đa tiêu chí (`O(V log V)`), tra cứu chi tiết tài khoản (`O(k_u)`) & lọc theo mã ATM | `src/core/stats.js` | Hoàn thành lõi |
| **Chức năng 2 — Phát hiện chu trình (DFS)** | Tìm chu trình đơn độ dài `k` từ tài khoản xuất phát, tùy chọn ràng buộc thời gian không giảm (`t1 <= t2 <= ... <= tk`), dừng sớm / giới hạn kết quả, ghi trước `steps[]` | `src/core/cycle-dfs.js` | Hoàn thành lõi |
| **Chức năng 3 — Luồng cực đại & Min-Cut** | Edmonds-Karp (`O(V × E²)`) dùng BFS trên đồ thị thặng dư + BFS tìm lát cắt nhỏ nhất (`u ∈ R, v ∉ R`), ghi trước `steps[]` | `src/core/max-flow.js` | Hoàn thành lõi |
| **Giao diện web & Trực quan hóa** | Tích hợp Cytoscape.js, 3 cách nhập dữ liệu (dán text, form, bộ mẫu 5–15 tài khoản), trình phát mô phỏng từng bước | *Đang phát triển* | Tuần 3–5 |

---

## Định dạng dữ liệu đầu vào & Xử lý trường hợp biên

Mỗi dòng giao dịch gồm đúng 5 trường cách nhau bởi khoảng trắng:

```text
<from_account> <to_account> <money> <time_point> <atm>
```

Ví dụ (trích từ `src/data/samples.js`):

```text
# Chu trình 3 đỉnh theo thời gian không giảm + gộp cạnh
T00001 T00002 1500 08:15:00 ATM01
T00001 T00002 500 08:18:00 ATM02
T00002 T00003 1800 08:25:30 ATM02
T00003 T00001 1600 08:40:10 ATM01
```

Quy tắc kiểm tra hợp lệ:
- Dòng trống và dòng bắt đầu bằng `#` được bỏ qua (giữ nguyên số dòng gốc khi báo lỗi).
- `from == to` (tự chuyển) và `money <= 0`: **bỏ qua khỏi đồ thị kèm cảnh báo** (`warnings[]`).
- Sai số lượng trường, số tiền không đúng định dạng thập phân, thiếu mã tài khoản/ATM, hoặc `time_point` ngoài khoảng `00:00:00`–`23:59:59`: **báo lỗi rõ theo dòng** (`errors[]`).
- Ở tầng thuật toán: chặn **`k < 2`** (hoặc không phải số nguyên) trong DFS và chặn **`S == T`** trong Edmonds-Karp.

---

## Cấu trúc thư mục

```text
.
├── .gitignore
├── AGENTS.md
├── PROGRESS.md
├── README.md
├── package.json
├── docs/
│   ├── DEFENSE_QA.md
│   └── De_xuat_de_tai_Project_I_LeTranManhTien.pdf
├── src/
│   ├── core/
│   │   ├── cycle-dfs.js      # DFS chu trình đơn độ dài k + ghi steps[]
│   │   ├── graph.js          # TransactionGraph & ResidualGraph
│   │   ├── max-flow.js       # Edmonds-Karp + Min-Cut + ghi steps[]
│   │   ├── parser.js         # Parser & Validator đầu vào
│   │   └── stats.js          # Thống kê, sắp xếp & lọc ATM
│   └── data/
│       └── samples.js        # 3 bộ dữ liệu mẫu (chu trình, max-flow, biên)
└── tests/
    ├── cycle-dfs.test.js
    ├── graph.test.js
    ├── index.html            # Chạy unit tests trực tiếp trên trình duyệt
    ├── max-flow.test.js
    ├── parser.test.js
    ├── run-all.js            # Entrypoint chạy test bằng Node.js CLI
    ├── runner.js             # Test runner tối giản (zero dependency)
    └── stats.test.js
```

---

## Hướng dẫn chạy Unit Tests

Dự án **không có dependency ngoài** (`node_modules` không cần thiết).

### 1. Chạy qua Node.js CLI

Yêu cầu Node.js có hỗ trợ ES Modules (ví dụ Node.js LTS):

```bash
npm test
# hoặc
node tests/run-all.js
```

Kết quả hiện tại: **38/38 passed, 0 failed**.

### 2. Chạy trực tiếp trên trình duyệt

Do trình duyệt chặn import ES Modules qua giao thức `file://`, hãy mở một static server tại thư mục gốc dự án:

```bash
python -m http.server 8000
```

Sau đó truy cập `http://localhost:8000/tests/index.html` để xem báo cáo kiểm thử.

---

## Lộ trình & Tiến độ

- [x] **Tuần 1 – 2:** Parser/Validator, CTDL đồ thị (`TransactionGraph`, `ResidualGraph`), cài đặt cốt lõi 3 thuật toán (`stats.js`, `cycle-dfs.js`, `max-flow.js`) và bộ unit tests (38/38 PASS).
- [ ] **Tuần 3 – 4:** Giao diện web + tích hợp **Cytoscape.js** + Chức năng 1 & 3 phương thức nhập liệu.
- [ ] **Tuần 5:** Trình phát mô phỏng từng bước (Play/Pause/Prev/Next/Speed + khung log giải thích) cho Chức năng 2 & Chức năng 3.
- [ ] **Tuần 6:** Kiểm thử tổng hợp & trường hợp biên, triển khai **GitHub Pages**, hoàn thiện báo cáo & chuẩn bị bảo vệ.

---

## Tài liệu trong repo

- [PROGRESS.md](PROGRESS.md) — Theo dõi tiến độ chi tiết theo từng tuần.
- [docs/DEFENSE_QA.md](docs/DEFENSE_QA.md) — Sổ tay câu hỏi bảo vệ và nhật ký các quyết định kỹ thuật / edge cases.
- [docs/De_xuat_de_tai_Project_I_LeTranManhTien.pdf](docs/De_xuat_de_tai_Project_I_LeTranManhTien.pdf) — Bản đề xuất đề tài Project I.
