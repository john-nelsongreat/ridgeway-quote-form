#!/usr/bin/env python3
"""Mutation matrix for the quote-form rules.

Each mutant is one small, deliberate lie told to validate.js. A mutant that no
test notices is a decision the suite does not actually protect, which is a
different claim from "the suite is green".

The output is parsed from node's TAP reporter, not its default spec reporter.
The spec reporter wraps its count lines in non-ASCII glyphs, and this box
encodes a pipe as cp1252, which is how an earlier version of this driver
silently turned every mutant into "SURVIVED" while reading nothing at all. TAP
lines are ASCII, and the driver refuses to grade unless the clean copy reports
the expected test count, so a broken read now fails loudly instead of looking
like a result.

usage: python tools/mutation-matrix.py
       (run from the js-form-demo directory; writes evidence/mutation-matrix.txt)
"""
import hashlib
import io
import os
import re
import subprocess
import sys

SRC = "validate.js"
SUITE_SRC = os.path.join("tests", "validate.test.mjs")
MUTANT_DIR = os.path.join("tests", "_mutant")
MUTANT_SRC = os.path.join(MUTANT_DIR, "validate.js")
SUITE = os.path.join(MUTANT_DIR, "validate.test.mjs")
LOG = os.path.join("evidence", "mutation-matrix.txt")
EXPECTED_TESTS = 27

# (id, what the lie is, needle, replacement)
MUTANTS = [
    ("M01", "Sundays treated like any other day", "date.getDay() === 0", "date.getDay() === 6"),
    ("M02", "yesterday accepted as still in the future", "if (diffDays < 0) {", "if (diffDays < -1) {"),
    ("M03", "top-level domain made optional", r"(\.[^\s@,;.]{2,})+$", r"(\.[^\s@,;.]{2,})*$"),
    ("M04", "a digit allowed as the first character of a name", r"NAME_OK = /^[\p{L}][", r"NAME_OK = /^[\p{L}\d]["),
    ("M05", "notes cap off by one character", "notes.length > 500", "notes.length > 501"),
    ("M06", "boxes upper bound widened", "wholeNumber(data.boxes, 1, 200)", "wholeNumber(data.boxes, 1, 2000)"),
    ("M07", "the blank-insurance prompt never fires", "if (insurance === '') {", "if (insurance === 'never') {"),
    ("M08", "email returned un-normalised", "var email = str(data.email).trim().toLowerCase();", "var email = str(data.email).trim();"),
    ("M09", "packing items demanded even when unchecked", "if (packing) {", "if (true) {"),
    ("M10", "a drifted field name silently ignored", "if (KNOWN.indexOf(key) === -1) {", "if (false) {"),
    ("M11", "floors no longer required for a house or flat", "} else if (type === 'house' || type === 'flat') {", "} else if (false) {"),
    ("M12", "short-notice advisory never raised", "} else if (diffDays < 3) {", "} else if (diffDays < 0) {"),
    ("M13", "phone length lower bound dropped", "phone.replace(/\\D/g, '').length < 7 ||", "phone.replace(/\\D/g, '').length > 99 ||"),
    ("M14", "decimals accepted as whole numbers", "if (!/^-?\\d+$/.test(t)) return null;", "if (!/^-?\\d*\\.?\\d+$/.test(t)) return null;"),
    ("M15", "calendar existence check removed", "if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;", "if (false) return null;"),
    ("M16", "price hold extended past the advertised year", "diffDays > 365", "diffDays > 3650"),
    ("M17", "property type no longer checked against the list", "PROPERTY.indexOf(type) === -1", "false"),
    ("M18", "a callback request no longer needs a number", "if (wantsCallback && blank(data.phone)) {", "if (false) {"),
    ("M19", "control characters in notes accepted", "} else if (control) {", "} else if (false) {"),
    ("M20", "many-floor advisory raised as a blocking error", "find(warnings, 'warning', 'stairs',", "find(errors, 'error', 'stairs',"),
]


def sha16(path):
    with open(path, "rb") as fh:
        return hashlib.sha256(fh.read()).hexdigest()[:16]


def run_suite():
    proc = subprocess.run(
        ["node", "--test", "--test-reporter=tap", SUITE],
        capture_output=True, text=True, encoding="utf-8", errors="replace")
    return proc.stdout + proc.stderr


def parse(out):
    tests = [int(x) for x in re.findall(r"^# tests (\d+)", out, re.M)]
    fails = [int(x) for x in re.findall(r"^# fail (\d+)", out, re.M)]
    names = re.findall(r"^not ok \d+ - (.+)$", out, re.M)
    return (max(tests) if tests else None), (max(fails) if fails else None), names


def main():
    os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    out_lines = []

    def emit(line=""):
        out_lines.append(line)
        sys.stdout.buffer.write((line + "\n").encode("utf-8", "replace"))

    with io.open(SRC, encoding="utf-8") as fh:
        original = fh.read()
    emit("mutation matrix for %s (sha256 %s)" % (SRC, sha16(SRC)))
    emit("suite: %s   expected tests: %d" % (SUITE, EXPECTED_TESTS))
    emit()

    # Re-derive the graded suite from tests/validate.test.mjs on every run, so the
    # matrix can never be measured against a stale copy of the assertions.
    os.makedirs(MUTANT_DIR, exist_ok=True)
    with io.open(SUITE_SRC, encoding="utf-8") as fh:
        suite_text = fh.read()
    if suite_text.count("require('../validate.js')") != 1:
        emit("REFUSED: %s does not require('../validate.js') exactly once, so the "
             "mutant copy cannot be derived from it." % SUITE_SRC)
        return 2
    with io.open(SUITE, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(suite_text.replace("require('../validate.js')", "require('./validate.js')", 1))
    emit("graded suite derived from %s (sha256 %s)" % (SUITE_SRC, sha16(SUITE_SRC)))
    emit()

    # Needle census first: a mutant whose needle is absent or ambiguous is a
    # mutant that was never applied, and would be reported as "survived".
    problems = [m[0] for m in MUTANTS if original.count(m[2]) != 1]
    if problems:
        emit("REFUSED: needle not found exactly once for: " + ", ".join(problems))
        return 2

    # Control arm: the unmutated copy must be green, or nothing below means anything.
    with io.open(MUTANT_SRC, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(original)
    out = run_suite()
    n, f, _ = parse(out)
    if n != EXPECTED_TESTS or f != 0:
        emit("REFUSED: clean copy reported tests=%r fail=%r, expected tests=%d fail=0." % (n, f, EXPECTED_TESTS))
        emit("--- raw output ---")
        emit(out[-2000:])
        return 3
    emit("control arm: unmutated copy reports # tests %d, # fail %d (green)" % (n, f))
    emit()

    killed = 0
    for mid, why, needle, repl in MUTANTS:
        with io.open(MUTANT_SRC, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(original.replace(needle, repl, 1))
        out = run_suite()
        n, f, names = parse(out)
        if n != EXPECTED_TESTS:
            emit("%s  INVALID: run reported tests=%r (expected %d) - the harness is not reading the suite" % (mid, n, EXPECTED_TESTS))
            return 4
        if f and f > 0:
            killed += 1
            emit("%s  KILLED    %-52s by: %s" % (mid, why, "; ".join(names)))
        else:
            emit("%s  SURVIVED  %-52s (no test changed behaviour)" % (mid, why))
        emit("          needle: %s" % needle)

    # Restore, and prove the restore is byte-identical rather than trusting it.
    with io.open(MUTANT_SRC, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(original)
    same = sha16(MUTANT_SRC) == sha16(SRC)
    emit()
    emit("killed %d/%d   mutant copy restored byte-identical: %s" % (killed, len(MUTANTS), "yes" if same else "NO - CHECK %s" % MUTANT_SRC))

    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with io.open(LOG, "w", encoding="utf-8", newline="\n") as fh:
        fh.write("\n".join(out_lines) + "\n")
    emit()
    emit("log written: %s (sha256 %s)" % (LOG, sha16(LOG)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
