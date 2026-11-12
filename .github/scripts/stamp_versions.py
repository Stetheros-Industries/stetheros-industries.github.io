"""Stamp every link to the site's own stylesheet and scripts with a short hash of that file.

Browsers and GitHub Pages keep copies of assets/style.css and js/*.js for a while. A link
such as js/catalog.js?v=3f9a1c2e changes whenever the file changes, so visitors always get
the current file, and files that did not change stay cached. Run from the site folder:

    python3 .github/scripts/stamp_versions.py

The site-files workflow runs it after every push that changes a stylesheet or script.
Prints the pages it changed.
"""
import hashlib, os, re, sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "."
SKIP = {".git", "node_modules", "item", "contractors_pages"}
REF = re.compile(r'((?:href|src)="((?:\.\./)*|/)((?:assets/[\w.-]+\.css)|(?:js/[\w.-]+\.js)))(?:\?v=[^"]*)?"')
_hash = {}


def digest(rel):
    if rel not in _hash:
        path = os.path.join(ROOT, rel)
        _hash[rel] = hashlib.sha1(open(path, "rb").read()).hexdigest()[:8] if os.path.exists(path) else None
    return _hash[rel]


def stamp(text):
    def sub(m):
        h = digest(m.group(3))
        return f'{m.group(1)}?v={h}"' if h else m.group(0)
    return REF.sub(sub, text)


changed = []
for dirpath, dirs, files in os.walk(ROOT):
    dirs[:] = [d for d in dirs if d not in SKIP and not d.startswith(".")]
    for f in files:
        if not f.endswith(".html"):
            continue
        p = os.path.join(dirpath, f)
        old = open(p, encoding="utf-8").read()
        new = stamp(old)
        if new != old:
            open(p, "w", encoding="utf-8").write(new)
            changed.append(os.path.relpath(p, ROOT))
for c in changed:
    print(c)
print(f"{len(changed)} page(s) stamped", file=sys.stderr)
