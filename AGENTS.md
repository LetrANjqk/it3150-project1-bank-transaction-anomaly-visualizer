# Project I — Web-app Phân tích & Phát hiện Giao dịch Ngân hàng Bất thường

## 1. Mục tiêu & Công nghệ
- **Đề tài:** Xây dựng Web-app minh họa phân tích và phát hiện giao dịch ngân hàng bất thường (Project I — SV: Lê Trần Mạnh Tiến, GVHD: Nguyễn Kiêm Hiếu).
- **Stack bắt buộc:**
  - **Lõi CTDL & Thuật toán:** **C++17** chuẩn STL trong `cpp/` (biên dịch sang **WebAssembly** qua **Emscripten `em++` + Embind** thành `src/wasm/algo.{js,wasm}`; test native bằng `g++` qua `scripts/test-cpp.ps1`).
  - **Giao diện web:** **HTML + CSS + JavaScript (ES Modules thuần)** kết hợp **Cytoscape.js** (chạy hoàn toàn phía client, triển khai được trên **GitHub Pages**, không thêm framework/build tool frontend nặng trừ khi người dùng yêu cầu rõ).
- **Ngôn ngữ giao tiếp:** Luôn trả lời và viết tài liệu bằng **tiếng Việt**; tên biến/hàm/commit viết tiếng Anh rõ ràng.

## 2. Quy chuẩn thiết kế & Chất lượng code
- **Tách sạch thuật toán và giao diện:** Toàn bộ CTDL (`TransactionGraph`, `ResidualGraph`) và 3 thuật toán (Thống kê/Sắp xếp, DFS chu trình đơn độ dài `k` kèm tùy chọn thời gian không giảm, Edmonds-Karp + Min-Cut) viết bằng **C++17 thuần** trong `cpp/` và bọc qua `src/wasm/engine.js` (không sửa thuật toán trực tiếp bằng JS); mô phỏng từng bước dùng cơ chế **ghi trước danh sách bước (`steps[]`)** để hỗ trợ Play/Pause/Prev/Next/Speed, không nhét `setTimeout` trực tiếp vào DFS/BFS. Khi thay đồ thị mới, nhớ gọi `dispose()` để giải phóng heap Wasm.
- **Gọn nhẹ (`ponytail`):** Không over-engineer, không kéo thư viện ngoài không cần thiết.
- **Giao diện (`ui-ux-pro-max`):** Khi thiết kế/chỉnh sửa UI, dùng skill `ui-ux-pro-max` để đảm bảo bố cục trực quan, dễ đọc đồ thị, bảng số liệu và điều khiển mô phỏng rõ ràng.
- **Xử lý trường hợp biên:** Bắt lỗi cú pháp đầu vào theo dòng, cảnh báo/bỏ qua `from == to` và `money <= 0`, chặn `S == T` và `k < 2`.

## 3. Quy trình làm việc & Giữ mạch dự án dài
- Luôn lập kế hoạch (`/plan`) theo từng lát cắt nhỏ có thể kiểm chứng trước khi sửa nhiều file.
- Sau mỗi mốc hoàn thành:
  1. Cập nhật tiến độ vào `PROGRESS.md` (đã xong gì, đang dở gì, bước kế tiếp là gì).
  2. Bổ sung quyết định kỹ thuật / edge case đáng chú ý vào bảng nhật ký cuối `docs/DEFENSE_QA.md` để chuẩn bị bảo vệ.
  3. Gợi ý commit Git gọn theo từng phần hoàn chỉnh.
- Khi hội thoại đã dài (15–20 lượt) hoặc xong một chức năng lớn, nhắc người dùng chạy `/compact` hoặc mở hội thoại mới trong Project để tiết kiệm quota.
- Tự nhớ gọi test-engineer kiểm tra mỗi khi code xong 1 chức năng: viết và chạy test kiểm chứng phần vừa làm.
- Trước khi push lên GitHub phải gọi code-reviewer review nhanh toàn bộ thay đổi. Và trong mỗi PR phải viết rõ mục tiêu đề và review change.