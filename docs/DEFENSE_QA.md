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
- Thay vào đó, chạy thuật toán thuần túy (pure JS) để sinh ra mảng các sự kiện/snapshot trạng thái (`steps[]`), sau đó trình phát (Playback Controller) chỉ việc render theo chỉ số `currentStep` → code thuật toán sạch, dễ unit-test, hỗ trợ cả **Next / Prev / Play / Pause / Thanh trượt tiến độ**.

### Q10. Tại sao chọn Cytoscape.js thay vì tự vẽ Canvas/SVG hay dùng D3.js?
- **Cytoscape.js** được thiết kế chuyên cho đồ thị có hướng/trọng số: hỗ trợ sẵn cạnh cong khi có 2 chiều $A \to B$ và $B \to A$ (tránh đè nhãn lên nhau), gắn nhãn trực tiếp lên cạnh (`flow/capacity`), nhiều thuật toán dàn trang (`breadthfirst`, `cose`, `circle`), zoom/pan mượt và API đổi style từng đỉnh/cạnh rất gọn cho animation thuật toán.

---

## Phần 4. Nhật ký Quyết định & Bug thực tế trong quá trình làm *(Cập nhật dần theo tuần)*

| Ngày / Tuần | Vấn đề / Quyết định thiết kế | Cách giải quyết | Câu hỏi bảo vệ có thể phát sinh |
| :--- | :--- | :--- | :--- |
| 2026-12-27 / Tuần 1 | Quy đổi `<time_point>` sang số giây ngay khi parse và siết chặt regex số tiền thập phân | `parseTimeToSeconds()` kiểm tra chặt `HH:MM:SS` (`00:00:00`–`23:59:59`) và lưu `timeSeconds` (`0..86399`) để so sánh $t_1 \le t_2$ trong $O(1)$ ở DFS; `validateTransactionFields()` chỉ chấp nhận số thực hữu hạn hoặc chuỗi thập phân `/^[+-]?\d+(\.\d+)?$/` (chặn `true`, `[500]`, `0x10`, `1e5`). | Vì sao không so sánh trực tiếp chuỗi giờ hay dùng `Number()` trần? |
| 2026-12-27 / Tuần 1 | Biểu diễn `ResidualGraph` bằng cặp cạnh đối xứng `(edge, revIndex)` và sai số `FLOAT_EPS = 1e-9` | Mỗi cạnh gốc $(u, v)$ sinh 1 cạnh xuôi (`capacity = C`) và 1 cạnh ngược (`capacity = 0`) nối nhau qua chỉ số `rev`, giúp xử lý chính xác đồ thị có cả 2 chiều ngược nhau $A \leftrightarrow B$; dùng `FLOAT_EPS` kèm clamp khi `augment()` để tránh lỗi IEEE 754 (ví dụ `0.3 - 0.1 = 0.19999999999999998 < 0.2`). | Nếu đồ thị có cả $A \to B$ và $B \to A$ thì mạng thặng dư có bị ghi đè sức chứa không? |
| 2026-12-27 / Tuần 2 | Chiến lược chọn giao dịch trên cạnh song song khi bật ràng buộc thời gian không giảm ($t_1 \le \dots \le t_k$) trong DFS | `pickEarliestValidTx()` chọn giao dịch có `timeSeconds >= prevTimeSeconds` nhỏ nhất trên mỗi cạnh gộp $u \to v$. Vì chu trình đơn chỉ thăm mỗi đỉnh 1 lần (với $k = 2$ hai cạnh ngược chiều nhau rời nhau), chọn thời điểm sớm nhất luôn tối ưu hóa miền thời gian cho các bước sau mà không nhân bội độ phức tạp. Lưu ý trên UI cần ghi rõ nhãn $t_1 \le \dots \le t_k$, phân biệt tổng tiền cạnh gộp (`totalMoney`) với số tiền giao dịch chọn (`txMoney`), và giới hạn $k$ (kèm `maxCycles`/`maxSteps`, và dự kiến thêm `maxVisits` khi nối UI Tuần 3–4) để tránh treo trình duyệt trên đồ thị dày. | Chọn tham lam giao dịch sớm nhất trên cạnh song song có thể bỏ sót chu trình hợp lệ nào không? |
| 2026-12-27 / Tuần 2 | Cơ chế `steps[]` tự chứa (self-contained snapshot) và dùng chung `FLOAT_EPS` cho Edmonds-Karp + Min-Cut | `cycle-dfs.js` và `max-flow.js` ghi trước mảng `steps[]` chứa bản sao trạng thái (`path`, `edgeFlows`, `minCut`) kèm giải thích tiếng Việt (không dùng `setTimeout` trong thuật toán), giúp hỗ trợ Play/Pause/Prev/Next/tua bước tức thì ở Tuần 5. `max-flow.js` import `FLOAT_EPS` từ `graph.js` cho cả BFS tìm đường tăng luồng và BFS tìm tập đỉnh $R$ của Min-Cut; `augment()` chặn trường hợp `appliedDelta <= 0` khi cạnh đã bão hòa. | Làm sao đảm bảo nút Prev Step không phải chạy lại DFS/BFS, và vì sao tổng sức chứa Min-Cut luôn bằng Max-Flow? |
