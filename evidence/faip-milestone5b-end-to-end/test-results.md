# Milestone 5B verification results

Run date: 2026-11-20. Test databases were isolated/disposable.

| Check | Command | Result |
| --- | --- | --- |
| API unit tests | `npm run test --workspace=@faip/api` | Pass — 9 files, 73 tests. |
| PostgreSQL API integration tests | `npm run test:integration --workspace=@faip/api` | Pass — 128/128. The integration command built the API first and used its disposable PostgreSQL test setup. |
| Frontend tests | `npm run test --workspace=@faip/web -- --pool=forks --maxWorkers=1` | Pass — 20 files, 148/148. Includes the PDF page-count/footer regression assertions. |
| API TypeScript | `npm run typecheck --workspace=@faip/api` | Pass. |
| Web TypeScript | `npx tsc --noEmit -p apps/web/tsconfig.json` | Pass. |
| Lint | `npm run lint` | Pass — 0 errors, 8 React Fast Refresh warnings. |
| Production build | `npm run build` | Pass. Existing build warnings: a 939.52 kB `PipelineScene` chunk exceeds the 500 kB advisory threshold; dependency `use client` module directives and Vite/Nitro split configuration produce warnings. |
| Browser journey | Playwright skill runner with `faip-milestone5b-e2e.js` | Pass — full synthetic workflow; 0 uncaught page errors, 0 API 5xx; stale scenario update returned 409; foreign workspace read returned 404. |
| PDF page rendering | `pdfinfo` and `pdftoppm -png -r 130` | Pass — engineering review 2 pages; comparison 4 pages; all pages visually inspected. Poppler emitted non-fatal `Symbol`/`ArialUnicode` font fallback notices. |

An earlier parallel frontend run produced six test timeouts under shared runner load. The complete frontend suite passed serially as shown above. No product test failure remained.
