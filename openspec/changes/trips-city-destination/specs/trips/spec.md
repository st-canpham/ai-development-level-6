# Spec Delta

## ADDED Requirements

### Requirement: REQ-46-10 The destination box offers cities

WHEN a person has typed at least 2 characters in the box "Bạn muốn đi đâu?" of the home page, the system SHALL search with `type=city` and show the suggestions in a list laid over the page under the box, so that the box, the date fields and the button stay where they were.

#### Scenario: Typing a city

- **WHEN** a person opens `/` and types "đà lạt" in "Bạn muốn đi đâu?"
- **THEN** the browser calls `GET /places/autocomplete` once the typing stops, with `q` `đà lạt` and `type` `city`
- **AND** the list shows 1 option, "Thành phố Đà Lạt" with "Thành phố Đà Lạt, Tỉnh Lâm Đồng", and the line "Dữ liệu địa điểm từ VietMap"

#### Scenario: The list does not move the form

- **WHEN** the notice "Đăng nhập để lưu" of the guest session is already on the page, on a window of 1280 by 900, and the list of the scenario above opens
- **THEN** the top edge of the box "Bạn muốn đi đâu?" and the top edge of the button "Bắt đầu lên kế hoạch" are each within 1 px of where they were just before the list opened

#### Scenario: Picking a city and creating the trip

- **WHEN** the person picks "Thành phố Đà Lạt", sets "Số ngày" to 3 and presses "Bắt đầu lên kế hoạch"
- **THEN** the list closes, the box shows "Thành phố Đà Lạt", and the trip page opens with the heading "Thành phố Đà Lạt" and "Ngày 1" to "Ngày 3"

#### Scenario: A place that is not a city

- **WHEN** a person types "cầu rồng" in "Bạn muốn đi đâu?"
- **THEN** the list shows "Không tìm thấy địa điểm" and no option

### Requirement: REQ-46-11 Dates are picked in a calendar

WHEN a person presses "Ngày đi (không bắt buộc)" or "Ngày về (không bắt buộc)" on the home page, or "Ngày đi (không bắt buộc)" in the edit form of a trip, the system SHALL open a calendar that offers the days from `2000-01-01` to `2100-12-31`, and WHEN the person picks a day, the system SHALL close the calendar, show the day on the field as `dd/MM/yyyy` and use it as that date.

#### Scenario: Picking the two dates on the home page

- **WHEN** a person opens the calendar of "Ngày đi (không bắt buộc)", goes to January 2027 and picks the 15th, then picks 17 January 2027 for "Ngày về (không bắt buộc)"
- **THEN** the fields show "15/01/2027" and "17/01/2027", the form shows "3 ngày" in place of the box "Số ngày", and creating the trip gives "Ngày 1 · 15/01/2027" to "Ngày 3 · 17/01/2027"

#### Scenario: Return date before the start date

- **WHEN** "Ngày đi (không bắt buộc)" is 15/01/2027 and the person opens the calendar of "Ngày về (không bắt buộc)"
- **THEN** the days before 15 January 2027 cannot be picked

#### Scenario: Clearing a date

- **WHEN** the field "Ngày đi (không bắt buộc)" shows "15/01/2027" and the person presses "Xoá ngày đi"
- **THEN** the field shows "Chọn ngày", and the box "Số ngày" is back

#### Scenario: Start date in the edit form

- **WHEN** the owner of a trip of 3 days without a start date presses "Sửa", picks 15 January 2027 for "Ngày đi (không bắt buộc)" and presses "Lưu"
- **THEN** the browser sends `PATCH` with `{ "startDate": "2027-01-15" }` and the trip page shows "Ngày 1 · 15/01/2027"
