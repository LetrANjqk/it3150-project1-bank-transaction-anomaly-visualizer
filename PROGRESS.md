# Tiến độ Dự án — Project I (Bank Transaction Anomaly Visualizer)

> **Cập nhật lần cuối:** 2026-12-27  
> **Trạng thái hiện tại:** Đã hoàn thành toàn bộ **Tuần 1–2** (Parser & Validator, `TransactionGraph`, `ResidualGraph`, 3 thuật toán cốt lõi `stats.js`, `cycle-dfs.js`, `max-flow.js`, dữ liệu mẫu và unit tests PASS).

## Lộ trình tổng thể
- [x] **Tuần 1 – 2:** Bộ phân tích & validate đầu vào, CTDL đồ thị (gộp cạnh + lưu chi tiết giao dịch), cài đặt cốt lõi 3 thuật toán + unit tests.
  - [x] Parser & Validator định dạng `<from_account> <to_account> <money> <time_point> <atm>` (`src/core/parser.js`)
  - [x] CTDL đồ thị gộp cạnh + giữ chi tiết giao dịch & `ResidualGraph` (`src/core/graph.js`) + bộ dữ liệu mẫu (`src/data/samples.js`) + unit tests (`tests/`)
  - [x] Chức năng 1: Thống kê tổng tiền đi/đến (`O(1)`), sắp xếp tài khoản (`O(V log V)`), tra cứu chi tiết & lọc ATM (`src/core/stats.js`)
  - [x] Chức năng 2: DFS tìm chu trình đơn độ dài `k` (dừng sớm / giới hạn kết quả + tùy chọn thời gian không giảm `t1 <= ... <= tk`) + ghi `steps[]` (`src/core/cycle-dfs.js`)
  - [x] Chức năng 3: Edmonds-Karp (`S -> T`) + BFS tìm Min-Cut + ghi `steps[]` (`src/core/max-flow.js`)
- [ ] **Tuần 3 – 4:** Giao diện web + tích hợp **Cytoscape.js** + Chức năng 1 & 3 phương thức nhập liệu (dán text, form, bộ mẫu 5–15 tài khoản).
- [ ] **Tuần 5:** Trình phát mô phỏng từng bước (Play/Pause/Prev/Next/Speed + khung log giải thích) cho Chức năng 2 & Chức năng 3.
- [ ] **Tuần 6:** Kiểm thử bộ test tổng hợp & trường hợp biên, triển khai **GitHub Pages**, hoàn thiện báo cáo & ôn `docs/DEFENSE_QA.md`.

## Bước tiếp theo ngay bây giờ
1. Commit Lát cắt 2 (3 thuật toán cốt lõi + unit tests) lên nhánh `main`.
2. Bắt đầu **Tuần 3–4**: thiết kế giao diện web (`index.html`, `styles/`, `src/ui/` theo skill `ui-ux-pro-max`), tích hợp Cytoscape.js, 3 phương thức nhập liệu và Chức năng 1.
