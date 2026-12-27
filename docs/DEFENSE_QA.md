# Sổ tay Chuẩn bị Bảo vệ Project I (Living Notes)

> **Đề tài:** Xây dựng Web-app minh họa phân tích và phát hiện giao dịch ngân hàng bất thường  
> **Nguyên tắc duy trì:** Cập nhật dần sau mỗi tuần / mỗi lần chốt thiết kế hoặc xử lý một bug/edge case khó.

---

## Phần 1. Câu hỏi về Mô hình hóa & Cấu trúc dữ liệu

### Q1. Tại sao em dùng Danh sách kề (Adjacency List) bằng Hash Map thay vì Ma trận kề (Adjacency Matrix)?
- **Ý trả lời:** Mạng giao dịch ngân hàng thực tế là **đồ thị thưa** ($E \ll V^2$). Ma trận kề tốn bộ nhớ $O(V^2)$ và mỗi lần duyệt đỉnh kề trong DFS/BFS tốn $O(V)$. Dùng Danh sách kề kết hợp Hash Map chỉ tốn $O(V + E)$ bộ nhớ, duyệt cạnh kề đúng bằng bậc ra $O(\text{deg}^+(u))$, đồng thời hỗ trợ trực tiếp mã tài khoản dạng chuỗi (`T00001`) mà không cần ép ánh xạ sang chỉ số mảng cứng.

### Q2. Tại sao khi có nhiều giao dịch cùng chiều từ A sang B em lại gộp tổng số tiền làm một cạnh? Có mất thông tin giao dịch lẻ không?
- **Ý trả lời:**
  - Về **bài toán luồng cực đại (Edmonds-Karp)**: Nhiều cạnh song song cùng chiều từ $A \to B$ với sức chứa $c_1, c_2, \dots$ hoàn toàn tương đương toán học với một cạnh gộp có sức chứa $C = \sum c_i$, đồng thời giúp đồ thị trực quan trên trình duyệt đỡ rối mắt và giảm số cạnh $E$ trong độ phức tạp $O(V \times E^2)$.
  - **Không mất thông tin chi tiết:** Mỗi cạnh gộp vẫn lưu kèm mảng danh sách các giao dịch gốc (`money`, `time_point`, `atm`) để phục vụ tra cứu chi tiết ở Chức năng 1 và kiểm tra ràng buộc thời gian tăng dần ở Chức năng 2.

### Q3. Em xử lý các trường hợp biên (Edge Cases) của dữ liệu đầu vào như thế nào?
- Giao dịch tự chuyển (`from == to`): bỏ qua khỏi đồ thị luồng/chu trình và hiện cảnh báo rõ dòng nào bị bỏ qua.
- Số tiền $\le 0$ hoặc sai định dạng dòng: validator bắt lỗi và chỉ rõ số dòng không hợp lệ thay vì làm treo ứng dụng.
- Chọn $S = T$ trong Max-Flow hoặc nhập $k < 2$: chặn ngay trên giao diện và thông báo hợp lý.

---

## Phần 2. Câu hỏi về Thuật toán & Độ phức tạp

### Q4. Trong Chức năng 1, vì sao tiền xử lý là $O(N + V \log V)$ còn truy vấn tổng tiền là $O(1)$?
- Đọc qua $N$ dòng giao dịch để cập nhật Hash Map tổng tiền đi/đến và tập tài khoản duy nhất tốn $O(N)$ (mỗi thao tác Hash Map trung bình $O(1)$).
- Sắp xếp $V$ tài khoản (theo mã tài khoản hoặc tổng tiền giảm dần để hiển thị bảng xếp hạng) tốn $O(V \log V)$.
- Sau tiền xử lý, tra cứu tổng tiền đi/đến của một tài khoản $u$ chỉ cần tra bảng băm trong $O(1)$; còn hiển thị toàn bộ danh sách giao dịch của $u$ tốn $O(k_u)$ với $k_u$ là số giao dịch của $u$.

### Q5. Trong Chức năng 2, làm sao tránh việc DFS bị lặp đỉnh hoặc đi vòng vô hạn? Và tại sao ràng buộc thời gian lại quan trọng?
- **Chống lặp đỉnh:** Dùng tập `visited` (Hash Set) đánh dấu các đỉnh đang nằm trên đường đi hiện tại; khi quay lui (backtrack) thì bỏ đánh dấu để đỉnh đó có thể tham gia nhánh khác. Khi ở độ sâu $k - 1$, chỉ kiểm tra xem đỉnh hiện tại có cạnh quay về đúng đỉnh xuất phát hay không → đảm bảo chỉ tìm **chu trình đơn độ dài đúng $k$**.
- **Ràng buộc thời gian ($t_1 \le t_2 \le \dots \le t_k$):** Trong rửa tiền thực tế, đồng tiền chỉ có thể luân chuyển từ $A \to B \to C \to A$ theo chiều thời gian tăng dần. Vì mỗi cạnh lưu danh sách giao dịch chi tiết kèm `time_point`, khi đi từ cạnh trước (có thời điểm $t_{\text{prev}}$) sang cạnh kế tiếp, DFS chỉ chọn các giao dịch có $t_{\text{next}} \ge t_{\text{prev}}$.
- **Chống bùng nổ tổ hợp:** Vì độ phức tạp là $O(d^k)$ (xấu nhất $O(V^k)$), web-app giới hạn miền $k$ hợp lý và hỗ trợ chế độ **dừng sớm** ngay khi tìm thấy chu trình đầu tiên (hoặc giới hạn số chu trình tối đa hiển thị).

### Q6. Tại sao chọn thuật toán Edmonds-Karp thay vì Ford-Fulkerson (DFS) hay Dinic?
- **So với Ford-Fulkerson dùng DFS:** Ford-Fulkerson có thể rơi vào trường hợp xấu nhất phụ thuộc giá trị trọng số $O(E \cdot f_{\max})$ (rất chậm nếu số tiền giao dịch lớn hàng triệu/tỷ). Edmonds-Karp dùng **BFS tìm đường tăng luồng ít cạnh nhất**, đảm bảo độ phức tạp đa thức chặt $O(V \times E^2)$ không phụ thuộc độ lớn số tiền.
- **So với Dinic ($O(V^2 E)$):** Với mục tiêu của đề tài là **minh họa trực quan từng bước trên đồ thị 5–15 tài khoản**, Edmonds-Karp trực quan, dễ theo dõi từng đường tăng luồng (BFS) và cạnh ngược trên mạng thặng dư hơn hẳn so với đồ thị tầng + blocking flow của Dinic.

### Q7. Cạnh ngược (backward edge) trong mạng thặng dư có ý nghĩa thực tế gì khi tính luồng?
- Cạnh ngược **không** có nghĩa là tiền chạy ngược lại trong thực tế, mà là cơ chế cho phép thuật toán **"hủy / điều phối lại"** phần luồng đã đẩy nhầm vào một nhánh chưa tối ưu ở các bước trước, để chuyển hướng dòng tiền sang nhánh tốt hơn nhằm đạt tổng lưu lượng cực đại.

### Q8. Lát cắt nhỏ nhất (Min-Cut) sau khi chạy Edmonds-Karp được tìm như thế nào và có ý nghĩa gì?
- Theo **Định lý Max-Flow Min-Cut**, tổng lưu lượng cực đại từ $S \to T$ bằng đúng tổng sức chứa của lát cắt nhỏ nhất tách $S$ khỏi $T$.
- Sau khi Edmonds-Karp kết thúc, chạy thêm **1 lần BFS từ $S$** trên mạng thặng dư (chỉ đi qua các cạnh còn sức chứa dư $> 0$) để thu tập đỉnh $R$ đi tới được từ $S$. Mọi cạnh gốc $(u, v)$ có $u \in R$ và $v \notin R$ chính là tập cạnh thuộc **Min-Cut** — biểu thị các kênh giao dịch "nút cổ chai" mà nếu phong tỏa sẽ cắt đứt hoàn toàn dòng tiền từ $S$ tới $T$.

---

## Phần 3. Câu hỏi về Kiến trúc Web-app & Trực quan hóa

### Q9. Tại sao em dùng cơ chế ghi trước danh sách bước (Event/Step Recording) thay vì `setTimeout` trực tiếp bên trong hàm DFS/BFS?
- Nếu nhét `setTimeout`/`await` trực tiếp vào trong thuật toán DFS/BFS sẽ rất khó làm nút **Prev Step (lùi bước)**, **Pause**, hoặc **tua nhanh**.
- Thay vào đó, lõi C++17 chạy thuần túy trên WebAssembly để sinh ra mảng các sự kiện/snapshot trạng thái (`steps[]`), sau đó `PlaybackController` (`src/ui/playback.js`) chỉ việc render theo chỉ số `currentStep` → code thuật toán sạch, dễ unit-test, hỗ trợ cả **First / Prev / Play / Pause / Next / Last / Speed / Thanh trượt tiến độ** và nhảy thẳng tới bước bất kỳ từ nhật ký hoặc danh sách kết quả.

### Q10. Tại sao chọn Cytoscape.js thay vì tự vẽ Canvas/SVG hay dùng D3.js?
- **Cytoscape.js** được thiết kế chuyên cho đồ thị có hướng/trọng số: hỗ trợ sẵn cạnh cong khi có 2 chiều $A \to B$ và $B \to A$ (tránh đè nhãn lên nhau), gắn nhãn trực tiếp lên cạnh (`flow/capacity`), nhiều thuật toán dàn trang (`breadthfirst`, `cose`, `circle`), zoom/pan mượt và API đổi style từng đỉnh/cạnh rất gọn cho animation thuật toán.

### Q11. Tại sao em viết lõi thuật toán bằng C++17 rồi biên dịch sang WebAssembly bằng Emscripten?
- **Lý do học thuật & dễ bảo vệ:** Toàn bộ CTDL&GT em học đều cài đặt bằng C++ STL (`std::unordered_map`, `std::unordered_set`, `std::vector`, `std::queue`, `std::sort`). Viết lõi trong `cpp/` giúp code rõ ràng, gần gũi, dễ đọc và test native độc lập bằng `g++`.
- **Vì sao cần WebAssembly (`.wasm`) & Emscripten (`em++`):** Trình duyệt không thể chạy file `.exe` vì lý do bảo mật (sandbox) và phụ thuộc HĐH. **Emscripten** dùng Clang/LLVM biên dịch C++17 sang bytecode nhị phân **WebAssembly** chạy an toàn trong *Linear Memory* cô lập của trình duyệt và vẫn triển khai tĩnh 100% trên **GitHub Pages**.
- **Cơ chế giao tiếp:** Embind xuất lớp `BankAnalyzer` và `WasmResidualGraph`. Giao diện JS chỉ gọi 1 lần qua `src/wasm/engine.js`, nhận về JSON kết quả kèm mảng `steps[]` tự chứa để vẽ lên Cytoscape.js; đồng thời chủ động gọi `dispose()` (`_analyzer.delete()`) khi thay đồ thị mới để tránh rò rỉ bộ nhớ heap C++.

---

## Phần 4. Nhật ký Quyết định & Bug thực tế trong quá trình làm *(Cập nhật dần theo tuần)*

| Ngày / Tuần | Vấn đề / Quyết định thiết kế | Cách giải quyết | Câu hỏi bảo vệ có thể phát sinh |
| :--- | :--- | :--- | :--- |
| 2026-12-27 / Tuần 1 | Quy đổi `<time_point>` sang số giây ngay khi parse và siết chặt regex số tiền thập phân | `parseTimeToSeconds()` kiểm tra chặt `HH:MM:SS` (`00:00:00`–`23:59:59`) và lưu `timeSeconds` (`0..86399`) để so sánh $t_1 \le t_2$ trong $O(1)$ ở DFS; `validateTransactionFields()` chỉ chấp nhận số thực hữu hạn hoặc chuỗi thập phân `/^[+-]?\d+(\.\d+)?$/` (chặn `true`, `[500]`, `0x10`, `1e5`). | Vì sao không so sánh trực tiếp chuỗi giờ hay dùng `Number()` trần? |
| 2026-12-27 / Tuần 1 | Biểu diễn `ResidualGraph` bằng cặp cạnh đối xứng `(edge, revIndex)` và sai số `FLOAT_EPS = 1e-9` | Mỗi cạnh gốc $(u, v)$ sinh 1 cạnh xuôi (`capacity = C`) và 1 cạnh ngược (`capacity = 0`) nối nhau qua chỉ số `rev`, giúp xử lý chính xác đồ thị có cả 2 chiều ngược nhau $A \leftrightarrow B$; dùng `FLOAT_EPS` kèm clamp khi `augment()` để tránh lỗi IEEE 754 (ví dụ `0.3 - 0.1 = 0.19999999999999998 < 0.2`). | Nếu đồ thị có cả $A \to B$ và $B \to A$ thì mạng thặng dư có bị ghi đè sức chứa không? |
| 2026-12-27 / Tuần 2 | Chiến lược chọn giao dịch trên cạnh song song khi bật ràng buộc thời gian không giảm ($t_1 \le \dots \le t_k$) trong DFS | `pickEarliestValidTx()` chọn giao dịch có `timeSeconds >= prevTimeSeconds` nhỏ nhất trên mỗi cạnh gộp $u \to v$. Vì chu trình đơn chỉ thăm mỗi đỉnh 1 lần (với $k = 2$ hai cạnh ngược chiều nhau rời nhau), chọn thời điểm sớm nhất luôn tối ưu hóa miền thời gian cho các bước sau mà không nhân bội độ phức tạp. Lưu ý trên UI cần ghi rõ nhãn $t_1 \le \dots \le t_k$, phân biệt tổng tiền cạnh gộp (`totalMoney`) với số tiền giao dịch chọn (`txMoney`), và giới hạn $k$ (kèm `maxCycles`/`maxSteps`, và dự kiến thêm `maxVisits` khi nối UI Tuần 3–4) để tránh treo trình duyệt trên đồ thị dày. | Chọn tham lam giao dịch sớm nhất trên cạnh song song có thể bỏ sót chu trình hợp lệ nào không? |
| 2026-12-27 / Tuần 2 | Cơ chế `steps[]` tự chứa (self-contained snapshot) và dùng chung `FLOAT_EPS` cho Edmonds-Karp + Min-Cut | `cycle-dfs.js` và `max-flow.js` ghi trước mảng `steps[]` chứa bản sao trạng thái (`path`, `edgeFlows`, `minCut`) kèm giải thích tiếng Việt (không dùng `setTimeout` trong thuật toán), giúp hỗ trợ Play/Pause/Prev/Next/tua bước tức thì ở Tuần 5. `max-flow.js` import `FLOAT_EPS` từ `graph.js` cho cả BFS tìm đường tăng luồng và BFS tìm tập đỉnh $R$ của Min-Cut; `augment()` chặn trường hợp `appliedDelta <= 0` khi cạnh đã bão hòa. | Làm sao đảm bảo nút Prev Step không phải chạy lại DFS/BFS, và vì sao tổng sức chứa Min-Cut luôn bằng Max-Flow? |
| 2026-12-27 / Tuần 3–4 | Single Source of Truth `rawText` và tách pure UI modules (`format.js`, `graph-adapter.js`, `state.js`) khỏi DOM/Cytoscape | Cả 3 phương thức nhập liệu (Bộ mẫu, Dán text, Biểu mẫu) đều quy về `rawText` rồi parse lại toàn bộ qua `AppState`, tránh lệch trạng thái giữa textarea, đồ thị và bảng thống kê. Các hàm định dạng, chuyển đổi phần tử Cytoscape, tính tập highlight và quản lý state đều thuần JS nên test trực tiếp trên Node.js (`tests/ui-helpers.test.js`). | Tại sao em không push thẳng giao dịch từ form vào mảng `graph.transactions`? |
| 2026-12-27 / Tuần 3–4 | Dùng `JSON.stringify([from, to])` cho ID cạnh, cạnh cong `bezier` và chuẩn hóa bảo mật/A11y/offline fallback | Tránh va chạm ID khi mã tài khoản chứa `__` (ví dụ `A__B → C` và `A → B__C`) mà không cần vòng lặp chống trùng lặp; dùng `curve-style: 'bezier'` để tách rõ cạnh 2 chiều $A \leftrightarrow B$. Toàn bộ DOM động dùng `createElement`/`textContent` (không `innerHTML`), thêm SRI SHA-384 cho CDN Cytoscape.js, fallback rõ ràng nếu offline CDN, và dùng WAI-ARIA tabs (`ArrowLeft`/`ArrowRight`/`Home`/`End`) + bảng dữ liệu thay thế cho người dùng bàn phím. | Làm sao chống XSS khi người dùng dán mã tài khoản tùy ý, và chuyện gì xảy ra nếu mã tài khoản chứa ký tự đặc biệt hoặc mất mạng lúc demo? |
| 2026-12-27 / Tuần 3–4 | Các bug thực tế phát hiện qua `test-engineer` & `code-reviewer` và cách khắc phục tận gốc | (1) `validateTransactionFields` bổ sung chặn khoảng trắng nội bộ & tiền tố `#` trong mã tài khoản/ATM để form không ghi ra dòng sai cú pháp/comment, đồng thời trả thêm `issue.field` thay vì đoán trường lỗi theo chuỗi tiếng Việt. (2) `normalizeMoneyValue` làm tròn đối xứng theo `sign * Math.round((Math.abs(value) + eps) * 100) / 100` để `-1.005` không lệch so với `+1.005`. (3) `computeHighlightState` chỉ bật `active = true` khi thực sự có node/edge/ATM khớp, tránh làm mờ toàn bộ đồ thị khi truyền ATM không tồn tại. (4) `StatsPanel` reset `detailDirectionFilter` mỗi khi đổi tài khoản hoặc đồ thị và phân nhánh render theo `meta.reason` để tránh dựng lại DOM thừa. | Nếu không có `issue.field` thì lỗi gì xảy ra khi người dùng gõ `"ATM"` vào ô số tiền? |
| 2026-12-27 / Di trú C++ Wasm | Emscripten mặc định tắt C++ exceptions nên `throw std::out_of_range` trong `ResidualGraph::augment()` làm `abort()` Wasm; và thứ tự hash `unordered_map` làm BFS Edmonds-Karp không deterministic | (1) Tách `tryAugment()` trả `bool` + `outError` (không ném exception) cho `wasm_bridge.cpp`, còn `augment()` bọc ngoài cho native C++ — vừa giữ file `.wasm` gọn (~322 KB) vừa đảm bảo JS ném `RangeError` sạch sẽ. (2) Sắp xếp `getAllEdges()` theo `(from, to)` trước khi dựng `ResidualGraph` để thứ tự đường tăng luồng giống hệt nhau trên `g++`, Emscripten Wasm và JS. (3) Gọi `prev.graph?.dispose?.()` trong `AppState` khi nạp dữ liệu mới để giải phóng bộ nhớ C++ trên heap Wasm. | Vì sao không bật `-fexceptions` mà dùng `tryAugment()`? Và nếu quên gọi `dispose()` thì chuyện gì xảy ra? |
| 2026-12-27 / Tuần 5 | Trình phát `PlaybackController` thuần JS, ánh xạ cạnh ngược `isReverse` trên đồ thị 2 chiều và lỗi thực tế khi review | (1) Tách `PlaybackController` (`src/ui/playback.js`) không phụ thuộc DOM, hỗ trợ tiêm fake timer để test chặt trên Node.js; tự động `pause()` khi tua tay hoặc chuyển tab, kẹp biên/tốc độ `[0.25, 8]`, cờ `disposed` chặn rò rỉ timer sau teardown. (2) Trong `computeMaxFlowStepVisual`, khi `e.isReverse === true`, ánh xạ về cạnh gốc **`makeEdgeId(e.to, e.from)`** (không dùng `e.from -> e.to`) để không tô nhầm cạnh đối chiều trên đồ thị $A \leftrightarrow B$; lưu `defaultLabel` trên cạnh Cytoscape để khôi phục nhãn gốc khi rời tab Max-Flow. (3) Các lỗi bắt qua `code-reviewer`: đảo thứ tự `controller.last()` trước `this.overrideCycle = cycle` để log bị cắt `maxSteps` không xóa mất chu trình vừa chọn; thêm `position: relative` cho `.step-log-list` để `offsetTop` tự cuộn nội bộ chính xác; đổi `.step-log-list` sang `<ul><li><button>` + event delegation qua `data-step-index` để giữ nguyên vai trò `button` cho screen reader và tránh tạo hàng nghìn closure. | Vì sao khi BFS đi qua cạnh ngược `B -> A` ta lại tô sáng cạnh gốc `A -> B`? Và làm sao tránh `aria-live` spam khi chạy autoplay? |
| 2026-12-27 / Tuần 6 | Lỗi `TypeError: Illegal invocation` khi bấm nút Play trên trình duyệt thật (dù unit test Node.js pass 100%) & chuẩn bị triển khai tĩnh GitHub Pages | (1) Trong `PlaybackController`, gán trực tiếp `this.setIntervalFn = setInterval` làm hàm bị tách khỏi receiver `window`/`globalThis` khi gọi `this.setIntervalFn(...)` trên trình duyệt (Node.js lại bỏ qua kiểm tra receiver này). Khắc phục bằng arrow wrapper `(fn, ms) => globalThis.setInterval(fn, ms)` và `(id) => globalThis.clearInterval(id)`, kèm unit test hồi quy kiểm tra chặt `this === globalThis`. (2) Rà soát toàn bộ HTML/CSS/JS đảm bảo 100% đường dẫn tương đối (`./styles/...`, `./src/app.js`, và `new URL("algo.wasm", import.meta.url)` trong `src/wasm/algo.js`), thêm `.nojekyll` để chạy ổn định trên subpath `https://<user>.github.io/<repo>/`. (3) Cho `.feature-tabs` tự wrap trên màn hình `<= 600px` để 3 tab không bị cắt chữ trên mobile. | Vì sao unit test trên Node.js vẫn PASS nhưng lên trình duyệt thật lại dính `Illegal invocation`? Làm sao WebAssembly nạp đúng file `.wasm` khi deploy lên subpath của GitHub Pages? |
| 2026-12-27 / Tuần 6 | Tối ưu hiển thị đồ thị Cytoscape.js: chống tràn tên tài khoản ra viền node và chống nhãn trọng số cạnh bị đè nhau / bị node che | (1) Trong `buildCytoscapeElements`, nâng dải đường kính node lên `54..74px` kết hợp `computeMinNodeSizeForLabel(id)` (tối đa `82px`) và đặt `'text-max-width'` động bằng `size - 12px` để tên tài khoản luôn nằm gọn trong lòng vòng tròn. (2) Đổi nhãn cạnh sang nằm ngang (`'text-rotation': 'none'`), nới `idealEdgeLength: 220` & `nodeRepulsion: 28000` trên COSE, tăng `control-point-step-size: 56` cho cạnh 2 chiều. (3) Bổ sung thuật toán thuần 2D `computeEdgeLabelOffsets()` chạy tự động sau layout, sau khi đổi nhãn `flow / capacity`, và sau khi người dùng kéo node (`dragfree`) để dịch lệch các nhãn giao nhau/chạm node, đồng thời nổi `z-index: 60` khi hover cạnh (`edge-hovered`). | Làm sao tránh nhãn hai cạnh cắt nhau đè lên nhau mà không làm chậm quá trình render trên trình duyệt? |

---

## Phần 5. Kịch bản Demo bảo vệ (3–5 phút) & Checklist ôn tập

### Kịch bản trình diễn mượt trên Web-app (dùng mẫu `multiCluster12`)
1. **Mở đầu & Nhập liệu (~45 giây):**
   - Chọn mẫu **`Đa cụm 12 TK (multiCluster12)`** → chỉ ra KPI (`12 TK · 16 cạnh gộp · 18 GD · 28.700 · 6 ATM`), chỉ rõ cặp cạnh cong 2 chiều (`bezier`) và cạnh gộp song song trên Cytoscape.js.
   - Chuyển nhanh sang tab **Dán text** → dán thử 1 dòng tự chuyển (`T00001 T00001 500 09:00:00 ATM01`) và 1 dòng tiền âm/sai định dạng → chỉ ra khu vực **Chẩn đoán đầu vào** phân loại rõ **Cảnh báo** vs **Lỗi theo dòng** mà không làm treo app, sau đó chọn lại mẫu sạch.
2. **Chức năng 1 — Thống kê & Lọc ATM (~45 giây):**
   - Nhấn 1 chip **ATM** (ví dụ `ATM01`) → đồ thị làm mờ phần không liên quan và hiện tóm tắt các giao dịch qua ATM đó; tắt lọc.
   - Đổi tiêu chí sắp xếp bảng tài khoản (`std::sort` trong C++ Wasm, $O(V \log V)$), click 1 tài khoản để mở **Detail Inspector** (tổng đi/đến $O(1)$, dòng tiền ròng, danh sách giao dịch chi tiết).
3. **Chức năng 2 — Chu trình DFS độ dài $k$ (~60 giây):**
   - Thử nhập `k = 1` → app chặn ngay và báo lỗi hợp lệ (`2..15`).
   - Chọn `T00001`, `k = 3`, bật ràng buộc **thời gian không giảm ($t_1 \le t_2 \le t_3$)** → chạy DFS, nhấn **Phát (Play)** và tua bằng **Prev / Next / Speed** để minh họa tiến bước (`visit`), cắt nhánh thời gian (`skip-time`), quay lui (`backtrack`) và phát hiện chu trình (`cycle-found`).
4. **Chức năng 3 — Max-Flow (Edmonds-Karp) & Min-Cut (~60 giây):**
   - Thử chọn $S = T$ → app chặn ngay.
   - Chọn `T00001 → T00012` → chạy Edmonds-Karp, trình chiếu từng bước BFS tìm đường tăng luồng ít cạnh nhất, nhãn `flow / capacity` cập nhật trực tiếp trên cạnh, và bước cuối tô sáng **tập đỉnh $R$** cùng **cạnh lát cắt nhỏ nhất (Min-Cut)** (chỉ rõ $\text{Max-Flow} = \text{Tổng Min-Cut} = 1.400$).
5. **Kết luận kiến trúc (~30 giây):**
   - Mở nhanh `tests/index.html` trên tab mới cho thấy **69/69 unit tests Wasm PASS** ngay trên trình duyệt (cùng **39/39 unit tests C++ native** qua `g++`), nhấn mạnh lõi C++17 → WebAssembly chạy tĩnh 100% phía client trên GitHub Pages.

### Checklist nắm chắc trước khi vào phòng bảo vệ
- [ ] Nắm vững độ phức tạp: Parser $O(N)$, Thống kê $O(1)$ / Sắp xếp $O(V \log V)$, DFS chu trình $O(d^k)$, Edmonds-Karp $O(V \times E^2)$, Min-Cut BFS $O(V + E)$.
- [ ] Giải thích được cấu trúc cặp cạnh đối xứng `(edge, rev)` trong `ResidualGraph` và ý nghĩa của cạnh ngược (hoàn trả / điều phối lại luồng).
- [ ] Giải thích được cơ chế ghi trước `steps[]` (tách thuần thuật toán khỏi UI) và việc gọi `dispose()` để giải phóng bộ nhớ C++ trên heap Wasm.
- [ ] Biết cách chỉ ra vị trí từng thuật toán trong `cpp/` (`parser.cpp`, `graph.cpp`, `stats.cpp`, `cycle_dfs.cpp`, `max_flow.cpp`, `wasm_bridge.cpp`).
