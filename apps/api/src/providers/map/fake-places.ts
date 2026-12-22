import type { Place } from './map-provider.interface';

/**
 * Fixed places of the fake map provider (local dev, tests, browser e2e), in
 * the order it ranks them. Addresses use the 2-level format (ward, then
 * province or city). The spec examples of `openspec/specs/places` use
 * `fake-cau-rong` and `fake-cafe-da-lat-mong-mo` as written here, exactly 7
 * names contain "Đà Nẵng", and only one contains "Cà phê Đà Lạt".
 */
export const FAKE_PLACES: Place[] = [
  {
    placeId: 'fake-cau-rong',
    name: 'Cầu Rồng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0611, lng: 108.2272 },
  },
  {
    placeId: 'fake-cau-song-han',
    name: 'Cầu Sông Hàn',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0722, lng: 108.2267 },
  },
  {
    placeId: 'fake-bien-my-khe',
    name: 'Biển Mỹ Khê',
    address: 'Phường An Hải, Thành phố Đà Nẵng',
    location: { lat: 16.0544, lng: 108.2478 },
  },
  {
    placeId: 'fake-bao-tang-da-nang',
    name: 'Bảo tàng Đà Nẵng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0763, lng: 108.2216 },
  },
  {
    placeId: 'fake-bao-tang-dieu-khac-cham-da-nang',
    name: 'Bảo tàng Điêu khắc Chăm Đà Nẵng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0605, lng: 108.2234 },
  },
  {
    placeId: 'fake-bao-tang-my-thuat-da-nang',
    name: 'Bảo tàng Mỹ thuật Đà Nẵng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0728, lng: 108.2183 },
  },
  {
    placeId: 'fake-ga-da-nang',
    name: 'Ga Đà Nẵng',
    address: 'Phường Thanh Khê, Thành phố Đà Nẵng',
    location: { lat: 16.0717, lng: 108.2093 },
  },
  {
    placeId: 'fake-san-bay-quoc-te-da-nang',
    name: 'Sân bay quốc tế Đà Nẵng',
    address: 'Phường Hòa Cường, Thành phố Đà Nẵng',
    location: { lat: 16.0439, lng: 108.1993 },
  },
  {
    placeId: 'fake-nha-tho-chinh-toa-da-nang',
    name: 'Nhà thờ Chính tòa Đà Nẵng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0668, lng: 108.2233 },
  },
  {
    placeId: 'fake-trung-tam-hanh-chinh-da-nang',
    name: 'Trung tâm Hành chính Đà Nẵng',
    address: 'Phường Hải Châu, Thành phố Đà Nẵng',
    location: { lat: 16.0776, lng: 108.2228 },
  },
  {
    placeId: 'fake-cafe-da-lat-mong-mo',
    name: 'Cà phê Đà Lạt Mộng Mơ',
    address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
    location: { lat: 11.9416, lng: 108.4383 },
  },
  {
    placeId: 'fake-ho-xuan-huong',
    name: 'Hồ Xuân Hương',
    address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
    location: { lat: 11.9412, lng: 108.4449 },
  },
  {
    placeId: 'fake-cho-da-lat',
    name: 'Chợ Đà Lạt',
    address: 'Phường Xuân Hương - Đà Lạt, Tỉnh Lâm Đồng',
    location: { lat: 11.9428, lng: 108.4369 },
  },
];
