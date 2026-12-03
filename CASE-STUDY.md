# Ridgeway House Removals — a quote form that says what it refuses, and why

**Personal demonstration project.** There is no client, no engagement, no live
deployment and no backend. The company is fictional and the page says so in four
places: the kicker above the heading, the notice under the intro, the confirmation
panel and the footer. Nothing was ever sent anywhere.

Built 2026-11-30, tested the same day and re-run 2026-12-01.

## The brief I set myself

Most portfolio form demos show a filled-in form and a green tick. That hides the
actual work: what happens when somebody types `a@b` as an email, picks a Sunday,
pastes 520 characters, checks "yes please call me" and leaves the phone box disabled,
or presses submit twice because nothing appeared to happen. A form is judged on its
error paths, and the interesting part is whether the error is *addressable* — does the
person get told which field, in words, in the same place twice (once in a summary, once
beside the control), and does a keyboard or screen-reader user get the same information
as a sighted one.

So the target was not "a working form" but:

- rules that can be reasoned about without a browser,
- every error naming its field and its reason,
- conditional fields that appear when asked for and are not demanded when not,
- a submission that cannot be double-fired,
- a reference number that is reproducible rather than decorative,
- and evidence — tests that can actually fail.

## How it is put together

| File | Lines | Role |
|---|---|---|
| `index.html` | 230 | semantic markup, `novalidate`, one live region per field |
| `styles.css` | 433 | mobile-first, three width breakpoints, 44px minimum targets |
| `validate.js` | 240 | the rules, as one pure function, UMD-wrapped so Node can require it |
| `app.js` | 352 | wiring only: reads the form, calls the rules, paints the result |
| `tests/check.html` | 466 | 21 assertions against the page, in a real browser |
| `tests/validate.test.mjs` | 201 | 27 tests of the rules, in Node, on an injected clock |

`app.js` deliberately contains no business rules. That split is what makes the rules
unit-testable without a browser, and it is why the browser harness can concentrate on
wiring — which turned out to be where the real bugs were.

## Three layers of testing

**1. Unit suite.** 27 tests, all passing, run against a fixed `TODAY`
(`new Date(2027, 0, 15)`) rather than the machine clock. A test that reads the real
today passes in December and fails in January, which is not a test, it is a calendar.

**2. Mutation matrix.** Twenty single-line lies told to `validate.js` — Sundays
treated as ordinary days, the notes cap off by one, an advisory promoted to a blocking
error, the blank-cover prompt made unreachable — each run against the real suite.
20/20 are now caught by a named test. The driver refuses to report anything if its own
preconditions fail, which matters: an earlier version of it read the spec reporter's
glyph-prefixed counts through a cp1252 pipe, matched nothing, and confidently reported
all ten mutants as SURVIVED while having read nothing at all. `--test-reporter=tap` and
a control arm that must report 27 passing tests fixed that.

Two mutants survived the first honest run, and both were real gaps:

- *M13, phone length lower bound dropped.* My "too short" case was `12345`, which the
  character whitelist rejects before the digit count is ever evaluated. The rule was
  unexercised. Added `-------` (seven symbols, passes the whitelist, fails the count)
  and `(0) 000`.
- *M07, blank-insurance prompt never fires.* Every assertion counted errors per field
  and none read the sentence, so a build that told a customer their untouched cover
  group was "not on our list" passed the whole suite. Added a test asserting the two
  messages differ.

**3. Behaviour harness.** `tests/check.html` loads the real page into an iframe whose
`width`/`height` attributes define the viewport, then drives it through four page loads:
submits it empty, reads the summary, clicks the summary links, checks and unchecks the
packing box, types a 520-character paste, submits twice during the simulated send, and
reloads to see whether the reference survives. 21 assertions, all passing at 1280, 1400,
760 and 390.

## What the browser harness found that the unit suite could not

All three defects were in the wiring, where pure-function tests have no purchase.

| Defect | Symptom | Red measurement | Fix |
|---|---|---|---|
| `aria-describedby` overwritten | painting an error replaced the hint reference, so the hint vanished at the exact moment the customer was confused | `B07 FAIL \| ... ok for 0/6 broken=fullName,email,moveDate,propertyType,boxes,insurance` | the id is now unioned with the markup baseline and restored on clear |
| cover group not addressable | the fieldset had no id, so its error appeared in the summary and never next to the radios | `B07 FAIL \| ... noElementFor=insurance` | `id="insurance"` on the fieldset, and focus handed to its first radio because a fieldset cannot take focus |
| button left on "Sending…" | a completed send never restored the label, so the page looked mid-flight forever | `B15 FAIL \| during=true/Sending… restored=true/Sending…` (observed against `app.js 046afe0f70c1cce6` during development; that log was overwritten, so this one is an observation, not an artefact — see TEST-RESULTS) | `resetSubmit()` on both promise settlements |

Each of those is now a permanent control arm (`_c5`, `_c7`, and the focus arm `_c2`),
so a regression reddens a run rather than needing someone to notice.

## Proving the harness can fail

A green harness proves nothing about itself. `tools/build-controls.py` builds seven
copies of the page, each carrying exactly one real defect, and the matrix is recorded in
`evidence/controls.log` with the patched file's digest pinned:

```
_c1  double-submit guard deleted            B18 red   20/21
_c2  summary link stops focusing its field  B09 red   20/21
_c3  novalidate removed                     7 red     14/21
_c4  conditional field keeps stale value    B11 red   20/21
_c5  error overwrites aria-describedby      B07 red   20/21
_c6  reference from Math.random()           B19 red   20/21
_c7  cover fieldset loses its id            B07+B08   19/21
```

Two honest limits are recorded rather than glossed. The first run of this matrix pinned
the untouched root `app.js` for every control, so the log claimed the wrong bytes were
graded; that is fixed, and `evidence/controls-run1.log` is kept unchanged instead of
rewritten, because it is the only surviving red for two more assertions (B22 and the
harness's own completion guard B99). And ten of the twenty-one assertions have no
control arm, so their failure modes are argued from the code and not demonstrated —
named in `evidence/TEST-RESULTS.md`.

One more instrument bug worth stating: the first version of B09 dispatched a click onto
a summary link it had just looked up. On `_c3`, where native validation suppressed the
summary, the lookup returned nothing, the harness threw, and eleven assertions went
unmeasured. A harness that dies on a defect it was supposed to report is worse than one
that reports the defect, so the lookup is now guarded and the assertion prints
`anchors=0`.

## Simulated, and labelled as simulated

There is no network request anywhere in the code — asserted, not promised (B02 counts
every `link`/`script`/`img`/`iframe` reference and requires zero remote ones and zero
`@font-face` rules; `file://` subresources do not appear in Resource Timing, so the
first version of that assertion could have measured nothing at all and was rewritten).

What is simulated:

- the send itself: a 600ms delay, then success, unless the email domain is one of a
  small refuse list, which exercises the failure path;
- the reference number: `DEMO-` plus a hash of the submitted values. It is *derived*,
  which is why B19 can assert that the same details give the same reference in a fresh
  page load and B20 that changing one value changes it;
- the confirmation: it echoes what you typed and states in its own body text that no
  email was sent and no record was created.

What is real: validation, normalisation, focus management, ARIA wiring, the double-submit
lock, the character counter, the conditional fields, and every test result quoted above.

## Result

| Layer | Result |
|---|---|
| Unit suite (`node --test`) | 27 tests, 27 pass, 0 fail |
| Mutation matrix | 20/20 killed, each with a named killer test |
| Browser harness | 21/21 at 1280, 1400, 760 and 390 |
| Control arms | 7 of 7 reddening their intended assertion |
| Screenshots | 7, each two identical frames or refused |

## Technologies

HTML5, CSS3 (grid, custom properties, `clamp()`, three width breakpoints, a
`prefers-reduced-motion` query), vanilla ES5-compatible JavaScript in a UMD module,
`node:test` for the unit layer, headless Chrome as the measurement and capture engine,
Python/Pillow only for composing showcase panels out of those captures. No framework,
no build step, no `npm install`, no network requests, no web fonts.

## What I would do next, if this were paid work

- Move the rules module behind a real endpoint and keep the same test split, so the
  browser suite tests the wiring and an integration suite tests the round trip.
- Add a visual-regression step for the error and confirmation panels; the harness proves
  behaviour, and only the screenshots prove the panels are legible.
- Put the control matrix in CI. It is cheap (seven headless runs) and it is the only
  thing standing between a future assertion and a silently decorative one.
- Revisit the 44px minimum: four declaration sites give it to buttons, the skip link,
  inline rows and the date/number/select/textarea controls, but plain text inputs get
  their height from padding and no assertion measures the result.
