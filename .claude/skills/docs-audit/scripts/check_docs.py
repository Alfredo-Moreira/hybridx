#!/usr/bin/env python3
"""Mechanical checks for this repo's Markdown docs. Stdlib only. Read-only.

Usage: check_docs.py [REPO_ROOT]
Prints one finding per line as `LEVEL path:line: message`, then a summary.
Exit code: 0 = no errors (warnings allowed), 1 = errors found.

Checks
  frontmatter  docs are plain Markdown: no YAML front matter
  links        relative Markdown links resolve to a file, and #anchors exist
  status       docs/**.md have a **Status:** line right after the title
  mermaid      docs that should carry a diagram contain a ```mermaid fence,
               and no mermaid fence is empty or left unclosed
  adr          ADR file names, titles, Status/Date lines, MADR sections, index table
  index        docs/README.md (if it exists) links every doc

Scope: docs/**, root *.md, and the project's own skills in .claude/skills/.
Third-party skills (listed in skills-lock.json) are skipped.
"""
import json
import re
import sys
import unicodedata
from fnmatch import fnmatch
from pathlib import Path

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
FINDINGS = []

ADR_DIR = "docs/architecture/decisions"
ADR_STATUSES = ("Proposed", "Accepted", "Rejected", "Deprecated", "Superseded by")
ADR_SECTIONS = ("## Context and problem statement", "## Considered options", "## Decision outcome")
ADR_NON_RECORDS = {"README.md", "template.md"}

# Docs that may skip the **Status:** line. Keep short; every entry is a deliberate exception.
STATUS_EXEMPT = {"docs/README.md"}

# Docs expected to contain at least one ```mermaid diagram (glob patterns, repo-relative).
MERMAID_EXPECTED = ["docs/architecture/*.md"]
MERMAID_EXEMPT = set()


def report(level, path, line, msg):
    FINDINGS.append((level, f"{path}:{line}", msg))


def rel(p):
    return p.relative_to(ROOT).as_posix()


def fences(text):
    """Yield (start_line, info_string, body_lines, closed) for each fenced block."""
    lines = text.split("\n")
    i = 0
    while i < len(lines):
        m = re.match(r"^\s*(`{3,}|~{3,})\s*([\w+-]*)", lines[i])
        if not m:
            i += 1
            continue
        marker, info, start = m.group(1), m.group(2).lower(), i + 1
        body, i, closed = [], i + 1, False
        while i < len(lines):
            if re.match(r"^\s*" + re.escape(marker[0]) + "{" + str(len(marker)) + r",}\s*$", lines[i]):
                closed = True
                break
            body.append(lines[i])
            i += 1
        yield start, info, body, closed
        i += 1


def strip_code(text):
    """Blank out fenced blocks and inline code (keeping line count) so links in code are ignored."""
    lines = text.split("\n")
    for start, _, body, closed in fences(text):
        end = start + len(body) + (1 if closed else 0)
        for n in range(start - 1, min(end, len(lines))):
            lines[n] = ""
    return "\n".join(re.sub(r"`[^`]*`", "", l) for l in lines)


def slugify(heading):
    """GitHub-style anchor slug."""
    h = re.sub(r"<[^>]+>", "", heading).strip().lower()
    h = re.sub(r"[*_`]|\[([^\]]*)\]\([^)]*\)", lambda m: m.group(1) or "", h)
    h = "".join(c for c in h if c in " -_" or unicodedata.category(c)[0] in "LN")
    return h.replace(" ", "-")


_anchor_cache = {}


def anchors(path):
    if path not in _anchor_cache:
        seen, result = {}, set()
        for line in strip_code(path.read_text(encoding="utf-8")).split("\n"):
            m = re.match(r"^#{1,6}\s+(.*?)\s*#*\s*$", line)
            if not m:
                continue
            s = slugify(m.group(1))
            n = seen.get(s, 0)
            seen[s] = n + 1
            result.add(s if n == 0 else f"{s}-{n}")
        result.update(re.findall(r'<a\s+(?:name|id)="([^"]+)"', path.read_text(encoding="utf-8")))
        _anchor_cache[path] = result
    return _anchor_cache[path]


def check_links(md):
    text = strip_code(md.read_text(encoding="utf-8"))
    for i, line in enumerate(text.split("\n"), 1):
        for target in re.findall(r"\]\(<?([^)\s>]+)>?(?:\s+\"[^\"]*\")?\)", line):
            if re.match(r"^[a-z][a-z0-9+.-]*:", target):  # http:, https:, mailto:
                continue
            path_part, _, frag = target.partition("#")
            dest = md if not path_part else (md.parent / path_part).resolve()
            if not dest.exists():
                report("ERROR", rel(md), i, f"broken link: {target}")
            elif frag and dest.suffix == ".md" and frag not in anchors(dest):
                report("ERROR", rel(md), i, f"missing anchor #{frag} in {rel(dest)}")


def check_front_matter(md):
    if md.read_text(encoding="utf-8").startswith("---\n"):
        report("ERROR", rel(md), 1, "YAML front matter found; docs are plain Markdown (move metadata to the Status line)")


def check_status(md):
    r = rel(md)
    if r in STATUS_EXEMPT or r.startswith(ADR_DIR + "/"):
        return  # ADRs are checked by check_adrs
    lines = md.read_text(encoding="utf-8").split("\n")
    head = [l for l in lines if l.strip()][:4]
    if not head or not head[0].startswith("# "):
        report("WARN", r, 1, "first line is not a '# Title' heading")
    if not any(re.match(r"^(?:>\s*|-\s*)?\*\*Status:\*\*\s+\S", l) for l in head[1:]):
        report("ERROR", r, 1, "no '**Status:**' line right after the title")


def check_mermaid(md):
    r = rel(md)
    text = md.read_text(encoding="utf-8")
    found = False
    for start, info, body, closed in fences(text):
        if info != "mermaid":
            continue
        found = True
        if not closed:
            report("ERROR", r, start, "mermaid fence is never closed")
        elif not any(l.strip() for l in body):
            report("ERROR", r, start, "empty mermaid block")
    if not found and r not in MERMAID_EXEMPT and any(fnmatch(r, g) for g in MERMAID_EXPECTED):
        if not r.startswith(ADR_DIR + "/"):
            report("WARN", r, 1, "expected a ```mermaid diagram in this doc")


def check_adrs():
    ddir = ROOT / ADR_DIR
    if not ddir.is_dir():
        return
    readme = ddir / "README.md"
    index = readme.read_text(encoding="utf-8") if readme.exists() else ""
    rows = dict(re.findall(r"^\|\s*\[(\d{4})\]\([^)]*\)\s*\|[^|]*\|\s*([^|]+?)\s*\|", index, re.M))
    files = sorted(p for p in ddir.glob("*.md") if p.name not in ADR_NON_RECORDS)
    if files and not readme.exists():
        report("ERROR", ADR_DIR, 1, "ADRs exist but there is no README.md index")
    numbers = []
    for f in files:
        m = re.match(r"^(\d{4})-[a-z0-9-]+\.md$", f.name)
        if not m:
            report("ERROR", rel(f), 1, "ADR file name must be NNNN-kebab-title.md")
            continue
        num = m.group(1)
        numbers.append(int(num))
        lines = f.read_text(encoding="utf-8").split("\n")
        if not lines[0].startswith(f"# {num}. "):
            report("ERROR", rel(f), 1, f"title must start with '# {num}. '")
        status = next((l for l in lines[:8] if l.startswith("- **Status:**")), None)
        if not status:
            report("ERROR", rel(f), 3, "missing '- **Status:**' line")
        else:
            value = status.split("**Status:**", 1)[1].strip()
            if not value.startswith(ADR_STATUSES):
                report("ERROR", rel(f), 3, f"unknown status '{value}'")
            if value.startswith("Superseded by") and not re.search(r"\]\(\d{4}-[a-z0-9-]+\.md\)", value):
                report("ERROR", rel(f), 3, "'Superseded by' must link the replacing ADR")
            idx = rows.get(num)
            if readme.exists() and idx is None:
                report("ERROR", rel(readme), 1, f"ADR {num} missing from index table")
            elif idx is not None and value.split()[0] != idx.split()[0]:
                report("ERROR", rel(readme), 1, f"ADR {num} status mismatch: file '{value}' vs index '{idx}'")
        if not any(re.match(r"^- \*\*Date:\*\* \d{4}-\d{2}-\d{2}$", l) for l in lines[:8]):
            report("ERROR", rel(f), 4, "missing '- **Date:** YYYY-MM-DD' line")
        for sec in ADR_SECTIONS:
            if not any(l.strip().lower() == sec.lower() for l in lines):
                report("WARN", rel(f), 1, f"missing MADR section '{sec}'")
        if any(re.search(r"\{[A-Z][^}]*\}", l) for l in lines):
            report("WARN", rel(f), 1, "template placeholder '{...}' left in the ADR")
    for num in rows:
        if int(num) not in numbers:
            report("ERROR", rel(readme), 1, f"index lists {num} but no file exists")
    if numbers and numbers != list(range(1, max(numbers) + 1)):
        report("WARN", ADR_DIR, 1, f"ADR numbers are not contiguous: {numbers}")


def check_index():
    """If docs/README.md exists, it links every doc except individual ADRs (indexed in their own README)."""
    index = ROOT / "docs/README.md"
    if not index.exists():
        return
    linked = {(index.parent / t).resolve()
              for t in re.findall(r"\]\(<?([^)#\s>]+)", strip_code(index.read_text(encoding="utf-8")))}
    for md in sorted((ROOT / "docs").rglob("*.md")):
        r = rel(md)
        if md == index or (r.startswith(ADR_DIR + "/") and Path(r).name not in {"README.md"}):
            continue
        if md.resolve() not in linked:
            report("WARN", "docs/README.md", 1, f"index doesn't link {r}")


def third_party_skills():
    """Skill folders installed with `npx skills` (listed in skills-lock.json). They're
    overwritten on `npx skills update`, so we don't lint them."""
    lock = ROOT / "skills-lock.json"
    if not lock.exists():
        return set()
    return set(json.loads(lock.read_text(encoding="utf-8")).get("skills", {}))


def main():
    docs = sorted((ROOT / "docs").rglob("*.md")) if (ROOT / "docs").is_dir() else []
    targets = docs + sorted(ROOT.glob("*.md"))
    skills_dir = ROOT / ".claude/skills"
    if skills_dir.is_dir():
        vendored = third_party_skills()
        targets += sorted(p for p in skills_dir.rglob("*.md")
                          if p.relative_to(skills_dir).parts[0] not in vendored)
    for md in targets:
        check_links(md)
        check_mermaid(md)
        if not rel(md).startswith(".claude/"):
            check_front_matter(md)  # SKILL.md files need front matter; docs don't
        if md in docs:
            check_status(md)
    check_adrs()
    check_index()
    for level, where, msg in FINDINGS:
        print(f"{level} {where}: {msg}")
    errors = sum(1 for f in FINDINGS if f[0] == "ERROR")
    print(f"\n{len(targets)} files checked: {errors} error(s), {len(FINDINGS) - errors} warning(s)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
