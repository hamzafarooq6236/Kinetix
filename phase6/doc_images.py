"""Prepares screenshots and recorded test output for the report."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
OUT = HERE / "content/img"
OUT.mkdir(parents=True, exist_ok=True)

def crop(name, out, top=0, bottom=None):
    im = Image.open(HERE / f"screens/{name}.png").convert("RGB")
    im.crop((0, top, im.width, min(bottom or im.height, im.height))).save(OUT / f"{out}.png", optimize=True)

for n in "signin register-client profile-freelancer passport dashboard-client dashboard-freelancer notifications talent opportunities admin-identity admin-evidence ai-registry ai-calls".split():
    crop(n, n)
crop("brief", "brief-1", 0, 1330); crop("brief", "brief-2", 1330)
crop("prd-review", "prd-1", 0, 1240); crop("prd-review", "prd-2", 1240)
crop("audit", "audit", 0, 1050)
mobile = [Image.open(HERE / f"screens/mobile-{m}.png").convert("RGB") for m in "brief prd talent opportunities passport ai".split()]
for k in (0, 3):
    sheet = Image.new("RGB", (1230, 864), "#ccd8d5")
    for i, im in enumerate(mobile[k:k + 3]):
        sheet.paste(im, (10 + i * 410, 10))
    sheet.save(OUT / f"mobile-{k // 3 + 1}.png")

def terminal(lines, out):
    font, bold = (ImageFont.truetype(f"C:/Windows/Fonts/{f}", 22) for f in ("consola.ttf", "consolab.ttf"))
    sheet = Image.new("RGB", (1700, 30 * len(lines) + 40), "#16282b")
    draw = ImageDraw.Draw(sheet)
    for i, line in enumerate(lines):
        done = line.strip().startswith(("Tests", "Test Files", "12 passed"))
        draw.text((24, 20 + 30 * i), line[:138], font=bold if done else font, fill="#8fe3b5" if done else "#e6efec")
    sheet.save(OUT / f"{out}.png", optimize=True)

unit = [l.rstrip().replace("✓", "√").replace("tests/", "") for l in (HERE / "vitest.txt").read_text(encoding="utf-8").splitlines() if l.strip()]
end = next(i for i, l in enumerate(unit) if "Duration" in l)
start = next(i for i, l in enumerate(unit) if "Test Files" in l)
terminal(["> npm test", *unit[start - 24:start], "", *unit[start:end + 1]], "run-vitest")
browser = [l.rstrip() for l in (HERE / "playwright.txt").read_text(encoding="utf-8").splitlines() if l.strip() and "WebServer" not in l and "Warning" not in l and "trace-warnings" not in l]
last = next(i for i, l in enumerate(browser) if " passed (" in l)
terminal(["> npm run test:e2e", *(l.replace("tests\\e2e\\journey.spec.ts", "journey.spec.ts") for l in browser[:last + 1])], "run-playwright")
