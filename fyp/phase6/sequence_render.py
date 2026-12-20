"""Draws every sequence diagram as SVG and PNG, contact sheets and content/ch3_sequence.md. Run: python sequence_render.py"""
import html
import json
import re
import subprocess
from pathlib import Path

from PIL import Image, ImageFont

from sequence_check import ENTITIES, UI, check, parse
from sequence_specs import EXTERNAL, SPECS

HERE = Path(__file__).parent
OUT = HERE / "diagrams" / "sequence"
FONTS = {b: ImageFont.truetype(f"C:/Windows/Fonts/arial{'bd' if b else ''}.ttf", 160) for b in (False, True)}
SIZE, LINE = 16, 17
TALL, SIZES = [], []
INK, SOFT, TEAL, PALE = "#193236", "#4e6263", "#086b63", "#e1f1ea"


def width(text, bold=False, size=SIZE):
    return FONTS[bold].getlength(text) * size / 160


def wrap(text, limit, bold=False, size=SIZE):
    lines = [""]
    for word in text.split(" "):
        trial = f"{lines[-1]} {word}".strip()
        if lines[-1] and width(trial, bold, size) > limit:
            lines.append(word)
        else:
            lines[-1] = trial
    return lines


def title_lines(name, human, limit):
    if name == human:
        return wrap(name, limit, True)
    if name in EXTERNAL.values():
        return ["«actor»", *wrap(name, limit - 16, True)]
    if name == UI:
        return [":Kinetix", "Interface"]
    text = name if ":" in name else ":" + name
    if width(text, True) <= limit - 16:
        return [text]
    lines = [""]
    for part in re.findall(r"\w+:|:?[A-Z][a-z]+", text):
        if lines[-1] and width(lines[-1] + part, True) > limit - 16:
            lines.append(part)
        else:
            lines[-1] += part
    return lines


def draw(spec, total=None):
    uid, name, _, human, _, _ = spec
    people, steps = parse(spec)
    n = len(people)
    total = total or max(620, 1000 if n >= 7 else 960 if n == 6 else 900 if n == 5 else 760)
    # Neighbouring lifelines stand far enough apart for the longest word between them; spare width is shared equally.
    need = [104] * (n - 1)
    for _, a, b, label in steps:
        if a in people and b in people and abs(people.index(a) - people.index(b)) == 1:
            i = min(people.index(a), people.index(b))
            need[i] = max(need[i], 26 + max(width(w) for w in label.split()), 104 + 40 * (label == "«create»"))
    part = [max(width(w, True) for w in (p.split() if " " in p else re.findall(r"\w+:|:?[A-Z][a-z]+", p))) + 24 for p in people]
    need = [max(g, (part[i] + part[i + 1]) / 2 + 12) for i, g in enumerate(need)]
    edge = 66
    total = max(total, round(sum(need) + 2 * edge))
    spare = (total - 2 * edge - sum(need)) / (n - 1)
    gaps = [g + spare for g in need]
    x = {p: edge + sum(gaps[:i]) for i, p in enumerate(people)}
    half = {}
    out, bars, life = [], [], {}

    def text(px, py, s, anchor="middle", bold=False, color=INK, size=SIZE, halo=True):
        extra = ' paint-order="stroke" stroke="#fff" stroke-width="5" stroke-linejoin="round"' if halo else ""
        out.append(f'<text x="{px:.1f}" y="{py:.1f}" font-size="{size}" font-weight="{700 if bold else 400}" text-anchor="{anchor}" fill="{color}"{extra}>{html.escape(s)}</text>')

    heads = {}
    for i, p in enumerate(people):
        room = min([2 * edge - 20, *gaps[max(0, i - 1):i + 1]]) - 8
        heads[p] = title_lines(p, human, room)
        w = max(width(t, True) for t in heads[p])
        half[p] = max(min(room, w + 20), w + 12) / 2
    rows = max(len(h) for h in heads.values())
    top = 38
    foot = top + (58 if human else 0) + rows * LINE + 16
    # An object that receives a create message before any other message appears where it is created.
    first = {}
    for kind, a, b, _ in steps:
        for p in (a, b):
            if kind in ("call", "return", "create") and p not in first:
                first[p] = "create" if kind == "create" and p == b else "use"

    def head(p, bottom):
        h = len(heads[p]) * LINE
        if p == human:
            cx, cy = x[p], bottom - h - 50
            out.append(f'<g stroke="{INK}" stroke-width="1.8" fill="none"><circle cx="{cx}" cy="{cy}" r="8"/><path d="M{cx} {cy + 8}v18M{cx - 14} {cy + 14}h28M{cx} {cy + 26}l-11 16M{cx} {cy + 26}l11 16"/></g>')
        else:
            w = 2 * half[p]
            out.append(f'<rect x="{x[p] - w / 2:.1f}" y="{bottom - h - 10}" width="{w:.1f}" height="{h + 10}" fill="{PALE if p.split(":")[-1] not in ENTITIES else "#fff"}" stroke="{INK}" stroke-width="1.5"/>')
        for i, line in enumerate(heads[p]):
            text(x[p], bottom - h - 5 + (i + 0.8) * LINE, line, bold=line != "«actor»", halo=False)
        life[p] = bottom

    for p in people:
        if first[p] == "use":
            head(p, foot)

    y, active, frames = foot + 14, [], []
    fragments = []

    def close(until):
        while active and until(active[-1]):
            p, start, _ = active.pop()
            bars.append((p, start, max(y - 4, start + 10), sum(a[0] == p for a in active)))

    def offset(p):
        return 5 * sum(a[0] == p for a in active)

    def speaker(i):
        return next((t[1] for t in steps[i:] if t[0] in ("call", "return", "create")), None)

    def answered(i, caller, called):
        """True when `called` still returns to `caller` before it is called again."""
        for t in steps[i + 1:]:
            if t[:3] == ("call", caller, called):
                return False
            if t[:3] == ("return", called, caller):
                return True
        return False

    def span(i):
        """Edges of the fragment opened at step i."""
        level, inside = 0, set()
        for t in steps[i:]:
            level += {"open": 1, "end": -1}.get(t[0], 0)
            if level == 0:
                break
            if t[0] in ("call", "return", "create"):
                inside |= {t[1], t[2]}
        order = [p for p in people if p in inside]
        return order[0], order[-1]

    selves = {a: 70 + min(210, width(label)) for kind, a, b, label in steps if kind == "call" and a == b}
    if not human:
        active.append((people[0], y, "long"))
        y += 6
    for at, (kind, a, b, label) in enumerate(steps):
        # A bar without an explicit return ends when a class below it in the call stack speaks.
        voice = speaker(at)
        if voice:
            close(lambda s: s[2] == "short" and s[0] != voice)
        if kind == "open":
            y += 12
            first_p, last_p = span(at)
            inset = 7 * len(frames)
            l, rr = max(8 + inset, x[first_p] - half[first_p] - 26 + inset), min(total - 8 - inset, x[last_p] + half[last_p] + 26 - inset)
            rr = min(total - 8 - inset, max(rr, l + 230, x[last_p] + selves.get(last_p, 0)))
            l = max(8 + inset, min(l, rr - 230))
            frames.append({"kind": a, "top": y, "left": l, "right": rr, "guards": []})
            fragments.append(frames[-1])
            lines = wrap(label, rr - l - 66, size=16)
            frames[-1]["guards"].append((y, lines))
            y += 10 + LINE * len(lines)
            continue
        if kind == "else":
            y += 12
            lines = wrap(label, frames[-1]["right"] - frames[-1]["left"] - 20, size=16)
            frames[-1]["guards"].append((y, lines))
            y += 6 + LINE * len(lines)
            continue
        if kind == "end":
            y += 12
            frames.pop()["bottom"] = y
            y += 6
            continue
        if a == b:
            lines = wrap(label, min(210, total - x[a] - 62))
            y += max(LINE * len(lines) - 6, 14)
            sx = x[a] + 5 + offset(a)
            block = y - (LINE * len(lines)) / 2 + LINE * 0.8
            for i, line in enumerate(lines):
                text(sx + 38, block + i * LINE, line, "start")
            out.append(f'<path d="M{sx} {y - 9}h30v18h-24" fill="none" stroke="{INK}" stroke-width="1.5" marker-end="url(#call)"/>')
            y += 22
            continue
        left, right = sorted((x[a], x[b]))
        new = kind == "create" and first[b] == "create" and b not in life
        lines = wrap(label, right - left - 22 - (half[b] if new else 0))
        y += LINE * len(lines) + 4
        if new:
            h = len(heads[b]) * LINE + 10
            y += max(0, h / 2 - LINE)
            head(b, y + h / 2)
        direction = 1 if x[b] > x[a] else -1
        x1 = x[a] + direction * (5 if a != human else 0)
        x2 = x[b] - direction * (half[b] if new else 5 if b != human else 0)
        for i, line in enumerate(lines):
            text((x1 + x2) / 2, y - 6 - (len(lines) - 1 - i) * LINE, line, color=SOFT if kind == "return" else INK)
        dash = "" if kind == "call" else ' stroke-dasharray="7 4"'
        out.append(f'<path d="M{x1:.1f} {y:.1f}H{x2:.1f}" fill="none" stroke="{INK}" stroke-width="1.5"{dash} marker-end="url(#{"call" if kind == "call" else "back"})"/>')
        if kind == "call":
            active.append((b, y, "long" if answered(at, a, b) and b.split(":")[-1] not in ENTITIES else "short"))
        elif kind == "return" and not answered(at, b, a):
            close(lambda s: any(t[0] == a for t in active))
        if new:
            y += (len(heads[b]) * LINE + 10) / 2
        y += 7
    y += 10
    close(lambda s: True)
    bottom = y + 8
    back = [f'<rect x="1" y="1" width="{total - 2}" height="{bottom + 20:.0f}" fill="#fff" stroke="{INK}" stroke-width="1.5"/>']
    heading = f"sd {uid} {name}"
    w = width(heading, True, 16) + 34
    back.append(f'<path d="M1 1H{w:.0f}V18L{w - 12:.0f} 30H1Z" fill="{PALE}" stroke="{INK}" stroke-width="1.5"/><text x="12" y="21" font-size="16" font-weight="700" fill="{INK}">{html.escape(heading)}</text>')
    for p in people:
        back.append(f'<path d="M{x[p]:.1f} {life[p]:.1f}V{bottom:.1f}" stroke="{SOFT}" stroke-width="1.2" stroke-dasharray="6 5"/>')
    seen = set()
    for p, start, end, level in bars:
        if (p, start) not in seen:
            seen.add((p, start))
            back.append(f'<rect x="{x[p] - 5 + 5 * level:.1f}" y="{start:.1f}" width="10" height="{end - start:.1f}" fill="#fff" stroke="{INK}" stroke-width="1.3"/>')
    front = []
    for f in fragments:
        l, r = f["left"], f["right"]
        front.append(f'<rect x="{l:.1f}" y="{f["top"]:.1f}" width="{r - l:.1f}" height="{f["bottom"] - f["top"]:.1f}" fill="none" stroke="{TEAL}" stroke-width="1.5"/>')
        front.append(f'<path d="M{l:.1f} {f["top"]:.1f}h48v13l-8 8h-40z" fill="{PALE}" stroke="{TEAL}" stroke-width="1.5"/><text x="{l + 8:.1f}" y="{f["top"] + 15:.1f}" font-size="14" font-weight="700" fill="{INK}">{f["kind"]}</text>')
        for i, (gy, lines) in enumerate(f["guards"]):
            if i:
                front.append(f'<path d="M{l:.1f} {gy:.1f}H{r:.1f}" stroke="{TEAL}" stroke-width="1.3" stroke-dasharray="8 5"/>')
            for j, line in enumerate(lines):
                front.append(f'<text x="{l + (58 if not i else 12):.1f}" y="{gy + 15 + j * LINE:.1f}" font-size="16" font-style="italic" fill="{TEAL}" paint-order="stroke" stroke="#fff" stroke-width="5" stroke-linejoin="round">{html.escape(line)}</text>')
    marks = f'<defs><marker id="call" markerWidth="11" markerHeight="10" refX="10" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0 0L11 5L0 10Z" fill="{INK}"/></marker><marker id="back" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto" markerUnits="userSpaceOnUse"><path d="M1 1L10 6L1 11" fill="none" stroke="{INK}" stroke-width="1.5"/></marker></defs>'
    height = int(bottom + 22)
    if height / total > 6.9 / 6.5 and total < 1060:
        return draw(spec, min(1060, int(height * 6.5 / 6.9) + 4))
    # Smallest text is 16 px; at 6.5 by 6.9 inches it must stay at 7 points or larger.
    if 16 * min(468 / total, 496.8 / height) < 7:
        TALL.append(f"{uid} {height}/{total}")
    SIZES.append((round(16 * min(468 / total, 496.8 / height), 2), uid))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{total}" height="{height}" viewBox="0 0 {total} {height}" font-family="Arial, sans-serif">{marks}{"".join(back)}{"".join(front)}{"".join(out)}</svg>'
    (OUT / f"{uid}.svg").write_text(svg, encoding="utf-8")


RASTER = """
const { chromium } = require('@playwright/test'), fs = require('fs'), path = require('path');
(async () => {
  const dir = process.argv[1], browser = await chromium.launch({ executablePath: process.argv[3] });
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  for (const id of JSON.parse(process.argv[2])) {
    await page.setContent('<style>body{margin:0}svg{display:block}</style>' + fs.readFileSync(path.join(dir, id + '.svg'), 'utf8'));
    await page.locator('svg').screenshot({ path: path.join(dir, id + '.png') });
  }
  await browser.close();
})();
"""


def main():
    check()
    OUT.mkdir(parents=True, exist_ok=True)
    for spec in SPECS:
        draw(spec)
    assert not TALL, f"text below 7 points at 6.5 by 6.9 inches: {TALL}"
    print("smallest text", min(SIZES), "pt")
    ids = [s[0] for s in SPECS]
    # The Chromium already installed is older than the one this Playwright version looks for.
    browser = next((Path.home() / "AppData/Local/ms-playwright").glob("chromium_headless_shell-*/*/chrome-headless-shell.exe"))
    subprocess.run(["node", "-e", RASTER, str(OUT), json.dumps(ids), str(browser)], cwd=HERE.parent.parent / "kinetix", check=True)
    text = []
    for uid, name, built, _, description, _ in SPECS:
        status = {True: "This use case is implemented in increment 1.", False: "This use case is designed only and is not yet implemented.", "part": "This use case is partly implemented in increment 1."}[built]
        text.append(f"### Sequence Diagram: {uid} {name}\n\n{description} {status}\n\n![Sequence diagram for {uid} {name}](../diagrams/sequence/{uid}.png)\n")
    (HERE / "content").mkdir(exist_ok=True)
    (HERE / "content" / "ch3_sequence.md").write_text("\n".join(text), encoding="utf-8")
    for sheet in range(0, len(ids), 6):
        images = [Image.open(OUT / f"{i}.png") for i in ids[sheet:sheet + 6]]
        images = [i.resize((900, round(900 * i.height / i.width))) for i in images]
        heights = [max(i.height for i in images[r:r + 3]) for r in range(0, len(images), 3)]
        canvas = Image.new("RGB", (2740, sum(heights) + 20 * len(heights)), "#999")
        y = 0
        for r, h in enumerate(heights):
            for c, image in enumerate(images[r * 3:r * 3 + 3]):
                canvas.paste(image, (c * 920, y))
            y += h + 20
        canvas.save(OUT / f"sequence_sheet_{sheet // 6 + 1}.jpg", quality=88)
    print(len(ids), "diagrams drawn")


if __name__ == "__main__":
    main()
