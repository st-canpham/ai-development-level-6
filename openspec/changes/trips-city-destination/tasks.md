## 1. Spec

- [x] 1.1 Commit the proposal, design, delta specs and tasks; `pnpm exec openspec validate trips-city-destination --strict` passes.

## 2. Stub commit (source files only)

- [x] 2.1 shared: `PlaceAutocompleteQuerySchema.type` (optional, `city`). api: `AutocompletePlacesInput.type`, passed from controller to service to port; the VietMap and fake adapters throw `not implemented` for a city search; the 4 fake cities are known to `getPlace`.
- [x] 2.2 web UI contract: `pnpm --filter @travel/web ui:add popover calendar`; a shared `DatePicker` shell (button named by its label, "Chọn ngày", clear button) and the popover list of `DestinationCombobox`, with the i18n keys in `messages/vi` and `messages/en`; behaviour left for 4.x. `pnpm lint && pnpm typecheck` pass.

## 3. Red tests (test-writer subagent, test files only)

- [ ] 3.1 Unit: shared schema (REQ-46-8), places service and api e2e (REQ-46-8), VietMap adapter request and filter (REQ-46-9, REQ-11-7 unchanged), fake adapter (REQ-46-8), web `PlaceService` sends `type`.
- [ ] 3.2 Browser e2e in `apps/web/test/e2e/trips.spec.ts`: REQ-46-10 (city option, list does not move the form, "cầu rồng" finds nothing) and REQ-46-11 (pick both dates, return date before start disabled, clear, edit form); the existing trips flows pick "Thành phố Đà Lạt" and use the calendar. Paste the red vitest and Playwright summaries here.

## 4. Green (implementer subagent, source files only)

- [ ] 4.1 api and shared: city search in both adapters.
- [ ] 4.2 web: destination popover and date pickers in the create and edit forms.

## 5. Review and gates

- [ ] 5.1 `pnpm lint && pnpm typecheck && pnpm test`, `pnpm spec:check`, `pnpm test:e2e` (no mutation run: the owner removed mutation testing).
- [ ] 5.2 Manual check with the real VietMap provider: "đà lạt", "hội an", "sài gòn" in the destination box; dates by calendar; record it here.
- [ ] 5.3 `reviewer` subagent; fix or answer its findings.
- [ ] 5.4 Update the description of PR #51, add `claude-review`, CI green.
- [ ] 5.5 Archive with `/openspec-archive-change trips-city-destination` before the merge.
