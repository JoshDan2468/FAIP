# FAIP Milestone 5B — End-to-End Integration Report

**Run date:** 2026-11-20  
**Result:** Owner demonstration ready with synthetic QA records; not production ready.

## Scope and safety

The complete browser journey ran against the repository's `dev:demo` fixture, which uses disposable PostgreSQL and a local email capture inbox. The API PostgreSQL integration suite also creates an isolated test database. Persistent `faip_dev` was not used or modified; migration 0022 remains unapplied. No existing account or credential was reset, and prediction execution remained disabled.

## Journey results

| Journey | Result | Evidence |
| --- | --- | --- |
| Registration, captured email verification, and separate login | Passed | Successful Chromium run; verification code was read from the local capture inbox. |
| Workspace creation and selection | Passed | Created through the normal authenticated workflow. |
| Project and pipeline asset creation/configuration | Passed | Project and asset were saved through the UI; saved specifications were then read by the explorer and export workflows. |
| Interactive 3D asset explorer | Passed | Used the saved QA asset; external, cross-section and hydrate illustration modes and segment inspection worked. WebGL rendered in Chromium's software renderer. |
| Guided scenario entry and draft save | Passed | Entered the 18 contract fields with synthetic QA values and explicit synthetic provenance; saved revision 1. |
| Scenario duplication and revision handling | Passed | Duplicate preserved source provenance; edit produced revision 2. A stale write returned HTTP 409 and did not replace the newer revision. |
| Assessment review and comparison | Passed | Selected the saved project, asset and scenarios; comparison showed changed/unchanged inputs. Readiness stayed blocked and prediction execution was unavailable. |
| Engineering review and comparison PDF exports | Passed | Both files were downloaded from the authenticated UI and every rendered page was visually inspected. |
| Mobile layout | Passed at 390 px | Explorer and assessment pages had no horizontal overflow. Desktop workflow also passed. |
| Logout and protected route | Passed | Logout cleared the session; a protected route returned to login. |
| Tenant isolation | Passed | Access to a second synthetic QA workspace's project collection returned 404 with no items. |

The browser run recorded zero uncaught page errors and zero API 5xx responses. Empty, validation, and error states are covered by the frontend and PostgreSQL/API automated tests; they were not all separately demonstrated in the end-to-end recording. The browser pass used the main synthetic user's normal permissions; restricted-role behavior is covered by authorization tests rather than this recording.

## Defects resolved during verification

Visual inspection caught incorrect total-page labels in multi-page comparison exports and a narrow `Comparison` table heading that wrapped awkwardly. The PDF now writes page chrome after pagination is complete, uses the final document page count, and labels the column `Change`. Regression assertions check the PDF page count, page labels, and heading.

## PDF review

- `engineering-review.pdf`: 2 A4 pages.
- `scenario-comparison.pdf`: 4 A4 pages.
- All six pages were rendered to PNG and inspected. Engineering records, input provenance, blocked-readiness findings, comparison values, scientific limitation statement and page numbering were readable. The comparison table continues onto page 4 with its column headers repeated.
- Poppler emitted non-fatal fallback notices for `Symbol` and `ArialUnicode`; the rendered pages remained legible, including the temperature symbol.

## Automated checks

See [`evidence/faip-milestone5b-end-to-end/test-results.md`](../evidence/faip-milestone5b-end-to-end/test-results.md) for exact commands and results. API unit tests passed 73/73, disposable PostgreSQL integration tests 128/128, and frontend tests 148/148 in serial mode. Typechecks and production build passed. Lint had zero errors and eight existing React Fast Refresh warnings.

An earlier default parallel frontend run hit six test timeouts under shared runner load. The full frontend suite passed on the serial rerun; this is recorded as an execution-mode issue, not a product failure.

## Evidence index

All files are under [`evidence/faip-milestone5b-end-to-end/`](../evidence/faip-milestone5b-end-to-end/):

- `e2e-flow.webm` — successful browser recording.
- `desktop-workspace.png`, `desktop-asset-configuration.png`, `desktop-explorer-external.png`, `desktop-assessment-comparison.png`, `desktop-assessment-review.png` — desktop screenshots.
- `mobile-explorer-390.png`, `mobile-assessment-review-390.png` — mobile screenshots.
- `engineering-review.pdf` and `scenario-comparison.pdf` — exported review documents.
- `engineering-review-page-1.png`, `engineering-review-page-2.png`, `scenario-comparison-page-1.png` through `scenario-comparison-page-4.png` — rendered pages used for visual inspection.
- `browser-workflow-results.json` and `test-results.md` — sanitized workflow and automated test summaries.

The synthetic inputs and workspace labels are explicitly identified as QA data; no live engineering measurements, codes, passwords, or tokens are included in the screenshots or recording.

## Readiness decision

**Owner demonstration:** Ready, using the disposable synthetic QA journey and with readiness/prediction limitations explained.  
**Production deployment:** Not ready. Prediction execution is intentionally disabled pending scientific/model approval; migration 0022 remains pending for the persistent development database; and this verification did not establish production infrastructure, operational controls, or production data readiness.

No commit, push, or deployment was performed.
