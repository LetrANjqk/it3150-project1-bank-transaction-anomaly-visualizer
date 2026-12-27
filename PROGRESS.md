# Tiến độ Dự án — Project I (Bank Transaction Anomaly Visualizer)

> **Cập nhật lần cuối:** 2026-12-27  
> **Trạng thái hiện tại:** Đã hoàn thành toàn bộ **Tuần 1–6** (hoàn thiện đồ án Project I) trên nền **C++17 + WebAssembly (Emscripten)**: `cpp/` (`g++`: **39/39 PASS, 0 warnings**), `src/wasm/algo.{js,wasm}` (Node.js & trình duyệt Wasm: **71/71 PASS**), giao diện web OLED Dark + Cytoscape.js với đầy đủ 3 chức năng, trình phát mô phỏng từng bước Play/Pause/Prev/Next/Speed đã kiểm thử E2E trên trình duyệt (0 lỗi Console, responsive Desktop/Tablet/Mobile), sẵn sàng triển khai tĩnh trên **GitHub Pages** và hoàn thiện sổ tay bảo vệ `docs/DEFENSE_QA.md`.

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
- [x] **Tuần 6:** Kiểm thử bộ test tổng hợp & trường hợp biên, triển khai **GitHub Pages**, hoàn thiện báo cáo & ôn `docs/DEFENSE_QA.md`.
  - [x] Kiểm thử E2E trực tiếp trên trình duyệt (`index.html` & `tests/index.html`): xác nhận 3 chức năng, trình phát Play/Pause/Prev/Next/Speed/First/Last, trường hợp biên (`from == to`, `money <= 0`, sai định dạng, `k < 2`, `S == T`), responsive (Desktop `1440×900`, Tablet `1024×768`, Mobile `390×844`), 0 lỗi Console / Network
  - [x] Khắc phục lỗi thực tế trên trình duyệt `TypeError: Illegal invocation` trong `src/ui/playback.js` (bọc `globalThis.setInterval` / `globalThis.clearInterval`) và tinh chỉnh wrap thanh tab chế độ `.feature-tabs` trên mobile (`<= 600px`)
  - [x] Bổ sung unit test hồi quy receiver `globalThis` trong `tests/playback.test.js` và test tối ưu hiển thị đồ thị trong `tests/ui-helpers.test.js` (**39/39 C++ PASS**, **71/71 Node/Wasm PASS**)
  - [x] Tối ưu trực quan hóa Cytoscape.js (`src/ui/graph-adapter.js`, `src/ui/graph-view.js`): tính kích thước node theo độ dài mã tài khoản (`54..82px`) + `text-max-width` động chống tràn viền, đổi nhãn cạnh nằm ngang (`text-rotation: 'none'`), nới khoảng cách layout & tự động tách nhãn chồng lấn 2D (`computeEdgeLabelOffsets`), nổi nhãn khi hover (`edge-hovered`)
  - [x] Kiểm tra điều kiện chạy tĩnh GitHub Pages (toàn bộ tài nguyên & `algo.wasm` dùng đường dẫn tương đối / `import.meta.url`, thêm `.nojekyll`, bổ sung hướng dẫn bật GitHub Pages trong `README.md`)
  - [x] Hoàn thiện sổ tay bảo vệ `docs/DEFENSE_QA.md` (bổ sung nhật ký Tuần 6 & kịch bản demo bảo vệ 3–5 phút)

## Trạng thái sẵn sàng bảo vệ
- Toàn bộ mã nguồn, unit tests, tài liệu và cấu hình tĩnh cho GitHub Pages đã hoàn tất và đồng bộ trên nhánh `main`.
- Chỉ cần bật GitHub Pages (Settings → Pages → Branch `main` / folder `/(root)`) là có link demo trực tuyến để đính kèm báo cáo và trình chiếu bảo vệ.
