# Test Report

**Latest previously observed results:** 2026-12-13. These results were not newly executed during this documentation update.

## Results

| Check | Command | Result |
|---|---|---|
| Backend test suite | From `backend/`: `pytest` | **161 passed, 0 failed.** Latest previously observed result; not run during this documentation update. |
| Frontend test suite | From `frontend/`: `npm test` | **3 passed, 0 failed.** Latest previously observed result; not run during this documentation update. |
| Combined test suites | Backend and frontend | **164 passed, 0 failed.** Sum of the latest previously observed backend and frontend results. |
| Earlier focused event and seed tests | From `backend/`: `pytest -q -p no:cacheprovider tests/test_events.py tests/test_seed_events.py` | Earlier result: **64 passed, 0 failed, 0 skipped**. One Starlette deprecation warning concerned `httpx` in the test client. The report records that 12 added-category API cases failed before implementation and passed afterward; this note alone does not demonstrate a complete Red-Green-Refactor sequence. |
| Dependency check | From `backend/`: `\.venv\Scripts\python.exe -m pip check` | Passed (exit code 0): `No broken requirements found.` |
| Frontend production build | From `frontend/`: `npm.cmd run build` | Passed (exit code 0): Vite 8.4.2 transformed 38 modules and built `dist/index.html`, CSS, and JS in 0.99 seconds. |
| Whitespace check | From repository root: `git diff --check` | Passed (exit code 0). Git printed existing line-ending notices that LF will be converted to CRLF on a later write. |

## Test Environment

- Backend interpreter: Python 3.13.5; pytest 9.2.0.
- Frontend build: Node.js 22.17.1, npm 10.9.2, and lockfile-resolved Vite 8.4.2.
- The backend `.env` was not displayed. The sample seed command was not run and no MongoDB records were accessed or changed.

## Scope and Limitations

- Backend tests use mocks and fakes for database workflows, including sample event seeding. They do not prove behavior against a live MongoDB deployment.
- The seed script has not been executed against MongoDB Atlas. No sample events have been confirmed as inserted.
- Live application booking and cancellation transactions were not run. MongoDB transactions require a replica-set or sharded deployment.
- Manual browser or device testing was not performed.
- Frontend automated tests cover ticket quantity validation and total price calculation. They do not cover complete browser-based end-to-end workflows.
- The earlier pytest hang was traced to the local filesystem sandbox blocking the cache provider from creating `backend/.pytest_cache` during session teardown. Disabling the cache provider is the successful restricted-sandbox workaround; the full test suite exited normally with a final summary.
