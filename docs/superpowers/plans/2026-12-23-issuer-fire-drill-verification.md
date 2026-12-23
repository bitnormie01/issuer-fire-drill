# Issuer Fire Drill — retrospective verification plan

**BLOCKED — verification-only pending; no implementation dispatch authorized.** Original historical plans are under history.

**Goal:** Verify existing product without signing or changing code.
**Architecture:** Current public checkout ab46f6f73d6abfcc5f1fadeac18cb7cdcb1af803; no new implementation.
**Tech Stack:** Existing README/package pins.
**Source spec:** docs/superpowers/specs/2026-12-23-issuer-fire-drill-as-built-design.md

### Task 1: Run offline unit suite

**Files:** None — verification-only, no source changes.
**Effort:** low
**Model tier:** fast
**Provides:** none
**Requires:** none
**Allow empty:** true

- [ ] **Step 1: Confirm the isolated checkout and prerequisites**
      Verify source is the reviewed base or its docs-only successor, dependencies installed from pinned lockfile, no funds or secret access.
- [ ] **Step 2: Inspect current entry point**
      Read its source and test script; confirm command is within keyless scope. Stop if any live mutation or unexpected source modification is required.
- [ ] **Step 3: Run verification**
      Run: `npm test`
      Expected: Tests  311 passed (311)
- [ ] **Step 4: Record actual result**
      Check exit code, compare stdout to expected acceptance. No worktree change expected; do not commit generated files.
- [ ] **Step 5: Commit only if an authorized documentation update is needed**
      Message: `docs: record issuer-fire-drill verification 1`


### Task 2: Run TypeScript typecheck

**Files:** None — verification-only, no source changes.
**Effort:** low
**Model tier:** fast
**Provides:** none
**Requires:** none
**Allow empty:** true

- [ ] **Step 1: Confirm the isolated checkout and prerequisites**
      Verify source is the reviewed base or its docs-only successor, dependencies installed from pinned lockfile, no funds or secret access.
- [ ] **Step 2: Inspect current entry point**
      Read its source and test script; confirm command is within keyless scope. Stop if any live mutation or unexpected source modification is required.
- [ ] **Step 3: Run verification**
      Run: `npm run typecheck && node -e "console.log('PASS_TYPECHECK')"`
      Expected: PASS_TYPECHECK
- [ ] **Step 4: Record actual result**
      Check exit code, compare stdout to expected acceptance. No worktree change expected; do not commit generated files.
- [ ] **Step 5: Commit only if an authorized documentation update is needed**
      Message: `docs: record issuer-fire-drill verification 2`


### Task 3: Run simulator playbooks

**Files:** None — verification-only, no source changes.
**Effort:** low
**Model tier:** fast
**Provides:** none
**Requires:** none
**Allow empty:** true

- [ ] **Step 1: Confirm the isolated checkout and prerequisites**
      Verify source is the reviewed base or its docs-only successor, dependencies installed from pinned lockfile, no funds or secret access.
- [ ] **Step 2: Inspect current entry point**
      Read its source and test script; confirm command is within keyless scope. Stop if any live mutation or unexpected source modification is required.
- [ ] **Step 3: Run verification**
      Run: `npm run demo:sim`
      Expected: 3/3 playbooks PASS
- [ ] **Step 4: Record actual result**
      Check exit code, compare stdout to expected acceptance. No worktree change expected; do not commit generated files.
- [ ] **Step 5: Commit only if an authorized documentation update is needed**
      Message: `docs: record issuer-fire-drill verification 3`
