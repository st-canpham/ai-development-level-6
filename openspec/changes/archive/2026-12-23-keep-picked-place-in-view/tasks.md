## 1. Spec

- [x] 1.1 Commit this proposal, delta spec and tasks together with the corrections of `add-place-search` (its task 4b.1); verify `pnpm exec openspec validate keep-picked-place-in-view --strict` passes.

## 2. Stub commit (source files only)

- [x] 2.1 The rule was first written inside `add-place-search` before it had a spec. Take it out of `TravelMap` (the position marker always jumps, as REQ-41-5 says today) so the test of 3.1 starts red; commit (`refactor(map): take out the unspecified picked-place rule`); verify `pnpm lint && pnpm typecheck` pass.

## 3. Red test (test-writer subagent, test files only)

- [x] 3.1 Browser e2e in `apps/web/test/e2e/place-search.spec.ts` citing REQ-41-5 "Position arrives after a place was picked": the position answer is held back until "Cầu Rồng" is picked, then released; the tip of the pin "Cầu Rồng" stays at most 4 pixels from the centre of the region "Bản đồ" and the marker "Vị trí của bạn" shows. Verify it fails at an assertion, paste the red Playwright summary below and commit it with the red tests of `add-place-search` 4b.2.

Red summary (Playwright):

```
pnpm test:e2e: 3 failed, 16 passed (1.2m) (the 2 other failures are the REQ-41-7 red tests of add-place-search 4b.2)

  x [chromium] › test/e2e/place-search.spec.ts:423:3 › REQ-41-5 a picked place stays in view › REQ-41-5: when the position 21.0285, 105.8542 arrives after "Cầu Rồng" was picked, its marker stays in the centre of the map and the marker "Vị trí của bạn" shows

    Error: after the position: horizontal distance of the tip of the marker "Cầu Rồng" from the centre of the map
    expect(received).toBeLessThanOrEqual(expected)
    Expected: <= 4
    Received:    27647
      at test/e2e/place-search.spec.ts:458:7

The steps before it pass: the position is asked 1 time and held, "Cầu Rồng" is
picked, the tip of its marker reaches the centre of the map (at most 4 px), the
position is released and the marker "Vị trí của bạn" is visible.

The distance is measured from the tip of the pin (the middle of its bottom
edge), not from the middle of its picture: the pin stands on its place, so the
middle of the 32 px picture is 16 px above the map centre even with no position
at all (measured: `Expected: <= 4, Received: 16`).
```

## 4. Implementation (implementer subagent, source files only)

- [x] 4.1 `TravelMap`: the position marker skips its camera jump while a place is selected; verify `pnpm test:e2e` is green, the five `map.spec.ts` tests included.

## 5. Gates

- [x] 5.1 Run `pnpm spec:check`, `pnpm test:e2e` and `pnpm test:mutation` for the touched packages (none of `packages/shared` or `apps/api` changes here; the runs of `add-place-search` 5.4 cover both changes); verify every mutation score is at least 70%.
- [x] 5.2 Ships in the PR of `add-place-search` (`Closes #11`); archive with `/openspec-archive-change keep-picked-place-in-view` after `add-place-search`.
