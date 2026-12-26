# Tiến độ Dự án — Project I (Bank Transaction Anomaly Visualizer)

> **Cập nhật lần cuối:** 2026-12-27  
> **Trạng thái hiện tại:** Đã hoàn thành toàn bộ **Tuần 1–4** (Parser/Validator, CTDL đồ thị & 3 thuật toán cốt lõi, giao diện web OLED Dark theo `ui-ux-pro-max`, tích hợp Cytoscape.js, 3 phương thức nhập liệu, Chức năng 1 đầy đủ, mẫu `multiCluster12`, và **53/53 unit tests PASS**).

## Lộ trình tổng thể
- [x] **Tuần 1 – 2:** Bộ phân tích & validate đầu vào, CTDL đồ thị (gộp cạnh + lưu chi tiết giao dịch), cài đặt cốt lõi 3 thuật toán + unit tests.
  - [x] Parser & Validator định dạng `<from_account> <to_account> <money> <time_point> <atm>` (`src/core/parser.js`)
  - [x] CTDL đồ thị gộp cạnh + giữ chi tiết giao dịch & `ResidualGraph` (`src/core/graph.js`) + bộ dữ liệu mẫu (`src/data/samples.js`) + unit tests (`tests/`)
  - [x] Chức năng 1: Thống kê tổng tiền đi/đến (`O(1)`), sắp xếp tài khoản (`O(V log V)`), tra cứu chi tiết & lọc ATM (`src/core/stats.js`)
  - [x] Chức năng 2: DFS tìm chu trình đơn độ dài `k` (dừng sớm / giới hạn kết quả + tùy chọn thời gian không giảm `t1 <= ... <= tk`) + ghi `steps[]` (`src/core/cycle-dfs.js`)
  - [x] Chức năng 3: Edmonds-Karp (`S -> T`) + BFS tìm Min-Cut + ghi `steps[]` (`src/core/max-flow.js`)
- [x] **Tuần 3 – 4:** Giao diện web + tích hợp **Cytoscape.js** + Chức năng 1 & 3 phương thức nhập liệu (dán text, form, bộ mẫu 5–15 tài khoản).
  - [x] Bổ sung mẫu `multiCluster12` (12 tài khoản, 18 GD, 6 ATM, chu trình 3 & 4 theo thời gian tăng dần, cạnh song song & 2 chiều)
  - [x] Tách module logic UI thuần (`src/ui/format.js`, `src/ui/graph-adapter.js`, `src/ui/state.js`) + unit tests (`tests/ui-helpers.test.js`)
  - [x] Giao diện OLED Dark Mode responsive (`styles/tokens.css`, `styles/main.css`, `index.html`) theo `ui-ux-pro-max`, kèm SRI cho Cytoscape.js CDN và hỗ trợ bàn phím WAI-ARIA
  - [x] Tích hợp Cytoscape.js (`src/ui/graph-view.js`): cạnh cong `bezier` hai chiều, layout `cose`/`circle`/`breadthfirst`/`grid`, zoom/fit, highlight và fallback offline
  - [x] 3 phương thức nhập liệu & chẩn đoán lỗi/cảnh báo theo dòng có nhảy tới dòng (`src/ui/input-panel.js`)
  - [x] Chức năng 1 hoàn chỉnh (`src/ui/stats-panel.js`): KPI strip, lọc ATM (dropdown/chip/tóm tắt GD), bảng xếp hạng tìm kiếm & sắp xếp đa tiêu chí, Detail Inspector cho cả Tài khoản & Cạnh gộp
  - [x] Đã rà soát với `test-engineer` & `code-reviewer`, khắc phục toàn bộ lỗi phát hiện và kiểm chứng cả Node.js CLI lẫn trình duyệt (desktop & mobile)
- [ ] **Tuần 5:** Trình phát mô phỏng từng bước (Play/Pause/Prev/Next/Speed + khung log giải thích) cho Chức năng 2 & Chức năng 3.
- [ ] **Tuần 6:** Kiểm thử bộ test tổng hợp & trường hợp biên, triển khai **GitHub Pages**, hoàn thiện báo cáo & ôn `docs/DEFENSE_QA.md`.

## Bước tiếp theo ngay bây giờ
1. Bắt đầu **Tuần 5**: xây dựng `PlaybackController` và giao diện mô phỏng từng bước (Play / Pause / Prev / Next / Speed + khung log giải thích) cho **Chức năng 2 (DFS chu trình đơn độ dài `k`)** và **Chức năng 3 (Edmonds-Karp & Min-Cut)** dựa trên `steps[]` đã sẵn có trong `src/core/`.
