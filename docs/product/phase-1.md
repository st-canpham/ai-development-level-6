# Phase 1 - MVP lên lịch trình du lịch Việt Nam trên bản đồ

Tài liệu sản phẩm cho phase 1. Theo dõi tiến độ ở epic [#10](https://github.com/st-canpham/ai-development-level-6/issues/10); mọi issue của phase này có label `phase: 1`. Phase 2 ở epic [#31](https://github.com/st-canpham/ai-development-level-6/issues/31) (label `phase: 2`).

> Đây là mô tả ở mức sản phẩm. Hành vi chính thức của hệ thống nằm trong `openspec/specs/` và được viết (EARS, `REQ-<issue>-<n>`) khi từng PBI bắt đầu. Số liệu ghi "đề xuất" sẽ được chốt trong spec.

## 1. Vấn đề

Một người lên kế hoạch du lịch hiện phải:

1. Tìm địa điểm rải rác trên TikTok, Facebook, các nhóm du lịch.
2. Ghi lại ở nhiều nơi (Notes, Messenger, mục lưu video), không có một chỗ duy nhất.
3. Tự tra Google Maps từng cặp điểm để biết điểm nào gần điểm nào rồi sắp xếp thủ công.

Công cụ hiện có như Wanderlog giải quyết một phần nhưng khó dùng: danh sách địa điểm và lịch theo ngày tách rời (phải xếp lại từng địa điểm), bắt buộc chọn ngày, quá nhiều tính năng trên một trang, thiết kế cho máy tính và tiếng Anh.

## 2. Định vị

**Lên lịch du lịch Việt Nam nhanh hơn, ít bước hơn.** Hai điểm khác biệt:

- **"Xếp lịch giúp tôi":** gom địa điểm vào một danh sách, bấm một nút để app tự chia vào các ngày theo cụm gần nhau và sắp tuyến tiện đường cho từng ngày.
- **Dán link TikTok/YouTube/Facebook:** app nhận ra địa điểm trong video và thêm vào chuyến đi, biến những gì người dùng đã xem thành lịch trình.

Học từ Wanderlog cách giải quyết vấn đề (bản đồ luôn cạnh danh sách, gợi ý ngay chỗ đang thêm, thẻ địa điểm giàu thông tin, dùng thử không cần đăng ký), không sao chép giao diện hay nội dung.

## 3. Luồng chính

```
Mở app (không cần đăng ký) → tạo "Đà Lạt 3 ngày"
→ thêm địa điểm: tìm kiếm / dán link TikTok / gợi ý theo sở thích / bộ sưu tập biên tập
→ khu "Chưa xếp" → bấm "Xếp lịch giúp tôi"
→ lịch 3 ngày trên bản đồ: tuyến đường, thời gian từng chặng, giờ đến dự kiến
→ gửi link lịch trình cho bạn bè qua Zalo / Messenger
```

Người dùng mục tiêu: nhóm bạn, cặp đôi, gia đình đi 2-5 ngày trong nước, quen lưu video TikTok để lên kế hoạch, dùng điện thoại là chính.

Phạm vi MVP: **một thành phố thí điểm** (cần chốt), thiết kế cho điện thoại trước.

## 4. Tính năng phase 1

### M1 - Lên lịch được

| Issue                                                                | Tính năng                                                   | Tier  |
| -------------------------------------------------------------------- | ----------------------------------------------------------- | ----- |
| [#13](https://github.com/st-canpham/ai-development-level-6/issues/13) | Dùng thử không cần đăng ký, đăng nhập Google để lưu        | Full  |
| [#29](https://github.com/st-canpham/ai-development-level-6/issues/29) | Giao diện mobile-first, cài như app (PWA)                   | Quick |
| [#41](https://github.com/st-canpham/ai-development-level-6/issues/41) | Chuyển bản đồ web sang VietMap, mở ở vị trí người dùng      | Full  |
| [#11](https://github.com/st-canpham/ai-development-level-6/issues/11) | Tìm kiếm địa điểm trên bản đồ (VietMap)                     | Full  |
| [#15](https://github.com/st-canpham/ai-development-level-6/issues/15) | Tạo chuyến đi: điểm đến + số ngày (ngày cụ thể tuỳ chọn)    | Full  |
| [#16](https://github.com/st-canpham/ai-development-level-6/issues/16) | Một danh sách chia theo ngày: khu "Chưa xếp", kéo thả       | Full  |
| [#17](https://github.com/st-canpham/ai-development-level-6/issues/17) | Bản đồ lịch trình: marker đánh số, tuyến, thời gian từng chặng | Quick |
| [#18](https://github.com/st-canpham/ai-development-level-6/issues/18) | Sắp xếp tuyến tiện đường trong một ngày                     | Full  |
| [#32](https://github.com/st-canpham/ai-development-level-6/issues/32) | "Xếp lịch giúp tôi": tự chia địa điểm vào các ngày          | Full  |

### M2 - Có nội dung và gợi ý

| Issue                                                                | Tính năng                                                        | Tier  |
| -------------------------------------------------------------------- | ---------------------------------------------------------------- | ----- |
| [#33](https://github.com/st-canpham/ai-development-level-6/issues/33) | Thẻ chi tiết địa điểm: đánh giá của người dùng, thẻ biên tập, số lịch trình | Quick |
| [#25](https://github.com/st-canpham/ai-development-level-6/issues/25) | Đánh giá và review địa điểm do người dùng viết                   | Full  |
| [#12](https://github.com/st-canpham/ai-development-level-6/issues/12) | Nhập dữ liệu địa điểm mở, chống trùng, ánh xạ danh mục           | Full  |
| [#34](https://github.com/st-canpham/ai-development-level-6/issues/34) | Bộ sưu tập biên tập và thẻ đặc điểm                              | Full  |
| [#35](https://github.com/st-canpham/ai-development-level-6/issues/35) | Nhập địa điểm từ link TikTok, YouTube, Facebook (AI)              | Full  |
| [#14](https://github.com/st-canpham/ai-development-level-6/issues/14) | Sở thích du lịch: onboarding + học từ hành vi                    | Quick |
| [#28](https://github.com/st-canpham/ai-development-level-6/issues/28) | Gợi ý địa điểm theo sở thích, kèm lý do                          | Full  |

### M3 - Hoàn thiện để thử với người dùng

| Issue                                                                | Tính năng                                   | Tier  |
| -------------------------------------------------------------------- | ------------------------------------------- | ----- |
| [#19](https://github.com/st-canpham/ai-development-level-6/issues/19) | Giờ đến dự kiến và cảnh báo ngày quá tải    | Quick |
| [#23](https://github.com/st-canpham/ai-development-level-6/issues/23) | Chia sẻ lịch trình qua link (chỉ xem)       | Quick |

**Kiểm chứng sau M3:** mời 10-20 người thật lên lịch cho chuyến đi của họ. Đo thời gian lên lịch, tỉ lệ link được nhận diện đúng, số người quay lại ở chuyến đi sau. Phase 2 chỉ bắt đầu khi MVP chứng minh được giá trị.

## 5. Thứ tự phụ thuộc

```mermaid
flowchart LR
  s13["#13 Đăng nhập, chế độ khách"] --> s15["#15 Chuyến đi"]
  s13 --> s14["#14 Sở thích"]
  s15 --> s16["#16 Danh sách chia ngày"]
  s41["#41 Bản đồ VietMap"] --> s11["#11 Tìm kiếm địa điểm"]
  s11 --> s16
  s16 --> s17["#17 Bản đồ lịch trình"]
  s16 --> s18["#18 Sắp tuyến trong ngày"]
  s18 --> s32["#32 Xếp lịch giúp tôi"]
  s11 --> s33["#33 Thẻ chi tiết"]
  s16 --> s33
  s16 --> s12["#12 Dữ liệu mở"]
  s12 --> s34["#34 Biên tập, thẻ"]
  s12 --> s25["#25 Review riêng"]
  s25 --> s33
  s11 --> s35["#35 Nhập từ link"]
  s16 --> s35
  s14 --> s28["#28 Gợi ý"]
  s34 --> s28
  s17 --> s19["#19 Giờ đến, cảnh báo"]
  s17 --> s23["#23 Chia sẻ link"]
  s29["#29 Mobile-first, PWA"]
```

Làm được ngay từ đầu: **#41**, **#13**, **#29**.

## 6. Dữ liệu địa điểm

Ba lớp, xếp theo thời điểm có dữ liệu:

| Lớp          | Trả lời câu hỏi                        | Nguồn                                                                                     |
| ------------ | -------------------------------------- | ----------------------------------------------------------------------------------------- |
| Dữ liệu nền  | Có những địa điểm nào, loại gì         | Overture Places, Foursquare OS Places, OpenStreetMap (#12)                                |
| Biên tập     | Chỗ nào đáng đi, đặc điểm gì           | Bộ sưu tập và thẻ do đội ngũ tuyển chọn (#34)                                              |
| Dữ liệu riêng | Người dùng thật sự thích chỗ nào       | Lượt thêm vào chuyến đi, link video được xác nhận (#35), review riêng (#25); phase 2: check-in |

**VietMap** dùng cho bản đồ, tìm kiếm và tuyến đường (Google Maps Platform không dùng được ở Việt Nam, quyết định 2026-12-18; chọn VietMap ngày 2026-12-22). Số sao và review do người dùng app viết (#25), không lấy từ nhà cung cấp bản đồ. Điều khoản lưu và cache dữ liệu của VietMap chưa có bằng văn bản, nên tạm thời chỉ lưu lâu dài `ref_id`; điểm gợi ý chỉ tính từ dữ liệu riêng và dữ liệu mở.

**Điểm chất lượng** của một địa điểm pha trộn dữ liệu riêng với điểm ban đầu, để dữ liệu riêng tự chiếm ưu thế khi nhiều dần:

```
chất lượng = n/(n+k) × điểm nội bộ + k/(n+k) × điểm ban đầu
n = số tín hiệu nội bộ của địa điểm; k = ngưỡng (ví dụ 20)
điểm ban đầu = điểm biên tập + độ tin cậy của nguồn mở
```

## 7. Sở thích và gợi ý

- **Thu thập** (#14): onboarding khoảng 30 giây, bỏ qua được (sở thích, đi cùng ai, chi tiêu, nhịp đi); trọng số tăng dần theo những gì người dùng thêm vào chuyến đi.
- **Khớp** ở hai tầng: danh mục (lấy từ dữ liệu mở qua bảng ánh xạ) và thẻ đặc điểm (danh sách cố định 15-25 thẻ như `view_dep`, `song_ao`, `san_may`, `hop_tre_em`; nguồn: biên tập, AI đọc chú thích video, người dùng).
- **Gợi ý** (#28): điểm = khớp danh mục + khớp thẻ + chất lượng + khoảng cách tới các địa điểm trong ngày; mỗi gợi ý kèm lý do ngắn.

Giới hạn: lúc ra mắt, gợi ý cá nhân hoá chỉ tốt bằng số địa điểm đã có thẻ, nên thành phố thí điểm cần 100-200 địa điểm được gắn thẻ.

## 8. Nhập địa điểm từ link (#35)

```
Dán link → chuẩn hoá, chỉ domain cho phép → oEmbed lấy chú thích
→ so khớp danh mục nội bộ (miễn phí) → không khớp thì AI trích tên địa điểm + thẻ
→ nhà cung cấp bản đồ tìm toạ độ (AI không đưa toạ độ)
→ người dùng chọn ứng viên → thêm vào "Chưa xếp" → lưu link ↔ địa điểm
```

Kết quả được cache theo URL; mỗi người có giới hạn số link mỗi ngày. Model mặc định Claude Opus 5.5; bộ đo 30-50 chú thích thật dùng để cân nhắc Claude Haiku 5.5.

## 9. Nguyên tắc kỹ thuật

- Quy tắc nghiệp vụ (sắp tuyến, chia ngày, tính giờ, ánh xạ danh mục, chống trùng, chấm điểm gợi ý) nằm trong `packages/core`, được API thực thi; web không tự tính lại. Mobile app sau này dùng chung API.
- Nhà cung cấp bên ngoài nằm sau port: `MAP_PROVIDER` (VietMap, có `FakeMapProvider`), `PLACE_EXTRACTOR` (AI, có bản giả).
- **Phát triển không tốn tiền:** test và CI chỉ dùng bản giả; dev local mặc định dùng bản giả; key VietMap của dev nằm trong hạn mức miễn phí, tilemap key giới hạn theo `localhost`; key dev và production tách riêng.
- Key REST và key AI chỉ ở `apps/api`; web chỉ có key hiển thị bản đồ, giới hạn theo domain.
- Nội dung riêng tư mặc định; người khác truy cập nhận 404.

## 10. Rủi ro

| Rủi ro                                          | Cách giảm                                                                       |
| ----------------------------------------------- | ------------------------------------------------------------------------------- |
| Chi phí VietMap tăng theo lượt dùng             | Chờ 300 ms khi gõ tìm kiếm, giới hạn số điểm mỗi ngày (ma trận), theo dõi hạn mức |
| Phụ thuộc VietMap                               | Port `MAP_PROVIDER`; điểm gợi ý chỉ dựa trên dữ liệu riêng và dữ liệu mở        |
| Video không có tên địa điểm đọc được            | Spike đo tỉ lệ trước; luôn có ô tự gõ tên                                       |
| Công biên tập                                   | Một thành phố, 100-200 địa điểm; cần người phụ trách                            |
| Đối thủ (Wanderlog, các app nhập từ TikTok)     | Tập trung Việt Nam: tiếng Việt không dấu, dữ liệu địa phương, Zalo, "Xếp lịch giúp tôi" |
| Dữ liệu cá nhân (Nghị định 13/2023/NĐ-CP)       | Riêng tư mặc định, chỉ gửi nội dung công khai cho AI, trang chia sẻ không lộ email |

## 11. Quyết định cần chốt

- [ ] Thành phố thí điểm (một thành phố) và người phụ trách biên tập, số giờ mỗi tuần.
- [ ] Hỏi VietMap bằng văn bản: được lưu và cache những trường nào (`ref_id`, tên, địa chỉ, toạ độ), yêu cầu ghi nguồn trên bản đồ, giới hạn số điểm của Route và Matrix, hạn mức dùng thử thực tế.
- [ ] Hỏi VietMap: có ô bản đồ vector theo chuẩn Mapbox Vector Tile cho MapLibre không. Hiện MapLibre không đọc được ô vector của VietMap, nên web dùng bản đồ raster (#41).
- [ ] Spike: oEmbed TikTok trả những trường nào; tỉ lệ nhận diện địa điểm trên 30-50 video thật.
- [ ] Spike: độ phủ Overture / Foursquare OS / OSM ở thành phố thí điểm.
- [ ] Giới hạn địa điểm mỗi ngày theo giới hạn và chi phí ma trận thời gian của VietMap.

## 12. Ngoài phase 1

- **Phase 2** ([#31](https://github.com/st-canpham/ai-development-level-6/issues/31)): check-in bằng ảnh (#20), tiến độ chuyến đi (#21), chia sẻ ảnh check-in (#22), công khai và sao chép lịch trình (#36), cộng đồng (#24), kiểm duyệt (#26), trending (#27).
- **Sau đó:** mobile app native; chế độ random cho người lười (dùng lại bộ chấm điểm của #28); creator đăng bộ sưu tập; đối tác nhà hàng, homestay, đặt xe, thuê xe.
