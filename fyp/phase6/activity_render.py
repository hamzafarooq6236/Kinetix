"""Renders the activity DSL in activity_specs*.py to UML activity diagrams (SVG, then PNG).

DSL, one line each:
  @UC-01 Title | tag          tag: done, partial or design
  = Actor | Kinetix*2         swimlanes, each with 1 or more columns, lettered a, b, c...
  a Action text               action in column a, joined to the previous step
  a ? [guard]                 decision; the guard belongs to the main flow
  > c [guard] A ; @d B ; end  side branch of that decision: actions, then end, merge/back to a named merge, or :n
  : n                         continue here the side branch that ended with :n
  a <m>                       merge node named m
  & b One / c Two             fork, parallel actions, join
  a .                         final node
  # text                      report paragraph
"""
import html, re, subprocess, sys
from pathlib import Path
from PIL import ImageFont

ROOT = Path(__file__).parent
OUT = ROOT / "diagrams" / "activity"
W, HEAD, GAP, PAD, FS, LH, GS, GLH = 1040, 70, 20, 10, 18, 22, 16, 18
MAXW, MAXH, MINPT = 6.5 * 72, 6.9 * 72, 7  # space for a figure in the document and its smallest text, in points
font = {s: ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", s) for s in (FS, GS)}
INK, LINE = "#193236", "#33565a"

def wrap(text, width, size):
    lines = [""]
    for w in text.split():
        t = (lines[-1] + " " + w).strip()
        if font[size].getlength(t) <= width or not lines[-1]: lines[-1] = t
        else: lines.append(w)
    return lines

def parse(text):
    out = []
    for raw in text.strip().splitlines():
        s = raw.strip()
        if not s: continue
        if s[0] == "@":
            head, tag = s[1:].rsplit("|", 1); uid, title = head.strip().split(" ", 1)
            out.append(dict(id=uid, title=title.strip(), tag=tag.strip(), steps=[], text=""))
        elif s[0] == "=":
            out[-1]["lanes"] = [(n.strip().split("*")[0], int(n.strip().split("*")[1]) if "*" in n else 1) for n in s[1:].split("|")]
        elif s[0] == "#": out[-1]["text"] += (" " if out[-1]["text"] else "") + s[1:].strip()
        else: out[-1]["steps"].append(s)
    return out

def side_guard(e, cw):
    a, b = e[:2]; room = cw / 2 + 60 if e[3] == "rejoin" else min(abs(a["x"] - b["x"]) - (a["w"] + b["w"]) / 2 - 18, cw - 40)
    return wrap(f"[{e[2]}]", room, GS)

main_guard = lambda e, cw, bw: wrap(f"[{e[2]}]", cw - bw / 2 - 16, GS)

def build(d):
    ncol = sum(n for _, n in d["lanes"]); cw = W / ncol; bw = min(cw - 26, 300)
    col = lambda c: ord(c) - 97
    nodes, edges, used, merges, late, open_ = [], [], set(), {}, [], {}
    def add(kind, c, row, text=""):
        assert 0 <= c < ncol, (d["id"], "column", c)
        while (c, row) in used: row += 1
        used.add((c, row))
        lines = wrap(text, bw - 20, FS) if text else []
        h = {"action": len(lines) * LH + 14, "init": 24, "final": 28}.get(kind, 30)
        nodes.append(dict(kind=kind, x=(c + .5) * cw, c=c, row=row, lines=lines, w=bw if kind == "action" else h, h=h)); return nodes[-1]
    prev, row, guard, dec = None, 0, "", None
    first = d["steps"][0]
    start = [col(p.strip()[0]) for p in first[2:].split(" / ")] if first[0] == "&" else [col(first[0])]
    prev = add("init", sum(start) / len(start), 0)
    def join(n):
        nonlocal prev, guard
        if prev: edges.append((prev, n, guard, "main"))
        prev, guard = n, ""
    for k, s in enumerate(d["steps"]):
        if s[0] == ":": assert prev is None, (d["id"], s); prev = open_.pop(s[1:].strip()); continue
        row = prev["row"] + 1 if prev and prev["kind"] != "decision" or s[0] != ">" else row
        if s[0] == ">":
            m = re.match(r"> (\w) \[(.+?)\] ?(.*)", s); c, g, rest = col(m[1]), m[2], [p.strip() for p in m[3].split(";") if p.strip()]
            last, r, lab = dec, dec["row"], g; end = rest.pop()
            for i, p in enumerate(rest):
                mm = re.match(r"@(\w) (.*)", p)
                if mm: c, p = col(mm[1]), mm[2]
                n = add("action", c, r, p); assert i or n["row"] == r, (d["id"], "side cell taken", s)
                edges.append((last, n, lab, "side" if last is dec else "main")); last, lab, r = n, "", n["row"] + 1
            if end == "end":
                n = add("final", c, r); edges.append((last, n, lab, "side" if last is dec else "main"))
            elif end[0] == ":": assert rest, (d["id"], s); open_[end[1:]] = last
            else: late.append((last, end, lab, c, r))
        elif s[0] == "&":
            parts = [(col(p.strip()[0]), p.strip()[2:]) for p in s[2:].split(" / ")]
            cs = [c for c, _ in parts]
            while any((x, row) in used for x in range(min(cs), max(cs) + 1)): row += 1
            b1 = dict(kind="bar", x=(sum(cs) / len(cs) + .5) * cw, c=sum(cs) / len(cs), row=row, w=(max(cs) - min(cs)) * cw + 90, h=8, lines=[], x0=min(cs), x1=max(cs)); nodes.append(b1)
            join(b1); acts = [add("action", c, row + 1, t) for c, t in parts]
            assert all(a["row"] == row + 1 for a in acts), (d["id"], s)
            b2 = {**b1, "row": row + 2}; nodes.append(b2)
            for c in range(int(min(cs)), int(max(cs)) + 1): used |= {(c, row), (c, row + 2)}
            for a in acts: edges += [(b1, a, "", "bar"), (a, b2, "", "bar")]
            prev = b2
        else:
            c, rest = col(s[0]), s[2:]
            if rest.startswith("?"):  # leave room for the side branches on the decision's own row
                sides = [col(t[2]) for t in d["steps"][k + 1:k + 3] if t[0] == ">"]
                while any((x, row) in used for q in sides for x in range(min(q, c), max(q, c) + 1)): row += 1
                n = add("decision", c, row); join(n); dec = n; guard = rest[1:].strip()[1:-1]
            elif rest.startswith("<"):  # rejoining flows cross this whole row
                while any(r == row for _, r in used): row += 1
                n = add("merge", c, row); merges[rest[1:-1]] = n; join(n)
            elif rest == ".": n = add("final", c, row); join(n); prev = None
            else: join(add("action", c, row, rest))
    for last, name, lab, c, r in late:
        assert name in merges, (d["id"], "merge", name); edges.append((last, merges[name], lab, "rejoin", c))
    assert prev is None and not open_, (d["id"], "unfinished flow")
    # Every decision has two or more different guards, every fork has its join, and every node leads on to a final node.
    for n in nodes:
        out = [e for e in edges if e[0] is n]; guards = [e[2] for e in out]
        assert (n["kind"] == "final") == (not out), (d["id"], "dead end", n["lines"])
        assert n["kind"] != "decision" or len(out) > 1 and all(guards) and len(set(guards)) == len(out), (d["id"], "guards", guards)
        assert n["kind"] == "init" or any(e[1] is n for e in edges), (d["id"], "unreachable", n["lines"])
    # Vertical positions: row centres are as close as the nodes, the guards and the elbows between them permit.
    rows, mid = max(n["row"] for n in nodes) + 1, []
    tall = lambda r: max([n["h"] / 2 for n in nodes if n["row"] == r] + [0])
    above = [max([len(side_guard(e, cw)) * GLH + 3 for e in edges if e[0]["row"] == r and e[2] and e[3] != "main"] + [0]) for r in range(rows)]
    for r in range(rows):
        into = [e for e in edges if e[3] == "main" and e[1]["row"] == r]; bent = any(e[0]["x"] != e[1]["x"] for e in into)
        top = max(tall(r), above[r]); y = mid[-1] + tall(r - 1) + max(GAP + tall(r), (GAP if bent else 5) + above[r]) if mid else HEAD + 14 + top
        for e in into:
            if e[2]: y = max(y, mid[e[0]["row"]] + e[0]["h"] / 2 + len(main_guard(e, cw, bw)) * GLH + (GAP / 2 + 5 + top if bent else max(9 + e[1]["h"] / 2, 4 + above[r])))
        mid.append(y)
    for n in nodes: n["y"] = mid[n["row"]]; n["top"] = n["y"] - max(tall(n["row"]), above[n["row"]])
    height = mid[-1] + tall(rows - 1) + 16
    return nodes, edges, height, cw, bw, ncol

def svg(d):
    nodes, edges, H, cw, bw, ncol = build(d); p = []
    T = lambda x, y, t, s=FS, a="middle", b=400, f=INK: p.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{s}" font-weight="{b}" text-anchor="{a}" fill="{f}">{html.escape(t)}</text>')
    p.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W+2}" height="{H+2:.0f}" viewBox="-1 -1 {W+2} {H+2:.0f}" font-family="Segoe UI, Noto Sans, Arial, sans-serif"><defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1 9 5 1 9" fill="none" stroke="{LINE}" stroke-width="1.6"/></marker></defs>')
    p.append(f'<rect x="-1" y="-1" width="{W+2}" height="{H+2:.0f}" fill="#fff"/><rect width="{W}" height="{H:.0f}" fill="none" stroke="{INK}" stroke-width="1.5"/>')
    T(12, 24, f'activity {d["id"]} {d["title"]}', 17, "start", 700)
    p.append(f'<path d="M0 34H{W}M0 {HEAD-6}H{W}" stroke="{INK}" stroke-width="1.2"/><rect y="34" width="{W}" height="{HEAD-40}" fill="#e8f1ed" stroke="{INK}"/>')
    x = 0
    for i, (name, n) in enumerate(d["lanes"]):
        if i: p.append(f'<path d="M{x:.1f} 34V{H:.0f}" stroke="{INK}" stroke-width="1.2"/>')
        T(x + n * cw / 2, HEAD - 17, name, 18, b=700); x += n * cw
    segs, labels = [], []
    def flow(pts):
        pts = [q for i, q in enumerate(pts) if not i or q != pts[i - 1]]
        p.append('<path d="M' + "L".join(f"{a:.1f} {b:.1f}" for a, b in pts) + f'" fill="none" stroke="{LINE}" stroke-width="1.6" marker-end="url(#a)"/>'); segs.extend((*a, *b) for a, b in zip(pts, pts[1:]))
    def note(x, y, lines, anchor):
        w = max(font[GS].getlength(l) for l in lines); x0 = x if anchor == "start" else x - w if anchor == "end" else x - w / 2
        labels.append((x0, y, x0 + w, y + len(lines) * GLH))
        for i, l in enumerate(lines): T(x, y + 15 + i * GLH, l, GS, anchor, f="#245a79")
    for e in edges:
        a, b, g, kind = e[:4]; g = f"[{g}]" if g else ""
        ax, ay, bx, by = a["x"], a["y"], b["x"], b["y"]
        if kind == "side":
            s = 1 if bx > ax else -1; x0 = ax + s * a["w"] / 2; x1 = bx - s * b["w"] / 2
            flow([(x0, ay), (x1, by)])
            lines = side_guard(e, cw); note(x0 + s * 5, ay - len(lines) * GLH - 3, lines, "start" if s > 0 else "end")
        elif kind == "rejoin":
            cx = (e[4] + .5) * cw; s = 1 if cx > bx else -1; xe = bx + s * b["w"] / 2
            if a["kind"] == "decision":
                q = 1 if cx > ax else -1; x0 = ax + q * a["w"] / 2; flow([(x0, ay), (cx, ay), (cx, by), (xe, by)])
                lines = side_guard(e, cw); note(x0 + q * 5, ay - len(lines) * GLH - 3, lines, "start" if q > 0 else "end")
            else: flow([(cx, ay + (a["h"] / 2 if by > ay else -a["h"] / 2)), (cx, by), (xe, by)])
        elif kind == "bar":
            x = ax if a["kind"] != "bar" else bx; flow([(x, ay + a["h"] / 2), (x, by - b["h"] / 2)])
        else:
            y0, y1 = ay + a["h"] / 2, by - b["h"] / 2
            if abs(ax - bx) < 1: flow([(ax, y0), (bx, y1)])
            else: m = b["top"] - GAP / 2; flow([(ax, y0), (ax, m), (bx, m), (bx, y1)])
            if g: lines = main_guard(e, cw, bw); note(ax + 9, y0 + 1, lines, "start")
    for n in nodes:
        x, y, w, h, k = n["x"], n["y"], n["w"], n["h"], n["kind"]
        if k == "action":
            p.append(f'<rect x="{x-w/2:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h}" rx="14" fill="#f2f8f5" stroke="#086b63" stroke-width="1.5"/>')
            for i, l in enumerate(n["lines"]): T(x, y - h / 2 + 7 + 17 + i * LH, l)
        elif k in ("decision", "merge"): p.append(f'<path d="M{x} {y-h/2}L{x+w/2} {y}L{x} {y+h/2}L{x-w/2} {y}Z" fill="#fff" stroke="{INK}" stroke-width="1.6"/>')
        elif k == "bar": p.append(f'<rect x="{x-w/2:.1f}" y="{y-h/2:.1f}" width="{w:.1f}" height="{h}" fill="{INK}"/>')
        elif k == "init": p.append(f'<circle cx="{x}" cy="{y}" r="12" fill="{INK}"/>')
        else: p.append(f'<circle cx="{x}" cy="{y}" r="13" fill="#fff" stroke="{INK}" stroke-width="1.8"/><circle cx="{x}" cy="{y}" r="7.5" fill="{INK}"/>')
    p.append("</svg>"); warn = []
    # Self-check: no flow crosses a node, no guard covers a node or leaves the frame, and the text stays readable in the document.
    for n in nodes:
        l, r, t, b = n["x"] - n["w"] / 2 + 3, n["x"] + n["w"] / 2 - 3, n["y"] - n["h"] / 2 + 3, n["y"] + n["h"] / 2 - 3
        if any(max(s[0], s[2]) > l and min(s[0], s[2]) < r and max(s[1], s[3]) > t and min(s[1], s[3]) < b for s in segs): warn.append(f"flow crosses {' '.join(n['lines'])[:30] or n['kind']}")
        if any(x1 > l and x0 < r and y1 > t and y0 < b for x0, y0, x1, y1 in labels): warn.append(f"guard covers {' '.join(n['lines'])[:30] or n['kind']}")
    for i, (x0, y0, x1, y1) in enumerate(labels):
        if x0 < 2 or x1 > W - 2: warn.append("guard leaves frame")
        if any(x1 > q[0] and x0 < q[2] and y1 > q[1] and y0 < q[3] for q in labels[i + 1:]): warn.append("guards overlap")
        if any(max(s[0], s[2]) > x0 + 1 and min(s[0], s[2]) < x1 - 1 and max(s[1], s[3]) > y0 + 4 and min(s[1], s[3]) < y1 - 3 for s in segs): warn.append("flow crosses guard")
    pt = GS * min(MAXW / (W + 2), MAXH / (H + 2))
    if pt < MINPT: warn.append(f"text {pt:.2f} pt, height {H:.0f}")
    return "\n".join(p), warn, pt

def main():
    import activity_specs as S
    specs = sorted(parse(S.TEXT), key=lambda d: d["id"]); OUT.mkdir(parents=True, exist_ok=True); bad, pts = 0, {}
    for d in specs:
        s, warn, pts[d["id"]] = svg(d); (OUT / f'{d["id"]}.svg').write_text(s, encoding="utf-8")
        if warn: bad += 1; print(d["id"], sorted(set(warn)))
    browser = next((Path.home() / "AppData/Local/ms-playwright").glob("chromium_headless_shell-*/*/*headless*shell.exe"))
    js = """const {chromium}=require(process.argv[1]);const fs=require('fs'),path=require('path');(async()=>{const dir=process.argv[2],b=await chromium.launch({executablePath:process.argv[3]}),p=await b.newPage({deviceScaleFactor:2});
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.svg'))){const s=fs.readFileSync(path.join(dir,f),'utf8');const [,w,h]=s.match(/width="(\\d+)" height="(\\d+)"/);await p.setViewportSize({width:+w,height:+h});await p.setContent('<style>*{margin:0}svg{display:block}</style>'+s);await p.screenshot({path:path.join(dir,f.replace('.svg','.png'))})}await b.close()})()"""
    subprocess.run(["node", "-e", js, str(ROOT.parent.parent / "kinetix/node_modules/playwright"), str(OUT), str(browser)], check=True)
    status = {"done": "This use case is implemented in increment 1.", "partial": "This use case is partly implemented in increment 1.", "design": "This use case is designed only and is not implemented in increment 1."}
    md = ["### Use Cases Without an Activity Diagram", S.TRIVIAL.strip()]
    for d in specs:
        t = f'{d["id"]} {d["title"]}'
        md += [f"### Activity Diagram: {t}", f'{d["text"]} {status[d["tag"]]}'.strip(), f'![Activity diagram for {t}](../diagrams/activity/{d["id"]}.png)']
    (ROOT / "content").mkdir(exist_ok=True); (ROOT / "content/ch3_activity.md").write_text("\n\n".join(md) + "\n", encoding="utf-8")
    print(len(specs), "diagrams,", bad, f"with warnings, smallest text {min(pts.values()):.2f} pt in", min(pts, key=pts.get))

if __name__ == "__main__": main()
