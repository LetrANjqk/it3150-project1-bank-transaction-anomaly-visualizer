# Bank Transaction Anomaly Visualizer

> Web-app minh họa phân tích và phát hiện giao dịch ngân hàng bất thường (**Lõi CTDL & Thuật toán bằng C++17 biên dịch sang WebAssembly** + giao diện HTML/CSS/JS thuần & Cytoscape.js, chạy hoàn toàn phía client).

![Core](https://img.shields.io/badge/Core-C%2B%2B17%20%E2%86%92%20WebAssembly-00599C)
![Stack](https://img.shields.io/badge/UI-HTML%20%7C%20CSS%20%7C%20JS%20ES%20Modules-2563eb)
![Graph](https://img.shields.io/badge/Visualization-Cytoscape.js-0f766e)
![Tests](https://img.shields.io/badge/Tests-39%20C%2B%2B%20%7C%2071%20Wasm%20passing-16a34a)

---

## Thông tin đồ án

| Mục | Nội dung |
| :--- | :--- |
| **Tên đề tài** | Xây dựng Web-app minh họa phân tích và phát hiện giao dịch ngân hàng bất thường |
| **Học phần** | IT3150 — Project I |
| **Sinh viên thực hiện** | Lê Trần Mạnh Tiến (MSSV: `202416620`) |
| **Giảng viên hướng dẫn** | Nguyễn Kiêm Hiếu |
| **Triển khai mục tiêu** | GitHub Pages (C++17 → WebAssembly + HTML/CSS/JS + Cytoscape.js, chạy 100% phía client) |

---

## Giới thiệu tổng quan

Dự án mô hình hóa mạng giao dịch ngân hàng dưới dạng **đồ thị có hướng có trọng số** (`TransactionGraph`), trong đó các giao dịch song song cùng chiều `A -> B` được gộp tổng số tiền thành một cạnh duy nhất nhưng vẫn lưu lại đầy đủ từng bản ghi gốc (`money`, `timePoint`, `timeSeconds`, `atm`).

Toàn bộ cấu trúc dữ liệu và thuật toán được viết bằng **C++17 chuẩn STL** trong `cpp/` (dễ đọc, dễ học, test native bằng `g++`), sau đó biên dịch bằng **Emscripten (`em++` + Embind)** thành `src/wasm/algo.{js,wasm}` và bọc qua `src/wasm/engine.js` để chạy trực tiếp trong trình duyệt lẫn Node.js. Hai thuật toán duyệt đồ thị (DFS và Edmonds-Karp) dùng cơ chế **ghi trước danh sách bước (`steps[]`) tự chứa** thay vì `setTimeout`, phục vụ trình phát mô phỏng **Play / Pause / Prev / Next / Speed** trực tiếp trên đồ thị.

---

## Các tính năng chính

| Tính năng | Mô tả & Độ phức tạp | Module | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Bộ phân tích & kiểm tra đầu vào** | Đọc dữ liệu theo dòng, quy đổi `HH:MM:SS` sang giây (`0..86399`), kiểm tra cú pháp chặt và phân tách lỗi / cảnh báo | `cpp/parser.{hpp,cpp}` | Hoàn thành |
| **Cấu trúc dữ liệu đồ thị** | Danh sách kề `std::unordered_map` (`O(V + E)`), gộp cạnh song song giữ giao dịch chi tiết, `ResidualGraph` cặp cạnh đối xứng qua chỉ số `rev` | `cpp/graph.{hpp,cpp}` | Hoàn thành |
| **Chức năng 1 — Thống kê & Lọc ATM** | Thống kê tổng tiền đi/đến (`O(1)`), sắp xếp đa tiêu chí (`std::sort`, `O(V log V)`), tìm kiếm, lọc theo mã ATM, tra cứu chi tiết tài khoản & cạnh gộp | `cpp/stats.{hpp,cpp}`, `src/ui/stats-panel.js` | Hoàn thành |
| **Chức năng 2 — Phát hiện chu trình (DFS)** | Tìm chu trình đơn độ dài `k` từ tài khoản xuất phát, tùy chọn ràng buộc thời gian không giảm (`t1 <= t2 <= ... <= tk`), dừng sớm / giới hạn kết quả, mô phỏng từng bước Play/Pause/Prev/Next/Speed từ `steps[]` | `cpp/cycle_dfs.{hpp,cpp}`, `src/ui/cycle-panel.js` | Hoàn thành |
| **Chức năng 3 — Luồng cực đại & Min-Cut** | Edmonds-Karp (`O(V × E²)`) dùng BFS trên đồ thị thặng dư + BFS tìm lát cắt nhỏ nhất (`u ∈ R, v ∉ R`), mô phỏng từng bước & tô sáng cạnh ngược hoàn trả luồng từ `steps[]` | `cpp/max_flow.{hpp,cpp}`, `src/ui/maxflow-panel.js` | Hoàn thành |
| **Cầu nối WebAssembly (Embind)** | Biên dịch C++17 → `algo.{js,wasm}` chạy trên cả trình duyệt lẫn Node.js, bọc API đồng bộ và giải phóng bộ nhớ qua `dispose()` | `cpp/wasm_bridge.cpp`, `src/wasm/engine.js` | Hoàn thành |
| **Giao diện web & Trực quan hóa** | Giao diện OLED Dark responsive, tích hợp Cytoscape.js (`bezier` 2 chiều, 2 layout `COSE`/`Vòng tròn`, zoom/fit, SRI, fallback offline), 3 cách nhập liệu (4 bộ mẫu 4–12 TK, dán text, biểu mẫu), chẩn đoán lỗi theo dòng & trình phát mô phỏng dùng chung | `index.html`, `styles/`, `src/ui/`, `src/app.js` | Hoàn thành |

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
├── .nojekyll
├── AGENTS.md
├── PROGRESS.md
├── README.md
├── index.html                 # Giao diện web chính (HTML5 + Cytoscape.js CDN)
├── package.json
├── styles/
│   ├── main.css               # Layout App Shell, bảng, form, responsive & A11y
│   └── tokens.css             # Design tokens (OLED Dark Mode, Fira Sans/Code)
├── docs/
│   ├── DEFENSE_QA.md
│   └── De_xuat_de_tai_Project_I_LeTranManhTien.pdf
├── cpp/                       # Lõi CTDL & 3 thuật toán bằng C++17 chuẩn STL
│   ├── types.hpp              # Struct dữ liệu & hằng số FLOAT_EPS
│   ├── parser.{hpp,cpp}       # Parser & Validator đầu vào
│   ├── graph.{hpp,cpp}        # TransactionGraph & ResidualGraph
│   ├── stats.{hpp,cpp}        # Thống kê, std::sort & lọc ATM
│   ├── cycle_dfs.{hpp,cpp}    # DFS chu trình đơn độ dài k + ghi steps[]
│   ├── max_flow.{hpp,cpp}     # Edmonds-Karp + Min-Cut + ghi steps[]
│   ├── json_writer.hpp        # Tiện ích serialize JSON tối giản
│   ├── wasm_bridge.cpp        # Cầu nối Embind xuất BankAnalyzer sang JS
│   └── tests/test_core.cpp    # Unit tests C++ native (chạy bằng g++)
├── scripts/
│   ├── test-cpp.ps1           # Biên dịch & chạy test C++ bằng g++
│   └── build-wasm.ps1         # Biên dịch C++ -> src/wasm/algo.{js,wasm}
├── src/
│   ├── app.js                 # Entrypoint khởi tạo Wasm & nối 2 panel
│   ├── data/
│   │   └── samples.js         # 4 bộ dữ liệu mẫu (chu trình, max-flow, biên, đa cụm 12 TK)
│   ├── wasm/
│   │   ├── algo.js            # Emscripten ES6 glue code (auto-generated)
│   │   ├── algo.wasm          # Bytecode WebAssembly biên dịch từ cpp/
│   │   └── engine.js          # Wrapper JS quản lý initEngine() & dispose()
│   └── ui/
│       ├── cycle-panel.js     # Giao diện Chức năng 2 (DFS chu trình đơn độ dài k)
│       ├── format.js          # Định dạng tiền tệ vi-VN & xuất dòng chuẩn
│       ├── graph-adapter.js   # Chuyển đồ thị & bước thuật toán -> Cytoscape visual
│       ├── graph-view.js      # Wrapper Cytoscape.js (layout, zoom, highlight, animation)
│       ├── input-panel.js     # 3 nguồn nhập liệu & chẩn đoán lỗi/cảnh báo theo dòng
│       ├── maxflow-panel.js   # Giao diện Chức năng 3 (Edmonds-Karp & Min-Cut)
│       ├── playback.js        # PlaybackController thuần JS (Play/Pause/Seek/Speed)
│       ├── playback-bar.js    # Thanh điều khiển & nhật ký bước dùng chung
│       ├── state.js           # AppState (rawText là single source of truth)
│       └── stats-panel.js     # KPI strip, lọc ATM, bảng tài khoản & Detail Inspector
└── tests/
    ├── cycle-dfs.test.js
    ├── graph.test.js
    ├── index.html             # Chạy unit tests trực tiếp trên trình duyệt
    ├── max-flow.test.js
    ├── parser.test.js
    ├── playback.test.js       # Unit tests PlaybackController & step visualizers (Tuần 5)
    ├── run-all.js             # Entrypoint chạy test bằng Node.js CLI
    ├── runner.js              # Test runner tối giản (zero dependency)
    ├── stats.test.js
    └── ui-helpers.test.js     # Unit tests cho multiCluster12 & UI helpers thuần
```

---

## Hướng dẫn Build, Chạy Web-app & Unit Tests

> Người mở demo trên **GitHub Pages** không cần cài C++ hay Emscripten vì file `src/wasm/algo.{js,wasm}` đã được build sẵn trong repo.

### Quy trình tự đọc, sửa & build lại lõi C++

Khi muốn tìm hiểu hoặc chỉnh sửa CTDL / thuật toán, **chỉ sửa trong `cpp/`** (không sửa thuật toán bằng JS):

| Muốn xem / sửa | File C++ |
| :--- | :--- |
| Kiểm tra cú pháp & parse dữ liệu đầu vào | `cpp/parser.cpp` |
| `TransactionGraph` & `ResidualGraph` | `cpp/graph.cpp` |
| Chức năng 1 — Thống kê, `std::sort` & lọc ATM | `cpp/stats.cpp` |
| Chức năng 2 — DFS chu trình đơn độ dài `k` | `cpp/cycle_dfs.cpp` |
| Chức năng 3 — Edmonds-Karp & Min-Cut | `cpp/max_flow.cpp` |
| Cầu nối Embind xuất hàm sang JavaScript | `cpp/wasm_bridge.cpp` |

Thứ tự thao tác chuẩn sau mỗi lần sửa code C++:
1. Sửa file tương ứng trong `cpp/`.
2. Chạy test native bằng `g++` (`scripts/test-cpp.ps1`) để bắt lỗi nhanh.
3. Build lại WebAssembly (`scripts/build-wasm.ps1`) để cập nhật `src/wasm/algo.{js,wasm}`.
4. Chạy lại test Wasm (`node tests/run-all.js` hoặc mở `tests/index.html` trên trình duyệt) và **commit kèm `src/wasm/algo.{js,wasm}`** để GitHub Pages nhận bản mới.

### 1. Chạy Unit Test C++ Native (`g++`)

```powershell
powershell -ExecutionPolicy Bypass -File scripts/test-cpp.ps1
```

Kết quả hiện tại: **39/39 passed, 0 failed**.

### 2. Build lại WebAssembly khi sửa code trong `cpp/`

Yêu cầu đã cài Emscripten SDK tại `C:\emsdk`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/build-wasm.ps1
```

### 3. Mở Web-app cục bộ

Do trình duyệt chặn import ES Modules / tải `.wasm` qua giao thức `file://`, hãy chạy một static server tại thư mục gốc dự án:

```bash
python -m http.server 8000
```

- Giao diện chính: `http://localhost:8000/index.html`
- Trang chạy kiểm thử Wasm trên trình duyệt: `http://localhost:8000/tests/index.html`

### 4. Chạy Unit Tests WebAssembly qua Node.js CLI

```bash
npm test
# hoặc
node tests/run-all.js
```

Kết quả hiện tại: **71/71 passed, 0 failed** (chạy trực tiếp trên `src/wasm/algo.wasm`).

### 5. Triển khai tĩnh trên GitHub Pages

Dự án đã được cấu hình sẵn để chạy tĩnh 100% trên GitHub Pages (toàn bộ CSS/JS/tests dùng đường dẫn tương đối, `src/wasm/algo.js` nạp `algo.wasm` qua `new URL("algo.wasm", import.meta.url)` nên tương thích cả đường dẫn con `/<repo>/`, và có sẵn tệp `.nojekyll`):

1. Mở kho lưu trữ trên GitHub → chọn tab **Settings** → mục **Pages** ở thanh bên trái.
2. Tại **Build and deployment**, chọn **Source:** `Deploy from a branch`.
3. Chọn **Branch:** `main`, thư mục **`/(root)`**, rồi nhấn **Save**.
4. Chờ 1–2 phút, truy cập link dạng `https://<username>.github.io/<repo>/` (và trang kiểm thử tại `.../tests/index.html`).

---

## Lộ trình & Tiến độ

- [x] **Tuần 1 – 2:** Parser/Validator, CTDL đồ thị (`TransactionGraph`, `ResidualGraph`), cài đặt cốt lõi 3 thuật toán (`cpp/stats.cpp`, `cpp/cycle_dfs.cpp`, `cpp/max_flow.cpp`) và bộ unit tests.
- [x] **Tuần 3 – 4:** Giao diện web OLED Dark responsive, tích hợp **Cytoscape.js**, Chức năng 1 hoàn chỉnh, 3 phương thức nhập liệu, mẫu `multiCluster12`, chuyển toàn bộ lõi sang **C++17 + WebAssembly** (39/39 test C++ & 53/53 test Wasm PASS).
- [x] **Tuần 5:** Trình phát mô phỏng từng bước (Play/Pause/Prev/Next/Speed + khung log giải thích) cho Chức năng 2 & Chức năng 3 (39/39 test C++ & 68/68 test Wasm PASS).
- [x] **Tuần 6:** Kiểm thử E2E trên trình duyệt & trường hợp biên, sửa lỗi `Illegal invocation` của timer trên trình duyệt + test hồi quy, tối ưu hiển thị nhãn trọng số & kích thước node Cytoscape.js (**39/39 C++** & **71/71 Wasm PASS**), cấu hình chạy tĩnh **GitHub Pages**, hoàn thiện `docs/DEFENSE_QA.md`.

---

## Tài liệu trong repo

- [PROGRESS.md](PROGRESS.md) — Theo dõi tiến độ chi tiết theo từng tuần.
- [docs/DEFENSE_QA.md](docs/DEFENSE_QA.md) — Sổ tay câu hỏi bảo vệ và nhật ký các quyết định kỹ thuật / edge cases.
- [docs/De_xuat_de_tai_Project_I_LeTranManhTien.pdf](docs/De_xuat_de_tai_Project_I_LeTranManhTien.pdf) — Bản đề xuất đề tài Project I.
