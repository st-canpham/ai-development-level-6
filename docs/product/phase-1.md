# Phase 1 - Lên lịch trình du lịch Việt Nam trên bản đồ

Tài liệu sản phẩm cho phase 1. Theo dõi tiến độ ở epic [#10](https://github.com/st-canpham/ai-development-level-6/issues/10); mọi issue của phase này có label `phase: 1`.

> Đây là mô tả ở mức sản phẩm. Hành vi chính thức của hệ thống nằm trong `openspec/specs/` và được viết (EARS, `PBI-<n>`) khi từng story bắt đầu. Số liệu ghi "đề xuất" sẽ được chốt trong spec.

## 1. Vấn đề

Một người lên kế hoạch du lịch hiện phải:

1. Tìm địa điểm rải rác trên TikTok, Facebook, các nhóm du lịch.
2. Ghi lại ở nhiều nơi (Notes, Messenger, Excel), không có một chỗ duy nhất.
3. Tự tra Google Maps từng cặp điểm để biết điểm nào gần điểm nào rồi sắp xếp thủ công.
4. Trong chuyến đi, không có nơi gọn gàng để đánh dấu đã đến đâu và lưu kỷ niệm.

Tổng cộng mất nhiều giờ cho một chuyến đi vài ngày, và lịch trình vẫn hay bị vòng vèo.

## 2. Giải pháp phase 1

Một web app (dùng tốt trên điện thoại) cho du lịch trong Việt Nam, gồm bốn trụ cột:

| Trụ cột               | Người dùng làm được                                                                 |
| --------------------- | ----------------------------------------------------------------------------------- |
| Lên lịch trên bản đồ  | Tìm địa điểm, xếp vào từng ngày, thấy tuyến đường, bấm một nút để sắp xếp tiện đường |
| Check-in              | Tới nơi chụp ảnh, viết cảm nghĩ, đánh dấu đã đến, xem tiến độ chuyến đi             |
| Chia sẻ               | Khoe ảnh check-in lên mạng xã hội, công khai lịch trình cho người khác sao chép     |
| Cộng đồng và khám phá | Xem lịch trình người khác, đọc review, xem nơi đang trending, nhận gợi ý hợp gu     |

### Người dùng mục tiêu

- **Người lên kế hoạch:** đi nhóm bạn, gia đình, 2-5 ngày, muốn lịch trình gọn và tiện đường.
- **Người thích chia sẻ:** check-in, khoe ảnh, đăng lịch trình đã đi.
- **Người tìm cảm hứng:** chưa biết đi đâu, muốn xem nơi đang hot và lịch trình mẫu.

### Thành phố thí điểm

Đề xuất bắt đầu với **Đà Lạt** và **Hội An** (cần chốt), mỗi nơi 50-100 địa điểm được tuyển chọn thủ công. Lý do: khi chưa có người dùng thì trending và gợi ý không có dữ liệu; danh sách tuyển chọn giải quyết bài toán "cold start" mà không phải lấy dữ liệu từ mạng xã hội (rủi ro điều khoản sử dụng).

## 3. Hành trình người dùng chính

1. Đăng nhập bằng Google, chọn sở thích (có thể bỏ qua).
2. Tạo chuyến đi "Đà Lạt 3 ngày", xem các địa điểm trending và gợi ý.
3. Tìm hoặc chọn địa điểm, thêm vào ngày 1, 2, 3.
4. Xem các điểm đánh số trên bản đồ, bấm "Sắp xếp tiện đường", xem giờ đến dự kiến.
5. Trong chuyến đi: tới mỗi điểm chụp ảnh và check-in, thanh tiến độ tăng dần.
6. Chia sẻ ảnh check-in lên Facebook/Zalo; viết review cho địa điểm.
7. Sau chuyến đi: công khai lịch trình để người khác sao chép.

## 4. Danh sách tính năng (PBI)

Mỗi PBI là một issue GitHub và sẽ là **một** OpenSpec change (tối đa 7 requirement).

### M1 - Lên lịch trình trên bản đồ (MVP lõi)

| Issue                                                                | PBI                                                | Ưu tiên | Tier  |
| -------------------------------------------------------------------- | -------------------------------------------------- | ------- | ----- |
| [#11](https://github.com/st-canpham/ai-development-level-6/issues/11) | Tìm kiếm địa điểm và ghim lên bản đồ               | P1      | Quick |
| [#12](https://github.com/st-canpham/ai-development-level-6/issues/12) | Danh mục địa điểm nội bộ, phân loại, dữ liệu seed  | P1      | Full  |
| [#13](https://github.com/st-canpham/ai-development-level-6/issues/13) | Đăng ký và đăng nhập                               | P1      | Full  |
| [#15](https://github.com/st-canpham/ai-development-level-6/issues/15) | Tạo và quản lý chuyến đi                           | P1      | Full  |
| [#16](https://github.com/st-canpham/ai-development-level-6/issues/16) | Thêm, xoá, sắp xếp điểm dừng theo ngày             | P1      | Full  |
| [#17](https://github.com/st-canpham/ai-development-level-6/issues/17) | Lịch trình trên bản đồ: tuyến, quãng đường, thời gian | P1   | Quick |
| [#18](https://github.com/st-canpham/ai-development-level-6/issues/18) | Tự động sắp xếp tuyến tiện đường nhất              | P1      | Full  |
| [#19](https://github.com/st-canpham/ai-development-level-6/issues/19) | Giờ đến dự kiến và cảnh báo ngày quá tải           | P2      | Quick |

Xong M1 là dùng được để lên lịch trình thật. Nên cho một nhóm nhỏ người dùng thử trước khi làm M3.

### M2 - Check-in và chia sẻ

| Issue                                                                | PBI                                          | Ưu tiên | Tier  |
| -------------------------------------------------------------------- | -------------------------------------------- | ------- | ----- |
| [#20](https://github.com/st-canpham/ai-development-level-6/issues/20) | Check-in bằng ảnh và cảm nghĩ                | P1      | Full  |
| [#21](https://github.com/st-canpham/ai-development-level-6/issues/21) | Tiến độ chuyến đi và dòng thời gian check-in | P2      | Quick |
| [#22](https://github.com/st-canpham/ai-development-level-6/issues/22) | Chia sẻ ảnh check-in lên mạng xã hội         | P2      | Quick |
| [#29](https://github.com/st-canpham/ai-development-level-6/issues/29) | Giao diện mobile-first và PWA                | P2      | Quick |

### M3 - Cộng đồng và khám phá

| Issue                                                                | PBI                                           | Ưu tiên | Tier  |
| -------------------------------------------------------------------- | --------------------------------------------- | ------- | ----- |
| [#14](https://github.com/st-canpham/ai-development-level-6/issues/14) | Hồ sơ cá nhân và sở thích du lịch             | P2      | Quick |
| [#23](https://github.com/st-canpham/ai-development-level-6/issues/23) | Công khai và sao chép lịch trình              | P2      | Full  |
| [#24](https://github.com/st-canpham/ai-development-level-6/issues/24) | Khám phá lịch trình cộng đồng                 | P2      | Full  |
| [#25](https://github.com/st-canpham/ai-development-level-6/issues/25) | Đánh giá và review địa điểm                   | P2      | Full  |
| [#26](https://github.com/st-canpham/ai-development-level-6/issues/26) | Báo cáo và ẩn nội dung vi phạm                | P2      | Quick |
| [#27](https://github.com/st-canpham/ai-development-level-6/issues/27) | Địa điểm trending theo thành phố              | P2      | Full  |
| [#28](https://github.com/st-canpham/ai-development-level-6/issues/28) | Gợi ý địa điểm theo sở thích                  | P2      | Full  |

## 5. Thứ tự phụ thuộc

```mermaid
flowchart LR
  s11["#11 Tìm địa điểm"] --> s12["#12 Danh mục địa điểm"]
  s13["#13 Đăng nhập"] --> s14["#14 Hồ sơ, sở thích"]
  s13 --> s15["#15 Chuyến đi"]
  s15 --> s16["#16 Điểm dừng theo ngày"]
  s12 --> s16
  s16 --> s17["#17 Tuyến trên bản đồ"]
  s16 --> s18["#18 Sắp xếp tiện đường"]
  s17 --> s19["#19 Giờ đến, cảnh báo"]
  s16 --> s20["#20 Check-in"]
  s20 --> s21["#21 Tiến độ"]
  s20 --> s22["#22 Chia sẻ check-in"]
  s17 --> s23["#23 Công khai lịch trình"]
  s23 --> s24["#24 Lịch trình cộng đồng"]
  s12 --> s25["#25 Review"]
  s20 --> s25
  s25 --> s26["#26 Kiểm duyệt"]
  s23 --> s26
  s12 --> s27["#27 Trending"]
  s20 --> s27
  s25 --> s27
  s14 --> s28["#28 Gợi ý"]
  s27 --> s28
  s29["#29 Mobile-first, PWA"]
```

Làm song song được ngay từ đầu: **#11**, **#13**, **#29** (không bị chặn). Sau đó **#17**, **#18**, **#20** cùng mở khoá khi **#16** xong.

## 6. Mô hình dữ liệu sơ bộ

Bảng thêm dần theo PBI (chi tiết trong `design.md` của từng change):

| Bảng            | PBI | Nội dung chính                                                              |
| --------------- | --- | --------------------------------------------------------------------------- |
| `place`         | #12 | Toạ độ PostGIS, thành phố, danh mục, nguồn (`goong` / `seed`), id Goong     |
| `user`          | #13 | Email, tên hiển thị, avatar, vai trò                                       |
| `user_interest` | #14 | Sở thích (danh mục), mức chi tiêu, nhịp đi                                  |
| `trip`          | #15 | Chủ sở hữu, điểm đến, ngày bắt đầu, số ngày, chế độ hiển thị               |
| `trip_stop`     | #16 | Chuyến đi, ngày, thứ tự, địa điểm, giờ dự kiến, thời gian ở lại, ghi chú    |
| `check_in`      | #20 | Điểm dừng, ảnh, cảm nghĩ, toạ độ thiết bị, đã xác minh, công khai          |
| `trip_save`     | #24 | Người dùng lưu/thích lịch trình                                            |
| `review`        | #25 | Địa điểm, người viết, số sao, nội dung, ảnh                                 |
| `report`        | #26 | Nội dung bị báo cáo, lý do, người báo cáo                                  |

Trường `category` và `source` của `place` được thiết kế sẵn để sau này thêm nhà hàng, homestay đối tác mà không phải đổi cấu trúc.

## 7. Nguyên tắc kỹ thuật áp dụng cho mọi PBI

- Quy tắc nghiệp vụ (sắp xếp tuyến, tính giờ, bán kính check-in, điểm trending, điểm gợi ý) nằm trong `packages/core`, được API thực thi; web không tự tính lại. Mobile app sau này dùng chung API.
- Mọi gọi Goong đi qua `MapProvider` ở `apps/api`; test dùng `FakeMapProvider`.
- Ảnh người dùng: xoá EXIF (vị trí GPS) trước khi lưu; upload bằng presigned URL.
- Nội dung riêng tư mặc định; người khác truy cập nội dung riêng tư nhận 404.

## 8. Rủi ro

| Rủi ro                                      | Cách giảm                                                                 |
| ------------------------------------------- | ------------------------------------------------------------------------- |
| Không có dữ liệu cho trending/gợi ý lúc đầu | Danh sách địa điểm tuyển chọn cho thành phố thí điểm (#12, #27)           |
| Quota và chi phí Goong                      | Cache autocomplete và tuyến đường; giới hạn điểm dừng mỗi ngày            |
| Nội dung xấu khi mở cộng đồng               | Kiểm duyệt (#26) làm trước khi công khai rộng                            |
| Lộ vị trí, dữ liệu cá nhân                  | Riêng tư mặc định, xoá EXIF, trang chia sẻ không lộ email/toạ độ thiết bị; tuân thủ Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân |
| GPS trên trình duyệt thiếu chính xác        | Bán kính xác minh rộng (đề xuất 300 m); ngoài bán kính vẫn lưu, chỉ không gắn nhãn |

## 9. Quyết định cần chốt

- [ ] Thành phố thí điểm và người tuyển chọn dữ liệu seed.
- [ ] Phương thức đăng nhập (Google trước; có email magic link không).
- [ ] Nơi lưu ảnh: S3 hay Cloudflare R2 (MinIO khi chạy local).
- [ ] Sắp xếp tuyến tối ưu theo thời gian hay quãng đường; có quay về điểm xuất phát; có ghim điểm giờ cố định.
- [ ] Bán kính xác minh check-in; có cho check-in bù sau chuyến đi.
- [ ] Giới hạn điểm dừng mỗi ngày theo giới hạn distance matrix của Goong.

## 10. Ngoài phase 1

- **Mobile app native:** API đã thiết kế để dùng chung.
- **Chế độ random cho người lười:** dựa trên sở thích, app chọn ngẫu nhiên điểm đến tiếp theo. Dùng lại bộ chấm điểm của #28, thêm bước bốc ngẫu nhiên. Có tiềm năng tạo trending cho sản phẩm.
- **Đối tác:** nhà hàng, homestay, đặt xe, thuê xe; quảng bá và đặt chỗ trong app (ưu tiên thấp).
- Đồng chỉnh sửa lịch trình, follow người dùng, huy hiệu và gamification, giờ mở cửa địa điểm.
