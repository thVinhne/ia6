# PROMPT.md — IA#6

The requests sent to the assistant to change `src/`, word for word, one section per request.
The request that drafted the tests is in `AI-LOG.md` (entry 1): it only touched `test/`.

## Request 1 — implement `src/` from the tests

```text
The specification you must implement is the test suite in test/ (test/*.test.js). Make src/ satisfy it. Where the tests and brief-ia6.md or anything else disagree, the tests win; use brief-ia6.md (rules R1-R13) only for the reasons behind the tests. Work in src/app.js and src/server.js (and new files under src/ that they import).

You must NOT change, delete, rename, skip, loosen or add anything in: test/ (including test/helpers.js and test/fixtures/), tools/, src/data.js, package.json (neither the "test" script nor the dependencies). Do not add any dependency: use only Express 5, Multer 2 and Node built-in modules. src/server.js must keep reading PORT, DESK_KEY and UPLOAD_DIR from the environment. Do not run git commit, git tag, git checkout or git reset.

If you believe a test is wrong or asks for something R1-R13 do not say, STOP and tell me which test and why. Do not edit, skip or work around that test.

Done means all of these, and you must show me the output:
1. npm test prints "ℹ fail 0", "ℹ skipped 0" and "ℹ todo 0".
2. node tools/tests-unchanged.mjs prints "0 FAIL line(s)".
3. git status shows changes only under src/.
```
