# AI-LOG.md — IA#6 (CSC13008)

One entry per request. Tool: Claude Code (desktop app) unless said otherwise. Entries are in the order they happened.

## 2026-12-08 — planning the order of work
Tool: Claude Code, model Claude Sonnet 5.5 (one later edit of the same file ran on Claude Haiku 5.5).
Asked for: read the assignment files (`brief-ia6.md`, `README.md`, the rubric PDF, the starter) and write a step-by-step guide: the steps, the prompts to use, where to commit and the commit names, which file to update at each step, what to expect after each step. The guide is a Markdown file outside the repository (`IA06-huong-dan-thuc-hien.md`); it is not part of the zip.
Kept: the order starter, then tests (red, tagged `tests`), then `AI-LOG.md` and `PROMPT.md` committed, then code; the commit names; the prompt for drafting the tests and the first request of `PROMPT.md`.
Changed: the guide first told me to download the `AI-LOG.md` and `SELF_ASSESSMENT_REPORT.md` templates from Classroom; I pointed it to the templates already in my `Template` folder and to the entry format of the `AI-LOG.md` template.
Rejected: nothing. The guide's "ask someone to check" steps are kept as optional only, because the assignment is individual and the rubric asks for no review by others.
Checked with: I compared the guide with the text of the brief, the README and the rubric; no code was run.

## 2026-12-09 — drafting the tests (R1–R13) in test/
Tool: Claude Code, model Claude Sonnet 5.5.
Asked for (word for word):
```text
Read brief-ia6.md, README.md and the top of test/helpers.js in this repo.

Task: write node:test test files in test/ (named *.test.js) that test the API rules R1-R13 of brief-ia6.md. We are doing "tests first": no route exists yet, so every test must FAIL on the current starter src/.

Hard requirements:
1. Only create files inside test/. Do NOT create or edit anything in src/, tools/, test/helpers.js, test/fixtures/, package.json. Do not run git commit or git tag.
2. Every test name starts with the rule it tests, e.g. "R7 a title of two characters after trimming: 400 with fields.title, nothing added". Every rule R1..R13 needs at least one test.
3. Use startApi() from test/helpers.js. Each file starts its own server; tests in a file share it, so tests that add/remove items must create their own items and not depend on each other.
4. Rely ONLY on what R1-R13 say. Do not assert the wording of a message, the order of JSON fields, the shape of an id or of an uploaded file name beyond R8/R11, or timing. A test that asks for more than the brief fails on a correct server and costs points.
5. Any test of a refusal (401, 404, 400, 413) must, IN THE SAME TEST, also send the request that must succeed (for example the same request with the right key / a valid body), and assert it succeeds. Otherwise the test is green on the starter.
6. On the starter every test must fail with an assertion (like 404 !== 201), never crash before running (no import errors, no syntax errors, no unhandled startApi rejection that aborts the file). Never use skip, only or todo.
7. Cover, for each rule, the success case, each refusal, and what is stored afterwards. Think about how a lazy implementation breaks each rule and write the test that would catch it, in particular:
   - R1: DESK_KEY missing and DESK_KEY empty -> startApi rejects with exitCode != 0 and non-empty stderr (on the starter it resolves, so assert that it rejects and stop the server in a finally); seed items i1,i2,i3 without photo; UPLOAD_DIR that does not exist yet is created.
   - R2: every error has exactly the key "error"; code/status pairs; "fields" only with VALIDATION; one non-empty string per invalid field and no entry for a valid one; Content-Type application/json.
   - R4: newest first, seed order i3,i2,i1 last, ?status=waiting|returned, ?status= (empty) and ?status=lost -> 400 with fields.status, unknown query params ignored.
   - R6: key checked FIRST: unknown id, invalid body and invalid file with no/wrong key all give 401 and change nothing (no item added/changed/removed, no file stored). GETs need no key.
   - R7: trimming of title and place, boundaries 2/3/80/81 for title and 0/1/60/61 for place, whitespace-only values, non-string types, missing fields, wrong-case category, ALL invalid fields reported at once, extra fields (id, status, photo, createdAt) ignored, new item visible by GET and in the list, createdAt is an ISO 8601 UTC string.
   - R8: ids are never reused, including after a DELETE of the last-added item.
   - R9: key, then 404, then fields; one invalid field means NOTHING changes (even valid fields in the same request); unsent fields keep their value; id/photo/createdAt ignored; empty body -> 200 unchanged; status only waiting/returned.
   - R10: 204 with no body; then GET 404, list without it, second DELETE 404, unknown id 404; photo path 404 and file gone from api.stored().
   - R11: PNG and JPEG decided by first bytes only (a real PNG named .jpg and declared image/jpeg is accepted; HTML named photo.png declared image/png is refused); name ends .png/.jpg by the bytes; GET /uploads/<name> returns same bytes, correct Content-Type and X-Content-Type-Options: nosniff; the file is in api.stored(); a file of exactly 262144 bytes is accepted; replacing a photo makes the old path 404 and removes the old file.
   - R12: order key -> item -> file; 262145 bytes -> 413 TOO_LARGE; no file, two files, a file in another field, or non PNG/JPEG -> 400 with fields.photo; nothing stored and photo unchanged after each refusal.
   - R13: malformed JSON with Content-Type application/json -> 400 INVALID_JSON on every path, with and without the key; GET /api/nope -> 404 NOT_FOUND JSON; never an HTML page.
8. Build large or special files in the test itself (for example PNG signature bytes + padding up to 262144 / 262145 bytes) instead of adding files to test/fixtures/.

When done, run "npm test" and show me the summary lines plus a table: rule -> test names. Do not try to make anything pass.
```
Result: 86 tests in 8 files plus `test/support.js`, all failing on the starter by assertion; committed as `276ee56` and tagged `tests`.
Kept: the split into `startup`, `errors`, `read`, `auth`, `create`, `patch`, `delete`, `photo` test files plus `test/support.js` (shared helpers), 86 tests, every rule R1–R13 named at least once; the boundary cases (2/3/80/81, 0/1/60/61, 262,144 / 262,145 bytes, PNG and JPEG signatures cut short).
Changed: before the tag the assistant removed five assertions that asked for more than the brief. No command caught them: each was found by re-reading the draft against the text of the rule, and the later check on a second server (next entry) found no other. (1) A PUT on a known path: R13 only says what an unknown path answers, not an unsupported method. (2) `null` values in a PATCH body: R9 does not say whether `null` counts as "sent". (3) An upload with one good file in `photo` plus a file in another field: R12 says "a file in another field" is refused but not what both together do. (4) A wrong key with a leading space: HTTP strips it, so the server sees the right key and a correct server answers `200`, not `401` (R6). (5) A file that is both over 262,144 bytes and not an image: R12 does not say whether `413` or `400` wins. I made no change of my own when I read the tests through.
Rejected: a test for `500 INTERNAL`: the brief gives no way for a client to cause it, so a test would rely on something R1–R13 do not say.
Checked with: `npm test` on the starter → 86 tests, `pass 0`, `fail 86`, `skipped 0`, `todo 0`, every failure an assertion (no import or hook crash); every rule R1–R13 has at least one test whose name starts with it. The check on a correct server and on broken ones is the next entry.

## 2026-12-09 — checking the tests against a correct server and broken ones
Tool: Claude Code, model Claude Sonnet 5.5, same session as the drafting.
Asked for: "Rà lại test" (review the tests): check them against the rules, and check that they would catch a server that breaks a rule.
Kept: all 86 tests as they were; the review changed no test.
Changed: nothing in the repository. Everything below ran in a scratch copy outside the repository and was deleted afterwards.
Rejected: nothing. A test that would fail on a correct server was the thing I looked for and none was found.
Checked with: a reference server written by the assistant from R1–R13 only: 86 of 86 tests pass. Then 21 copies of it, each with one rule broken (list not reversed, status filter ignored, empty `?status=` accepted, 404 before 401 on PATCH, no trim, only the first invalid field reported, id reused after DELETE, PATCH applies the valid fields of an invalid request, DELETE keeps the file, MIME type trusted, no `nosniff`, limit 262,143, old photo kept, HTML error page for bad JSON, POST accepts `id` and `status`, file stored before the key check, JPEG checked on two bytes, client file name in the stored name, PATCH accepts `photo` and `id`, second DELETE answers `204`, server starts without `DESK_KEY`): every copy made at least one test fail. The same assistant wrote the tests and this server, so a shared misreading of the brief would not show up here.
A second round of 26 more copies, for the rules the first round did not touch (R1, R2, R3, R5, R12, R13 and more): an error body with an extra key next to `error`; `fields` on an error that is not VALIDATION; `fields` with entries for valid fields; an empty `message`; a wrong `code` for the 404; an item with an eighth field; `createdAt` as a number; an unknown id answering `200`; a DELETE that hides the item but keeps it (GET still `200`); the item checked after the file (`413` instead of `404`); `413` turned into `400`; `413` turned into `500`; a refused file stored anyway; two files accepted; a file in another field accepted; Express's HTML `404` under `/api`; a JPEG stored with `.png`; every photo served as `image/png`; `?status=WAITING` accepted; an empty PATCH body refused; any `status` accepted by PATCH; the category's case ignored; only two seed items; the list needing the key; the key compared without case; `UPLOAD_DIR` not created. Every copy made at least one test fail (from 1 to 49 tests). Only one test caught: a file in another field accepted, the HTML `404` under `/api`, `?status=WAITING` accepted, an empty PATCH body refused, the list needing the key, `UPLOAD_DIR` not created; these are the thinnest spots. With the first round that is 47 broken copies caught out of 47, over all of R1–R13. The scratch copy was deleted afterwards and nothing from it is in the repository.

## 2026-12-09 — writing the self-assessment report and completing this log
Tool: Claude Code, model Claude Sonnet 5.5.
Asked for: draft `SELF_ASSESSMENT_REPORT.md` from the template and the rubric; say where marks were taken off and what could raise them; add the entries that were missing from this log; run the broken-server check on the rules the first round left out.
Kept: the evidence lines of the report after I checked them against the repository (commit hashes, test counts, command output).
Changed: the first draft of the report claimed 13 / 21 / 20 / 20 / 10 / 9. The extra broken servers and the missing entries of this log made me raise criteria 1, 2 and 6 to 14, 23 and 10. The first draft also gave a wrong reason for the point taken off the log; I replaced it with the real gaps, which are now fixed.
Rejected: claiming 15 and 25. I cannot see the 13 broken copies of the marking, and two of my tests rest on my reading of the brief (`INVALID_JSON` on `POST /api/nope` and on the photo path, R13; an empty file counted as not a PNG or JPEG, R12).
Checked with: the mutation runs of the previous entry; `git log`, `git tag`, `node tools/tests-unchanged.mjs` and `npm test` on the last commit.

## 2026-12-09 — implementing src/ from the tests (Request 1 of PROMPT.md)
Tool: Claude Code, a new session that had not seen the drafting of the tests (the model of that session was not recorded).
Asked for: Request 1 of `PROMPT.md`, word for word: `test/` is the specification, the tests win over the brief, what it must not touch (`test/`, `tools/`, `src/data.js`, `package.json`, no new dependency), stop and ask if a test looks wrong, done = `fail 0`, `skipped 0`, `todo 0` and `0 FAIL line(s)`.
Kept: `src/app.js` (about 200 lines) and `src/server.js` as written: JSON parsing first (so `INVALID_JSON` wins with or without the key), then key, item, file in that order; Multer in memory with a 262,144-byte limit so a refused file never reaches `UPLOAD_DIR`; photo type from the first bytes only; stored names are random UUIDs; the old file is deleted when a photo is replaced or its item removed; one error handler in the R2 shape; `server.js` exits with code 1 and a stderr message when `DESK_KEY` is missing or empty.
Changed: nothing yet. The assistant reported that it did not think any test was wrong and did not touch `test/`.
Rejected: nothing. Checked, not changed: `GET /uploads/%E0%A4%A` and `GET /uploads/..%2Fpackage.json` answer `500 INTERNAL` (the static handler's 400/403 is not mapped); no rule R1–R13 covers these paths, so no test asks for more.
Checked with: `npm test` → `tests 86`, `pass 86`, `fail 0`, `skipped 0`, `todo 0`; `node tools/tests-unchanged.mjs` → `0 FAIL line(s)`, 13 of 13 files of `test/` unchanged; `git status` → only `src/app.js` and `src/server.js` modified; `git diff tests -- tools test src/data.js package.json` → nothing. By hand, outside the tests: a body of `"str"`, `[]` or `null`, `?status` twice, a 200 KB JSON body (`413`), a text value in the field `photo`, a JSON body on the photo path, `PUT` on an item (`404` JSON), no file left in `UPLOAD_DIR` after refusals.

## 2026-12-09 — trying what the tests do not send (curl against the real server)
Tool: Claude Code, model Claude Sonnet 5.5 (it ran the commands; no code was written).
Asked for: start `npm start`-style with only `DESK_KEY` set (so the defaults of R1 apply) and send, with `curl`, requests the tests never send.
Kept: `src/` as committed in request 1. No rule of R1–R13 was found broken, so no new test file and no new request.
Changed: nothing.
Rejected: the `500 INTERNAL` of `GET /uploads/%E0%A4%A` and `GET /uploads/..%2Fpackage.json` (found in the previous entry) is left as it is, on purpose: R1–R13 say nothing about those paths, and I decided not to ask for a fix.
Checked with: default port `3001` answers `GET /api/health`, and `uploads/` is created in the working directory without `UPLOAD_DIR`; a JSON body sent as `text/plain` and a POST with no body both give `400 VALIDATION`; `/api/items/` with a trailing slash lists; the header `x-desk-key` in lower case works; a title with tab and newline around it is trimmed; `Phone` is refused; `curl -F` uploads: a real PNG gives `200`, an HTML page declared `image/png` gives `400` `fields.photo`, a file in the field `image` gives `400`, no key gives `401`, a file name `../../evil.jpg` is stored under a generated name (only `<uuid>.png` and `<uuid>.jpg` in `uploads/`); malformed JSON on `DELETE` without the key gives `400 INVALID_JSON`; `DELETE` of an item with a photo removes its file from `uploads/`; `OPTIONS /api/items` and a 3,000-character id give `404 NOT_FOUND` in the JSON shape. `GET /` (outside `/api`) answers Express's HTML 404, which R13 only restricts under `/api`.
