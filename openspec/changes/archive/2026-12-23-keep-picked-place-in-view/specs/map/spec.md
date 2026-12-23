# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-41-5 Map moves to the person's position

WHEN a person opens `/map` with a tilemap key and the browser returns the person's position inside the Vietnam box (latitude `8.0` to `23.5`, longitude `102.0` to `110.0`), the system SHALL show on the map a marker named `Vị trí của bạn` in Vietnamese or `Your location` in English and SHALL centre the map on that position at zoom `13` unless a place picked in the place search is already shown.

#### Scenario: Person in Ha Noi allows the position

- **WHEN** a person opens `/map`, allows the position permission and the browser returns latitude `21.0285`, longitude `105.8542`
- **THEN** the map view becomes longitude `105.8542`, latitude `21.0285`, zoom `13`
- **AND** a marker named `Vị trí của bạn` is shown, with its centre at most `4` pixels from the centre of the region named `Bản đồ`

#### Scenario: Position is asked once when the page opens

- **WHEN** a person opens `/map` with a tilemap key
- **THEN** the browser is asked for the current position `1` time, with a time limit of `10000` ms, without high accuracy, accepting a position up to `300000` ms old

#### Scenario: Edges of the Vietnam box are inside

- **WHEN** the browser returns latitude `8.0`, longitude `102.0`, or latitude `23.5`, longitude `110.0`
- **THEN** the map view becomes that position at zoom `13` and the marker is shown

#### Scenario: English marker name

- **WHEN** a person opens `/map` in English and the browser returns latitude `21.0285`, longitude `105.8542`
- **THEN** a marker named `Your location` is shown

#### Scenario: Position arrives after a place was picked

- **WHEN** a person picks the place "Cầu Rồng" (latitude `16.0611`, longitude `108.2272`) in the place search and the browser then returns latitude `21.0285`, longitude `105.8542`
- **THEN** the tip of the pin named `Cầu Rồng` (the middle of its bottom edge) stays at most `4` pixels from the centre of the region named `Bản đồ`
- **AND** a marker named `Vị trí của bạn` is shown
