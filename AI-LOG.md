# AI-LOG.md — IA#6 (CSC13008)

One entry per request. Tool: Claude Code (desktop app) unless said otherwise.

## 2026-12-09 — drafting the tests (R1–R13) in test/
Tool: Claude Code, model Claude Sonnet 5.5.
Asked for: node:test files in `test/` for rules R1–R13 of `brief-ia6.md`, each test named after its rule, red on the starter, refusal tests sending the successful request too, relying only on the brief, nothing outside `test/` (the full prompt is in the first message of the session; it was not committed because it did not change `src/`).
Kept: the split into `startup`, `errors`, `read`, `auth`, `create`, `patch`, `delete`, `photo` test files plus `test/support.js` (shared helpers), 86 tests, every rule R1–R13 named at least once; the boundary cases (2/3/80/81, 0/1/60/61, 262,144 / 262,145 bytes, PNG and JPEG signatures cut short).
Changed: before the tag the assistant removed, when it re-read its own draft, assertions that asked for more than the brief: a PUT-on-a-known-path test (the brief does not say what it answers), `null` values in PATCH bodies, an upload with one good file plus a file in another field (R12 is unclear), and a wrong key with a leading space (HTTP trims it, so it becomes the right key). Also dropped oversize-and-not-an-image files, where R12 does not say which error wins. I made no change of my own when I read the tests through.
Rejected: a test for `500 INTERNAL`: the brief gives no way for a client to cause it, so a test would rely on something R1–R13 do not say.
Checked with: `npm test` on the starter → 86 tests, `pass 0`, `fail 86`, `skipped 0`, `todo 0`, every failure an assertion (no import or hook crash); `node tools/tests-unchanged.mjs`; and, in a scratch copy outside the repo (not committed), a reference server written from R1–R13 (86/86 pass) and 21 copies of it, each with one rule broken (no reverse order, ids reused, MIME type trusted, no `nosniff`, old photo kept, key checked after the file is stored, and others): all 21 made at least one test fail.
