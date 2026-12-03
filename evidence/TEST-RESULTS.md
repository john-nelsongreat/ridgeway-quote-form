# Test results — Ridgeway quote form

Everything on this page was produced by the commands in **How to reproduce** below,
against the file digests printed beside it. Node v24.21.0, Chrome 158.0.8127.38,
Python 3.13.15 / Pillow 12.3.0. Run 2026-12-01 (the harness uses the real clock, so
"short notice" and the future dates hold whenever it runs).

Grades are `PASS`, `FAIL` or `NOT TESTED`. Nothing here is inferred from reading the
source.

## Artefacts

| File | What it is |
|---|---|
| `evidence/unit-tests.txt` | `node --test` TAP output: 27 tests, 27 pass, 0 fail, `UNIT_RC=0` |
| `evidence/mutation-matrix.txt` | 20 mutants of `validate.js`, 20 KILLED, each with its named killer test |
| `evidence/browser-harness.log` | `tests/check.html` against the real page at four viewports, 21/21 each |
| `evidence/controls.log` | the same harness against seven deliberately-broken copies (run 2, correct pins) |
| `evidence/controls-run1.log` | run 1 of the same matrix, kept because it holds two reds run 2 no longer produces |
| `evidence/measure.log` | document heights and panel rectangles, used to size the screenshot crops |
| `evidence/capture.log` | the two-identical-frames record for every screenshot |

Byte digests graded (sha256, first 16 hex):

```
index.html    25214599e4f12899
styles.css    a9686d8d6aaa386f
app.js        78d99895ac32c453
validate.js   c8d60e912050ea35
tests/check.html 931d5981506490bc
```

## 1. Unit suite — the rules, no browser

`validate.js` is a UMD module, so the same file runs in the page and in Node. 27
tests, all passing. Date-dependent tests inject a clock instead of reading today:

> `const TODAY = new Date(2027, 0, 15)` — a test that read the real date would pass in
> December and fail in January.

Coverage, named after the tests themselves: a blank or nonsense body does not throw;
an empty submission names every field a customer has to fill; whitespace, digits-only
and emoji-only are not names while apostrophes, hyphens, accents and non-Latin scripts
are; malformed emails are refused (`a@b`, `a@@b.com`, `a b@c.com`, `a@.com`); a date
that does not exist is refused even though it looks like one (`2027-02-30`,
`2027-13-01`, `15/01/2027`); yesterday is refused and today is accepted but flagged as
short notice; a Sunday is refused because the yard is shut and a Saturday is not; boxes
must be a whole number from 1 to 200 and 121 is only flagged; floors are required for a
house or a flat, zero is accepted, an office is not asked, and four floors with no lift
is an advisory rather than a rejection; the cover group distinguishes "never touched"
from "not on our list" in its wording; a phone is optional until a call is asked for,
letters are refused but formatting is not, and both a seven-symbol-under-length and a
nineteen-digit number are caught; packing items are required only when packing was
asked for, and a count typed then unchecked is dropped; notes are capped and control
characters are refused as a bad paste; a field name that drifted out of the form is
reported rather than ignored; form-encoded `"true"` strings are read as booleans; and
errors and advisories never share a field name.

## 2. Mutation testing — is the suite capable of failing?

`tools/mutation-matrix.py` writes 20 single-line lies into a copy of `validate.js` —
`getDay() === 0` becomes `=== 6` (Sundays allowed), `notes.length > 500` becomes
`> 501`, the blank-insurance prompt is made unreachable, an advisory is moved from
`warnings` into `errors` — and runs the unit suite against each.

Result: **20/20 KILLED**, every one naming the test that caught it. Two were not
killed on the first honest run, and both reasons were real gaps rather than equivalent
mutants:

| Mutant | Why it survived | What closed it |
|---|---|---|
| M13, phone length lower bound dropped | `12345` was already rejected by the character whitelist, so the digit-count rule never ran in any test | added `-------` (seven symbols, passes the whitelist) and `(0) 000` (four digits, formatted) |
| M07, blank-insurance prompt never fires | the assertions counted errors per field and never read the message, so a build that told a customer their blank answer was "not on our list" passed | added a test asserting the two different sentences |

The driver prints `REFUSED` rather than a result when its own preconditions fail
(a needle matching anywhere except once, or the unmutated control arm not reporting
27 passing tests), and it treats a mutant run with a different test count as `INVALID`,
not as a survivor. It uses `--test-reporter=tap` because an earlier version read the
spec reporter through a cp1252 pipe, matched nothing, and reported all ten mutants as
SURVIVED while reading nothing at all.

## 3. Browser harness — the page driven, not inspected

`tests/check.html` loads the real page into an iframe whose width and height attributes
define the viewport, then walks it through four page loads, typing into live inputs and
pressing the real button. 21 assertions, `B02`–`B22`:

| Viewport | Score |
|---|---|
| 1280x1900 | 21/21 |
| 1400x1900 | 21/21 |
| 760x1200 | 21/21 |
| 390x844 | 21/21 |

All four runs graded the same five digests above. What it checks, in short: no
external resource and no web font; the form opts out of native validation and says
nothing is sent; all 15 controls labelled with a live message slot and the radio group
addressed by a legend; the conditional packing field hidden until used; an empty
submission naming exactly six fields; every errored control pointing at both its hint
and its message; summary wording identical to inline wording; summary links focusing a
real control without navigating or changing the hash; blur clearing one field only;
revealed-then-unchecked dropping the stale value; the phone field unlocking only when
a call is wanted; the counter reporting an over-limit paste; bad values refused field
by field with the right reason; the button locked while sending and handed back after;
three advisories informing without blocking; the confirmation echoing the values and
calling itself simulated; a second submission during the send not restarting it; the
reference reproducible across a reload and different after an edit; a refused send
reporting the failure; and no uncaught error across the whole drive.

## 4. Control arms — can these assertions go red?

Seven copies of the page, each carrying exactly one real defect re-introduced
(`tools/build-controls.py`). A control that scores like the real page would mean the
assertion for it is decorative, so the patched file's digest is pinned in the log —
run 1 pinned the untouched root `app.js` for every control, which claimed the wrong
bytes were graded; that flaw is fixed and `evidence/controls-run1.log` is kept rather
than rewritten.

| Control | Defect re-introduced | Patched bytes | Red | Score |
|---|---|---|---|---|
| `_c1` | double-submit guard deleted | app.js `3d3d1f655899f87c` | B18 | 20/21 |
| `_c2` | summary link stops focusing its field | app.js `32249c6521044a6b` | B09 | 20/21 |
| `_c3` | `novalidate` removed from the form | index.html `160986ff5fa85e20` | B03 B06 B07 B08 B09 B10 B14 | 14/21 |
| `_c4` | conditional field keeps its stale value | app.js `8c034f6a34d2f25e` | B11 | 20/21 |
| `_c5` | error painting overwrites `aria-describedby` | app.js `2918ac2697834e1a` | B07 | 20/21 |
| `_c6` | reference derived from `Math.random()` | app.js `6a2cbb7d0e5bf0d0` | B19 | 20/21 |
| `_c7` | cover fieldset loses its id | index.html `5736504aa1a40eaf` | B07 B08 | 19/21 |

Each control reddens its intended assertion and nothing else that is unrelated to it —
`_c3` is the exception by design, because a native-validation popup suppresses the
custom summary, which the six downstream assertions all depend on.

Two more assertions have a red only in run 1: `_c3`'s abort produced
`B22 FAIL | ... | 8 assertions recorded across 4 page loads` and
`B99 FAIL | harness completed every scenario | threw Cannot read properties of
undefined (reading 'dispatchEvent')`. Run 1's `check.html` is a different build
(pin `3613555ca763ab82`), which is why both logs are kept.

### What is NOT claimed

No control arm exists for B02, B04, B05, B12, B13, B15, B16, B17, B20 or B21, so their
failure modes are argued from the code and not demonstrated on a broken copy. B15 (the
button is restored after a send) did go red during development against
`app.js 046afe0f70c1cce6`, before `resetSubmit()` was written, but that run was
overwritten and is not reproducible from these artefacts — treat it as an observation,
not as evidence.

## 5. Screenshots

Every screenshot is a real capture of this page, produced by `tools/capture.sh`, which
renders the page inside an iframe whose width/height attributes *are* the viewport
(`--window-size` is not: Chrome clamps it and shaves 16px), takes two frames, and
refuses the capture unless both agree byte-for-byte. `tools/measure.sh` supplied the
heights — the error summary lands at document y 607–918 and the confirmation at
607–1009, so the crops are sized from layout rather than guessed.

| File | Viewport | State, reached by |
|---|---|---|
| `shots/desktop-1280.png` | 1280x900 | load, untouched |
| `shots/phone-390.png` | 390x844 | load, untouched |
| `shots/desktop-error.png` | 1280x1000 | clicking the real submit button on the empty form |
| `shots/phone-390-error.png` | 390x1300 | same click at phone width |
| `shots/desktop-success.png` | 1280x1224 | typing all values, checking a cover, clicking submit |
| `shots/phone-390-success.png` | 390x1400 | same drive at phone width |
| `shots/harness-verdicts.png` | 1280x800 crop | the harness page after it finished grading, cropped from `shots/_harness-full-raw.png` (1280x8400) |

The full-height capture exists because a 1280x760 window of the harness showed an
iframe, not the verdicts: the harness focuses controls inside its own iframe, which
scrolls the host page, so a short window photographs whatever the scroll landed on.
Rendering the whole document at once removes the scroll and the crop is taken from a
known document offset (the verdict block starts at y 1900, below the 1900px stage).

No state was produced by adding a class or unhiding a panel by hand.

One capture was refused before it was accepted, and that is worth recording: the
untouched page at 1280x900 produced three different digests in three attempts, and the
difference was a band at document y 773-909 where the field labels and hint text had
not been painted in one of the two frames. It was not a layout shift (a rigid-shift
search over +/-40px found no better alignment than 0,0), it was rasterisation racing the
virtual-time deadline. Raising `BUDGET` from 8000ms to 25000ms made the pair agree on
the third attempt. The same race, uncaught, would have shipped a screenshot of a
half-drawn page with exit code 0.

## How to reproduce

```bash
node --test --test-reporter=tap tests/validate.test.mjs
python tools/mutation-matrix.py
bash tools/verify.sh 1280 1900                 # real page
bash tools/verify.sh 390 844                   # real page, phone
python tools/build-controls.py
bash tools/verify.sh 1280 1900 ./_c1/index.html   # one control
bash tools/measure.sh
bash tools/capture.sh 1280 1000 shots/desktop-error.png state:error
```
