# Tiến độ Dự án — Project I (Bank Transaction Anomaly Visualizer)

> **Cập nhật lần cuối:** 2026-12-27  
> **Trạng thái hiện tại:** Đã hoàn thành toàn bộ **Tuần 1–5** trên nền **C++17 + WebAssembly (Emscripten)**: `cpp/` (`g++`: **39/39 PASS, 0 warnings**), `src/wasm/algo.{js,wasm}` (Node.js & trình duyệt Wasm: **68/68 PASS**), giao diện web OLED Dark + Cytoscape.js với đầy đủ 3 chức năng và trình phát mô phỏng từng bước Play/Pause/Prev/Next/Speed, toàn bộ ghi chú source code JS/CSS/HTML/tests đã chuẩn hóa sang tiếng Việt có dấu.

## Lộ trình tổng thể
- [x] **Tuần 1 – 2:** Bộ phân tích & validate đầu vào, CTDL đồ thị (gộp cạnh + lưu chi tiết giao dịch), cài đặt cốt lõi 3 thuật toán + unit tests.
  - [x] Parser & Validator định dạng `<from_account> <to_account> <money> <time_point> <atm>` (`cpp/parser.{hpp,cpp}`)
  - [x] CTDL đồ thị gộp cạnh + giữ chi tiết giao dịch & `ResidualGraph` (`cpp/graph.{hpp,cpp}`) + bộ dữ liệu mẫu (`src/data/samples.js`)
  - [x] Chức năng 1: Thống kê tổng tiền đi/đến (`O(1)`), sắp xếp tài khoản (`std::sort`, `O(V log V)`), tra cứu chi tiết & lọc ATM (`cpp/stats.{hpp,cpp}`)
  - [x] Chức năng 2: DFS tìm chu trình đơn độ dài `k` (dừng sớm / giới hạn kết quả + tùy chọn thời gian không giảm `t1 <= ... <= tk`) + ghi `steps[]` (`cpp/cycle_dfs.{hpp,cpp}`)
  - [x] Chức năng 3: Edmonds-Karp (`S -> T`) + BFS tìm Min-Cut + ghi `steps[]` (`cpp/max_flow.{hpp,cpp}`)
- [x] **Tuần 3 – 4:** Giao diện web + tích hợp **Cytoscape.js** + Chức năng 1 & 3 phương thức nhập liệu + **Chuyển lõi sang C++17 + WebAssembly**.
  - [x] Bổ sung mẫu `multiCluster12` (12 tài khoản, 18 GD, 6 ATM, chu trình 3 & 4 theo thời gian tăng dần, cạnh song song & 2 chiều)
  - [x] Tách module logic UI thuần (`src/ui/format.js`, `src/ui/graph-adapter.js`, `src/ui/state.js`) + unit tests (`tests/ui-helpers.test.js`)
  - [x] Giao diện OLED Dark Mode responsive (`styles/tokens.css`, `styles/main.css`, `index.html`) theo `ui-ux-pro-max`, kèm SRI cho Cytoscape.js CDN và hỗ trợ bàn phím WAI-ARIA
  - [x] Tích hợp Cytoscape.js (`src/ui/graph-view.js`): cạnh cong `bezier` hai chiều, layout `cose`/`circle`/`breadthfirst`/`grid`, zoom/fit, highlight và fallback offline
  - [x] 3 phương thức nhập liệu & chẩn đoán lỗi/cảnh báo theo dòng có nhảy tới dòng (`src/ui/input-panel.js`)
  - [x] Chức năng 1 hoàn chỉnh (`src/ui/stats-panel.js`): KPI strip, lọc ATM (dropdown/chip/tóm tắt GD), bảng xếp hạng tìm kiếm & sắp xếp đa tiêu chí, Detail Inspector cho cả Tài khoản & Cạnh gộp
  - [x] Cài đặt Emscripten SDK tại `C:\emsdk` (`em++ 7.0.5`), tạo `cpp/wasm_bridge.cpp`, `cpp/json_writer.hpp`, `src/wasm/engine.js`, `scripts/test-cpp.ps1`, `scripts/build-wasm.ps1`
  - [x] Xóa 5 file JS lõi cũ trong `src/core/` và đồng bộ file đề xuất `docs/De_xuat_de_tai_Project_I_LeTranManhTien.pdf`
- [x] **Tuần 5:** Trình phát mô phỏng từng bước (Play/Pause/Prev/Next/Speed + khung log giải thích) cho Chức năng 2 & Chức năng 3 (đọc trực tiếp `steps[]` từ C++ WebAssembly).
  - [x] `src/ui/playback.js`: `PlaybackController` thuần JS (hỗ trợ tiêm fake timer để test Node.js, kẹp biên & tốc độ `[0.25, 8]`, auto-stop ở cuối, tự tua về đầu khi phát lại, auto-pause khi tua tay, cờ `disposed` chống rò rỉ timer)
  - [x] `src/ui/playback-bar.js`: thanh điều khiển dùng chung (First/Prev/Play-Pause/Next/Last, slider tiến độ, tốc độ `0.5×`–`4×`, hộp giải thích bước hiện tại `aria-live` tắt khi autoplay, nhật ký `<ul><li><button>` có event delegation và tự cuộn nội bộ)
  - [x] `src/ui/graph-adapter.js` & `src/ui/graph-view.js`: `computeCycleStepVisual`, `computeMaxFlowStepVisual` (ánh xạ đúng cạnh ngược `isReverse` về cạnh gốc `e.to -> e.from`, nhãn động `flow / capacity`, khôi phục `defaultLabel`), bộ style nét đứt/chấm/màu tương phản cao cho DFS & Edmonds-Karp/Min-Cut
  - [x] `src/ui/cycle-panel.js` & `src/ui/maxflow-panel.js`: kết nối đầy đủ form, validate (`k` trong `2..15`, `S != T`), danh sách chu trình / đường tăng luồng (nhấn nhảy thẳng tới bước tương ứng, hỗ trợ `overrideCycle` khi log bị cắt `maxSteps`), hộp tập đỉnh & cạnh **Min-Cut**, nút đảo chiều `S ↔ T`
  - [x] `index.html`, `styles/tokens.css`, `styles/main.css`, `src/app.js`: bỏ badge "Tuần 5", legend động theo tab, tạm dừng mô phỏng khi chuyển tab, chuẩn hóa ghi chú tiếng Việt có dấu toàn bộ JS/CSS/HTML/tests
  - [x] `tests/playback.test.js` (15 test mới, tổng **68/68 Wasm PASS**, **39/39 C++ PASS**) + rà soát qua `test-engineer` & `code-reviewer`
- [ ] **Tuần 6:** Kiểm thử bộ test tổng hợp & trường hợp biên, triển khai **GitHub Pages**, hoàn thiện báo cáo & ôn `docs/DEFENSE_QA.md`.

## Bước tiếp theo ngay bây giờ
1. Bắt đầu **Tuần 6**: kiểm thử end-to-end trên trình duyệt (kể cả trang GitHub Pages sau khi bật Pages), bổ sung kiểm thử tổng hợp trường hợp biên nếu cần, hoàn thiện báo cáo Project I và ôn luyện `docs/DEFENSE_QA.md`.
