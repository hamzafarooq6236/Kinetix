"""Small SVG diagram kit: boxes, orthogonal links, collision-free labels and a 2x PNG rasterizer."""
import html
import json
import re
import subprocess
from pathlib import Path

from PIL import ImageFont

ROOT = Path(__file__).parent
OUT = ROOT / "diagrams" / "core"
OUT.mkdir(parents=True, exist_ok=True)
TEAL, INK = "#086b63", "#000"
WIDTH, HEIGHT, MIN_TEXT = 6.5 * 72, 7.5 * 72, 7  # largest figure and smallest text in the document, in points
BOLD, ITALIC, DASH = ' font-weight="700"', ' font-style="italic"', ' stroke-dasharray="5 3"'
_fonts = {}


def text_width(s, size, bold=False):
    f = _fonts.setdefault(bold, ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf" if bold else "C:/Windows/Fonts/arial.ttf", 100))
    return f.getlength(s) * size / 100


def wrap(s, width, size, bold=False):
    lines = []
    for part in s.split("\n"):
        line = ""
        for word in part.split(" "):
            if line and text_width(f"{line} {word}", size, bold) > width:
                lines.append(line)
                line = word
            else:
                line = f"{line} {word}" if line else word
        lines.append(line)
    return lines


def _hit(a, b, pad=0.0):
    return a[0] < b[2] + pad and b[0] < a[2] + pad and a[1] < b[3] + pad and b[1] < a[3] + pad


class Diagram:
    def __init__(self, name, size=12, pad=14):
        self.name, self.size, self.pad = name, size, pad
        self.parts, self.boxes, self.texts, self.segs, self.later, self.problems = [], {}, [], [], [], []

    # text ---------------------------------------------------------------
    def text(self, x, y, s, size=None, bold=False, anchor="start", color=INK, italic=False, owner=None):
        """y is the baseline."""
        size = size or self.size
        w = text_width(s, size, bold)
        left = x - (w / 2 if anchor == "middle" else w if anchor == "end" else 0)
        self.texts.append(((left, y - size * 0.78, left + w, y + size * 0.22), s, owner))
        self.parts.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" text-anchor="{anchor}" fill="{color}"{BOLD if bold else ""}{ITALIC if italic else ""}>{html.escape(s)}</text>')

    # boxes --------------------------------------------------------------
    def box(self, name, x, y, w, h, dashed=False, radius=0, fill="#fff", stroke=INK, width=1.2, key=True):
        if key:
            self.boxes[name] = (x, y, x + w, y + h)
        dash = DASH if dashed else ""
        self.parts.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"{dash}/>')

    def label_box(self, name, x, y, w, h, title, lines=(), **kw):
        """A box with a centred bold title and centred plain lines."""
        self.box(name, x, y, w, h, **kw)
        rows = [(t, True) for t in wrap(title, w - 12, self.size + 0.5, True)] + [(t, False) for s in lines for t in wrap(s, w - 12, self.size)]
        step = self.size + 3.5
        top = y + (h - step * len(rows)) / 2 + self.size * 0.95
        for i, (t, bold) in enumerate(rows):
            self.text(x + w / 2, top + i * step, t, self.size + 0.5 if bold else self.size, bold, "middle", owner=name)
        if step * len(rows) > h - 4:
            self.problems.append(f"text does not fit in {name}")

    def line(self, pts, dashed=False, color=INK, width=1.1, owner=None):
        for p, q in zip(pts, pts[1:]):
            self.segs.append((min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]), max(p[1], q[1]), owner))
        d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        self.parts.append(f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{width}"{DASH if dashed else ""}/>')

    # links --------------------------------------------------------------
    def _route(self, a, b, sa, sb, ta, tb, via):
        A, B = self.boxes[a], self.boxes[b]
        horizontal = sa in "EW"
        if not sb:
            sb = {"E": "W", "W": "E", "N": "S", "S": "N"}[sa]
        lo_hi = (1, 3) if horizontal else (0, 2)

        def edge(box, side):
            return {"E": box[2], "W": box[0], "N": box[1], "S": box[3]}[side]

        def along(box, side, t):
            i, j = (1, 3) if side in "EW" else (0, 2)
            return box[i] + t * (box[j] - box[i])
        if {sa, sb} in ({"E", "W"}, {"N", "S"}) and via is None:
            lo, hi = max(A[lo_hi[0]], B[lo_hi[0]]), min(A[lo_hi[1]], B[lo_hi[1]])
            if hi - lo > 12:
                c = lo + (0.5 if ta is None else ta) * (hi - lo)
                return [(edge(A, sa), c), (edge(B, sb), c)] if horizontal else [(c, edge(A, sa)), (c, edge(B, sb))]
        ta, tb = 0.5 if ta is None else ta, 0.5 if tb is None else tb
        pa, pb = along(A, sa, ta), along(B, sb, tb)
        start = (edge(A, sa), pa) if horizontal else (pa, edge(A, sa))
        end = (edge(B, sb), pb) if sb in "EW" else (pb, edge(B, sb))
        if horizontal and sb in "EW":
            m = via if via is not None else (start[0] + end[0]) / 2
            return [start, (m, start[1]), (m, end[1]), end]
        if not horizontal and sb in "NS":
            m = via if via is not None else (start[1] + end[1]) / 2
            return [start, (start[0], m), (end[0], m), end]
        return [start, (end[0], start[1]) if horizontal else (start[0], end[1]), end]

    def link(self, a, b, sa, sb=None, ta=None, tb=None, via=None, pts=None, kind="none", ma="", mb="", label="", dashed=False, color=INK, size=None, lw=150, read=False):
        """read adds the UML triangle that shows the reading direction of the label, from a to b. kind: none, arrow (at b), both, composition/aggregation (diamond at a), generalization (triangle at a), crow (ERD ends from ma, mb)."""
        pts = pts or self._route(a, b, sa, sb, ta, tb, via)
        pts = [p for i, p in enumerate(pts) if i == 0 or abs(p[0] - pts[i - 1][0]) + abs(p[1] - pts[i - 1][1]) > 0.5]
        owner = f"{a}-{b}-{label}"
        self.line(pts, dashed, color, owner=owner)
        self._cap(pts[0], pts[1], {"composition": "fd", "aggregation": "d", "generalization": "tri", "both": "arrow", "crow": ma}.get(kind), color)
        self._cap(pts[-1], pts[-2], {"arrow": "arrow", "both": "arrow", "crow": mb}.get(kind), color)
        if kind != "crow":
            size = size or self.size
            for m, p, q, d in ((ma, pts[0], pts[1], 18 if kind in ("composition", "aggregation") else 4), (mb, pts[-1], pts[-2], 9 if kind in ("arrow", "both") else 4)):
                if m:
                    self.later.append(("end", m, p, q, d, size, owner, False))
            if label:
                self.later.append(("mid", label, pts, None, lw, size, owner, read))
        return pts

    def _cap(self, p, q, kind, color):
        if not kind:
            return
        L = abs(p[0] - q[0]) + abs(p[1] - q[1])
        u = ((q[0] - p[0]) / L, (q[1] - p[1]) / L)
        n = (-u[1], u[0])

        def at(along, side):
            return f"{p[0] + u[0] * along + n[0] * side:.1f},{p[1] + u[1] * along + n[1] * side:.1f}"
        if kind in ("fd", "d"):
            self.parts.append(f'<polygon points="{at(0, 0)} {at(8, 5)} {at(16, 0)} {at(8, -5)}" fill="{color if kind == "fd" else "#fff"}" stroke="{color}" stroke-width="1.1"/>')
        elif kind == "tri":
            self.parts.append(f'<polygon points="{at(0, 0)} {at(14, 8)} {at(14, -8)}" fill="#fff" stroke="{color}" stroke-width="1.2"/>')
        elif kind == "arrow":
            self.parts.append(f'<polyline points="{at(9, 5)} {at(0, 0)} {at(9, -5)}" fill="none" stroke="{color}" stroke-width="1.3"/>')
        else:  # crow's foot: one bar or circle for the minimum, bar or foot for the maximum
            lo, hi = (kind.split("..") * 2)[:2] if ".." in kind else (kind, kind)
            many = hi not in ("1",)
            if many:
                self.parts.append(f'<path d="M{at(0, 6)} L{at(11, 0)} L{at(0, -6)}" fill="none" stroke="{color}" stroke-width="1.1"/>')
            else:
                self.parts.append(f'<path d="M{at(7, 6)} L{at(7, -6)}" stroke="{color}" stroke-width="1.1"/>')
            if lo == "0":
                c = at(16, 0).split(",")
                self.parts.append(f'<circle cx="{c[0]}" cy="{c[1]}" r="4" fill="#fff" stroke="{color}" stroke-width="1.1"/>')
            else:
                self.parts.append(f'<path d="M{at(14, 6)} L{at(14, -6)}" stroke="{color}" stroke-width="1.1"/>')

    # labels are placed last, at the first position that touches nothing ----
    def _free(self, r):
        return not any(_hit(r, b, 1) for b in self.boxes.values()) and not any(_hit(r, t[0], 1.5) for t in self.texts) and not any(_hit(r, s[:4], 1) for s in self.segs)

    def _place(self, lines, size, spots, owner):
        step, w = size + 2, max(text_width(s, size) for s in lines)
        h = step * len(lines) - 2
        for x, y, ax, ay in spots:  # the rectangle's anchor point: ax/ay are 0, 0.5 or 1
            left, top = x - ax * w, y - ay * h
            if self._free((left, top, left + w, top + h)):
                for i, s in enumerate(lines):
                    self.text(left + w / 2, top + i * step + size * 0.8, s, size, anchor="middle", owner=owner)
                return True
        return False

    def place_labels(self):
        for kind, s, p, q, d, size, owner, read in sorted(self.later, key=lambda i: i[0]):
            spots = []
            if kind == "end":
                ux, uy = (q[0] > p[0]) - (q[0] < p[0]), (q[1] > p[1]) - (q[1] < p[1])
                for k in (d, d + 5, d + 12, d + 20):
                    if ux:
                        spots += [(p[0] + ux * k, p[1] - 3, 0 if ux > 0 else 1, 1), (p[0] + ux * k, p[1] + 3, 0 if ux > 0 else 1, 0)]
                    else:
                        spots += [(p[0] + 4, p[1] + uy * k, 0, 0 if uy > 0 else 1), (p[0] - 4, p[1] + uy * k, 1, 0 if uy > 0 else 1)]
                if not self._place([s], size, spots, owner):
                    self.problems.append(f"no room for {s} ({owner})")
                continue
            segs = sorted(zip(p, p[1:]), key=lambda e: -(abs(e[0][0] - e[1][0]) + abs(e[0][1] - e[1][1])))
            for group in [[e] for e in segs] if read else [segs]:
                (x1, y1), (x2, y2) = group[0]
                flat, t = abs(y1 - y2) < 0.5, s
                if read:
                    t = f"{s}\u00a0\u25ba" if flat and x2 > x1 else f"\u25c4\u00a0{s}" if flat else f"{s}\u00a0{chr(0x25bc) if y2 > y1 else chr(0x25b2)}"
                width = min(d, abs(x1 - x2) - 8) if flat and abs(x1 - x2) > 70 else d
                if text_width(t, size) > width:  # keep a guard together on its own line
                    t = t.replace(" [", "\n[")
                if self._place(wrap(t, width, size), size, self._middle(group), owner):
                    break
            else:
                self.problems.append(f"no room for label {s} ({owner})")

    @staticmethod
    def _middle(segs):
        spots = []
        for (x1, y1), (x2, y2) in segs:
            for t in (0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82):
                x, y = x1 + t * (x2 - x1), y1 + t * (y2 - y1)
                spots += [(x, y - 3, 0.5, 1), (x, y + 3, 0.5, 0)] if abs(y1 - y2) < 0.5 else [(x + 4, y, 0, 0.5), (x - 4, y, 1, 0.5)]
        return spots

    def save(self, frame=None, strict=True):
        self.place_labels()
        xs = [b[0] for b in self.boxes.values()] + [t[0][0] for t in self.texts] + [s[0] for s in self.segs]
        ys = [b[1] for b in self.boxes.values()] + [t[0][1] for t in self.texts] + [s[1] for s in self.segs]
        xe = [b[2] for b in self.boxes.values()] + [t[0][2] for t in self.texts] + [s[2] for s in self.segs]
        ye = [b[3] for b in self.boxes.values()] + [t[0][3] for t in self.texts] + [s[3] for s in self.segs]
        p = self.pad
        x0, y0, x1, y1 = min(xs) - p, min(ys) - p, max(xe) + p, max(ye) + p
        if frame:  # UML frame with its name in the corner tab
            tab = text_width(frame, self.size, True) + 22
            x1 = max(x1, x0 + tab + 20)
            y0 -= 30
            self.parts.insert(0, f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{x1 - x0:.1f}" height="{y1 - y0:.1f}" fill="none" stroke="#000"/><path d="M{x0:.1f} {y0 + 22:.1f} h{tab - 8:.1f} l8 -8 v-14" fill="none" stroke="#000"/><text x="{x0 + 8:.1f}" y="{y0 + 15:.1f}" font-size="{self.size}" font-weight="700">{html.escape(frame)}</text>')
            x0, y0, x1, y1 = x0 - 3, y0 - 3, x1 + 3, y1 + 3
        self.problems += self._check()
        smallest = min([float(t) for t in re.findall(r'font-size="([\d.]+)"', "".join(self.parts))]) * min(WIDTH / (x1 - x0), HEIGHT / (y1 - y0))
        if smallest < MIN_TEXT:
            self.problems.append(f"smallest text is {smallest:.2f} points")
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0:.1f} {y0:.1f} {x1 - x0:.1f} {y1 - y0:.1f}" width="{x1 - x0:.0f}" height="{y1 - y0:.0f}" font-family="Arial, sans-serif"><rect x="{x0:.1f}" y="{y0:.1f}" width="100%" height="100%" fill="#fff"/>{"".join(self.parts)}</svg>'
        (OUT / f"{self.name}.svg").write_text(svg, encoding="utf-8")
        print(f"{self.name}: {x1 - x0:.0f} x {y1 - y0:.0f}, {smallest:.2f} pt" + "".join(f"\n   ! {m}" for m in self.problems))
        return self.problems

    def _check(self):
        bad = []
        for i, (r, s, owner) in enumerate(self.texts):
            bad += [f"text '{s}' overlaps '{t[1]}'" for t in self.texts[i + 1:] if _hit(r, t[0], -1)]
            bad += [f"text '{s}' touches box {n}" for n, b in self.boxes.items() if n != owner and _hit(r, b, -1)]
            bad += [f"line {g[4]} runs through text '{s}'" for g in self.segs if _hit(r, g[:4], -0.5)]
        for g in self.segs:
            bad += [f"line {g[4]} crosses box {n}" for n, b in self.boxes.items() if _hit((g[0], g[1], g[2] + .01, g[3] + .01), b, -2)]
        cross = [(g, k) for i, g in enumerate(self.segs) for k in self.segs[i + 1:] if g[4] != k[4] and _hit((g[0], g[1], g[2] + .01, g[3] + .01), k[:4], 3)]
        bad += [f"lines cross: {g[4]} and {k[4]}" for g, k in cross]
        return bad


def rasterize(names=None):
    """Renders every SVG to PNG at 2x with the Chromium that Playwright already installed."""
    files = [str(OUT / f"{n}.svg") for n in names] if names else [str(p) for p in sorted(OUT.glob("*.svg"))]
    script = """
const fs = require('fs'); const { chromium } = require('@playwright/test');
(async () => { const b = await chromium.launch({ executablePath: process.argv[2] }); const p = await b.newPage({ deviceScaleFactor: 2 });
for (const f of JSON.parse(process.argv[1])) { const s = fs.readFileSync(f, 'utf8'); await p.setContent('<style>body{margin:0}svg{display:block}</style>' + s);
await p.locator('svg').screenshot({ path: f.replace('.svg', '.png') }); } await b.close(); })().catch(e => { console.error(e); process.exit(1); });"""
    chrome = max((Path.home() / "AppData/Local/ms-playwright").glob("chromium-*/chrome-win*/chrome.exe"))
    subprocess.run(["node", "-e", script, json.dumps(files), str(chrome)], cwd=ROOT.parent.parent / "kinetix", check=True)
