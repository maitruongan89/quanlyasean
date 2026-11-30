# TRƯỜNG TCN TỔNG HỢP ASEAN - HỆ THỐNG QUẢN LÝ THÔNG MINH (Bản chuẩn GitHub & Vercel)

Dự án đã được đóng gói chuẩn **Web + Serverless API** để đưa lên GitHub tại **[https://github.com/maitruongan89/quanlyasean](https://github.com/maitruongan89/quanlyasean)** và chạy trực tuyến trên **Vercel** hoặc **GitHub Pages**, kết nối thời gian thực với cơ sở dữ liệu **Google Sheets & Google Drive** của trường.

---

## 📁 Cấu trúc thư mục `TRIEN KHAI ONLINE`

- `index.html`: Giao diện quản trị trung tâm (Quản lý khóa học, Học viên, Báo cáo 1 XML, Sát hạch, Tốt nghiệp, Kế toán, Thống kê, In thẻ & QR).
- `student.html`: Trang tra cứu Hồ sơ Học viên (hiển thị khi quét mã QR trên thẻ học viên: `?view=student&id=<MA_HV>` hoặc `/student?id=<MA_HV>`).
- `gas-shim.js`: Cầu nối thông minh giả lập `google.script.run`, gọi trực tiếp tới Google Apps Script Web App (`doPost` / `doGet`) không bị lỗi CORS và tự động đồng bộ cấu hình API giữa các thiết bị.
- `api/rpc.js`: Vercel Serverless API hỗ trợ lưu cấu hình và proxy dự phòng.
- `vercel.json` & `package.json`: Cấu hình định tuyến chuẩn cho Vercel.
- `gas-backend/Code.gs`: Bản `Code.gs` đã tích hợp sẵn cổng **JSON RPC API (`doPost` & `doGet`)** để dùng trên Google Apps Script.

---

## 🚀 Hướng dẫn triển khai từng bước

### Bước 1: Cập nhật `Code.gs` trên Google Apps Script
1. Mở dự án Google Apps Script của trường.
2. Copy toàn bộ nội dung file `Code.gs` (ở thư mục gốc hoặc trong `gas-backend/Code.gs`) dán đè vào file `Code.gs` trên Google Apps Script rồi bấm **Lưu (Save)**.
3. Bấm **Triển khai (Deploy)** &rarr; **Quản lý các bản triển khai (Manage deployments)** &rarr; bấm biểu tượng cây bút ✏️ (Chỉnh sửa) &rarr; ở mục **Phiên bản (Version)** chọn **Phiên bản mới (New version)** &rarr; Đảm bảo quyền truy cập là **Bất kỳ ai (Anyone)** &rarr; bấm **Triển khai (Deploy)**.
4. Copy đường dẫn **URL ứng dụng web (`https://script.google.com/macros/s/.../exec`)**.

---

### Bước 2: Đưa dự án lên GitHub (`https://github.com/maitruongan89/quanlyasean`)

#### Cách A: Kéo thả trực tiếp trên trình duyệt (Nhanh nhất - Không cần cài Git)
1. Mở đường dẫn: **[https://github.com/maitruongan89/quanlyasean](https://github.com/maitruongan89/quanlyasean)**
2. Nhấn vào link **"uploading an existing file"** (hoặc nút **Add file** &rarr; **Upload files**).
3. Mở thư mục `C:\Users\ADMIN\.gemini\antigravity\scratch\QuanlyAsean\TRIEN KHAI ONLINE`, chọn tất cả các file và thư mục bên trong:
   - `index.html`
   - `student.html`
   - `gas-shim.js`
   - `vercel.json`
   - `package.json`
   - `README.md`
   - Thư mục `api`
   - Thư mục `gas-backend`
4. Kéo thả toàn bộ vào trang GitHub, chờ tải xong rồi bấm nút màu xanh **Commit changes**.

#### Cách B: Đẩy bằng lệnh Git trên máy tính (nếu máy có cài Git)
```powershell
cd "C:\Users\ADMIN\.gemini\antigravity\scratch\QuanlyAsean\TRIEN KHAI ONLINE"
git init
git add .
git commit -m "Deploy He Thong Quan Ly Truong TCN TH ASEAN"
git branch -M main
git remote add origin https://github.com/maitruongan89/quanlyasean.git
git push -u origin main
```

---

### Bước 3: Chạy Online trên Vercel (hoặc GitHub Pages)
1. Truy cập **[https://vercel.com](https://vercel.com)** (đăng nhập bằng tài khoản GitHub `maitruongan89`).
2. Nhấn **Add New...** &rarr; **Project** &rarr; chọn repository **`quanlyasean`** &rarr; nhấn **Deploy**.
3. Sau khi Deploy xong, mở đường dẫn trang web mới (ví dụ: `https://quanlyasean.vercel.app`):
   - Lần đầu tiên mở trang, hộp thoại **Kết nối Máy chủ Google Sheets & Drive** sẽ hiện ra.
   - Dán đường dẫn `https://script.google.com/macros/s/.../exec` (lấy ở Bước 1) vào và bấm **💾 LƯU & KẾT NỐI NGAY**.
   - Hệ thống sẽ tự động lưu và đồng bộ đường dẫn này cho tất cả các máy tính/điện thoại khác khi truy cập!
   - *(Mẹo: Bất kỳ lúc nào muốn đổi sang link `/exec` mới, bạn có thể bấm nút **`API`** nhỏ ở góc dưới bên trái màn hình hoặc nhấn tổ hợp phím **`Alt + Shift + G`**).*
