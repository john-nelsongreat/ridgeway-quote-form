# Ridgeway House Removals — quote request form

**Personal demonstration project.** Ridgeway House Removals is a fictional
business invented for this build. There is no client and no engagement, the page has
no backend, and no data ever leaves the browser.

A form that shows the parts of form work that are easy to get wrong: which values
are refused and why, what the user is told between the click and the answer, and
what a keyboard and screen-reader user actually receives.

## Live demo

<https://john-nelsongreat.github.io/ridgeway-quote-form/> — the files in this
repository, served as they are. GitHub Pages performs no build here, so the page a
visitor receives is the tracked file rather than a transformation of it. Checked on
2026-12-05 against the working tree, identical on both sides: `index.html`
`25214599e4f12899`, `styles.css` `a9686d8d6aaa386f`, `app.js` `78d99895ac32c453`,
`validate.js` `c8d60e912050ea35`.

## What it looks like

Screenshots taken from the running page at the viewport sizes named, with `tools/capture.sh` in a
headless browser. The second and third frames are real states of this form, not retouched designs:
one refused submission with its findings summary painted, one accepted submission with the
confirmation panel in place of the form.

![The empty form at 1280 px wide](docs/images/desktop-1280.png)

![Refused submission: the findings summary, each entry a link to the field it refers to](docs/images/desktop-error.png)

![Accepted submission: the confirmation panel replacing the form](docs/images/desktop-success.png)

At 390 px the same page reflows to one column, with the disclosure still above the fold:

![The same page on a 390 px viewport](docs/images/phone-390.png)

The controls themselves sit below the fold in that last frame; `tools/verify.sh 390 844` asserts their
behaviour at that width rather than showing it.

## Layout

| File | Role |
|---|---|
| `index.html` | the page: fifteen controls, each with its own live message slot, and a disclosure in four places |
| `styles.css` | tokens, one measure, conditional states, three breakpoints |
| `validate.js` | **the rules** — one pure function, no DOM, UMD so Node can require it |
| `app.js` | **the wiring** — reads the DOM, paints findings, drives the simulated send |
| `tests/validate.test.mjs` | 27 unit tests against an injected clock |
| `tests/check.html` | 21 browser assertions that drive the real page |
| `tests/_c1`…`_c7` | deliberately-broken copies used to prove each assertion can fail |
| `tools/` | capture, verification, mutation and control-build scripts |
| `evidence/` | measured logs: unit run, mutation matrix, control matrix |
| `shots/` | screenshots taken from the running page |
| `showcase/` | composed portfolio cards |
| `CASE-STUDY.md` | decisions, defects found, and what the numbers mean |

## Run it

```sh
node --test --test-reporter=tap tests/validate.test.mjs  # unit suite, no dependencies
bash tools/verify.sh 1280 1900                 # behaviour harness on the real page
bash tools/verify.sh 390 844 ./_c1/index.html  # the same harness on a control copy
python tools/build-controls.py                 # rebuild the seven control copies
python tools/mutation-matrix.py                # twenty mutations, one at a time
bash tools/measure.sh                          # heights and rectangles the crops need
bash tools/capture.sh 1280 900 shots/desktop-1280.png
bash tools/capture.sh 1280 1000 shots/desktop-error.png state:error
bash tools/capture.sh 1280 1224 shots/desktop-success.png state:success
python ../showcase-card.py --out showcase/01-form-and-errors.png ...
```

Requires a locally installed Chrome or Edge and Pillow for the crops. No
`npm install`, no build step, no server — the page runs from `file://`.

## What is real and what is simulated

Real: the validation rules, the error and advisory handling, the conditional
fields, the focus management, the tests, and every screenshot.

Simulated: the submission. There is no server, and the page says so beside the
button, in the confirmation, and in the footer. The reference number is derived
from the values you typed (FNV-1a, truncated), so the same details always produce
the same reference. That determinism is asserted in `evidence/`, not just claimed.
Addresses at `.test` are refused by the simulated transport so the failure path is
reachable without inventing a backend.
