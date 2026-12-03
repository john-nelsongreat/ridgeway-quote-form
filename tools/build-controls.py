#!/usr/bin/env python3
"""Build the deliberately-broken control copies under tests/.

A green harness on its own proves nothing about the harness. Each control here is
one real defect re-introduced into a full copy of the page - the guard deleted,
the focus dropped, novalidate removed - so the assertion that is supposed to catch
it has to go red on that copy and stay green on the real one. Two of the controls
(M-C5, M-C7 equivalents) are the exact defects the first run of this harness found,
kept as permanent regression arms.

usage: python tools/build-controls.py
"""
import io
import os
import shutil

FILES = ["index.html", "styles.css", "app.js", "validate.js"]

# name -> list of (file, needle, replacement)
CONTROLS = {
    "_c1": [("app.js",
             "if (sending) return;                     // the guard, not a courtesy",
             "/* the double-submit guard, deliberately removed */")],
    "_c2": [("app.js", "          stop.focus();", "          void 0;")],
    "_c3": [("index.html", ' method="get" novalidate', ' method="get"')],
    "_c4": [("app.js", "if (!on) { input.value = ''; }",
             "if (!on) { /* the typed count, deliberately kept */ }")],
    "_c5": [("app.js", "if (box && box.id) addDescribed(input, box.id);",
             "if (box && box.id) input.setAttribute('aria-describedby', box.id);")],
    "_c6": [("app.js", "return 'DEMO-' + hash.toString(36).toUpperCase().slice(0, 6);",
             "return 'DEMO-' + Math.random().toString(36).slice(2, 8).toUpperCase();")],
    "_c7": [("index.html",
             '<fieldset class="field field-radios" id="insurance" aria-describedby="insurance-hint">',
             '<fieldset class="field field-radios" aria-describedby="insurance-hint">')],
}


def main():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    os.chdir(here)

    # Read every source, then check every needle, then write. A patch that misses
    # would otherwise leave a "control" that is just the real page, and its green
    # score would read as a broken assertion.
    sources = {}
    for name in FILES:
        with io.open(name, encoding="utf-8") as fh:
            sources[name] = fh.read()

    for ctrl, patches in CONTROLS.items():
        for fname, needle, repl in patches:
            n = sources[fname].count(needle)
            if n != 1:
                raise SystemExit("REFUSED: in %s, needle found %d times (want 1): %s"
                                 % (fname, n, needle[:70]))
            if needle == repl:
                raise SystemExit("REFUSED: replacement equals needle in %s" % ctrl)

    for ctrl, patches in CONTROLS.items():
        target_dir = os.path.join("tests", ctrl)
        if os.path.isdir(target_dir):
            shutil.rmtree(target_dir)
        os.makedirs(target_dir)
        texts = dict(sources)
        for fname, needle, repl in patches:
            texts[fname] = texts[fname].replace(needle, repl, 1)
        for fname in FILES:
            with io.open(os.path.join(target_dir, fname), "w", encoding="utf-8", newline="\n") as fh:
                fh.write(texts[fname])
        print("built tests/%s from %d patched file(s)" % (ctrl, len({p[0] for p in patches})))

    print("baseline copies are byte-identical apart from the listed patch")


if __name__ == "__main__":
    main()
