# Tiến độ Dự án — Project I (Bank Transaction Anomaly Visualizer)

> **Cập nhật lần cuối:** 2026-12-27  
> **Trạng thái hiện tại:** Đã hoàn thành lát cắt 1 của Tuần 1–2 (Git `main`, cấu trúc thư mục, Parser & Validator, `TransactionGraph`, `ResidualGraph`, dữ liệu mẫu và 22/22 unit tests PASS).

## Lộ trình tổng thể
- [ ] **Tuần 1 – 2:** Bộ phân tích & validate đầu vào, CTDL đồ thị (gộp cạnh + lưu chi tiết giao dịch), cài đặt cốt lõi 3 thuật toán + unit tests.
  - [x] Parser & Validator định dạng `<from_account> <to_account> <money> <time_point> <atm>` (`src/core/parser.js`)
  - [x] CTDL đồ thị gộp cạnh + giữ chi tiết giao dịch & `ResidualGraph` (`src/core/graph.js`) + bộ dữ liệu mẫu (`src/data/samples.js`) + unit tests (`tests/`, 22/22 PASS)
  - [ ] Chức năng 1: Thống kê tổng tiền đi/đến (`O(1)`), sắp xếp tài khoản (`O(V log V)`), tra cứu chi tiết & lọc ATM
  - [ ] Chức năng 2: DFS tìm chu trình đơn độ dài `k` (dừng sớm / giới hạn kết quả + tùy chọn thời gian tăng dần `t1 <= ... <= tk`) + ghi `steps[]`
  - [ ] Chức năng 3: Edmonds-Karp (`S -> T`) + BFS tìm Min-Cut + ghi `steps[]`
- [ ] **Tuần 3 – 4:** Giao diện web + tích hợp **Cytoscape.js** + Chức năng 1 & 3 phương thức nhập liệu (dán text, form, bộ mẫu 5–15 tài khoản).
- [ ] **Tuần 5:** Trình phát mô phỏng từng bước (Play/Pause/Prev/Next/Speed + khung log giải thích) cho Chức năng 2 & Chức năng 3.
- [ ] **Tuần 6:** Kiểm thử bộ test tổng hợp & trường hợp biên, triển khai **GitHub Pages**, hoàn thiện báo cáo & ôn `docs/DEFENSE_QA.md`.

## Bước tiếp theo ngay bây giờ
1. Commit lát cắt 1 lên nhánh `main` (và nối remote GitHub nếu muốn push).
2. Cài đặt cốt lõi 3 thuật toán trong `src/core/`: `stats.js` (Chức năng 1), `cycle-dfs.js` (Chức năng 2 — DFS chu trình đơn độ dài `k` kèm ràng buộc thời gian tăng dần & ghi `steps[]`), và `max-flow.js` (Chức năng 3 — Edmonds-Karp + Min-Cut & ghi `steps[]`).
