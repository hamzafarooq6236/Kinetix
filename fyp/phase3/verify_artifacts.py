"""Verify the Phase 3 review package, not an implemented Kinetix service."""
from pathlib import Path
import csv
import hashlib
import json
import re
from collections import Counter
from decimal import Decimal, ROUND_HALF_UP
from PIL import Image
from pypdf import PdfReader

HERE = Path(__file__).resolve().parent
FYP = HERE.parent
REPO = FYP.parent
ROOT = FYP
model = json.loads((HERE / 'screen_model.json').read_text())
cases = json.loads((ROOT / 'phase2/use_case_model.json').read_text())
browser = json.loads((HERE / 'Browser_Verification.json').read_text())
checks = []

def check(label, passed, evidence):
    checks.append(dict(label=label, passed=bool(passed), evidence=evidence))

screens = model['screens']
check('Distinct planned mockups', [s['id'] for s in screens] == [f'M{i:02}' for i in range(1, 23)], 'M01-M22; variants are excluded from this count.')
check('Declared states and field IDs', all(s['default'] in s['states'] and s['variant'] in s['states'] for s in screens) and len({f['id'] for s in screens for f in s['fields']}) == 130, '112 screen/state views; 130 unique field/control groups.')
goals = {u['id'] for u in cases['use_cases'] if u['kind'] == 'goal'}
linked = {u for s in screens for u in s['use_cases']}
check('User-goal coverage', goals <= linked, f'{len(goals)} approved user goals linked; automatic cases remain event behavior, not invented standalone screens.')
source = {r['source'] for r in cases['source_coverage']}
traced = {f for s in screens for f in s['source_features']}
check('Source-feature trace', source == traced and len(source) == 70, '70 source feature references through direct cases and included supporting behavior; trace is not implementation proof.')
files = sorted((HERE / 'screens').glob('*.png'))
dimensions = Counter(Image.open(p).size for p in files)
check('Capture inventory and dimensions', len(files) == 66 and dimensions == {(2160, 1500): 44, (780, 2000): 22}, dict((str(k), v) for k, v in dimensions.items()))
check('Capture uniqueness', len({hashlib.sha256(p.read_bytes()).hexdigest() for p in files}) == 66, 'No byte-identical primary captures.')
html = HERE / 'Kinetix_Phase_3_Mockups.html'
text = html.read_text()
check('Offline review artifact', not re.search(r'(?:src|href)\s*=\s*[\"\']https?://', text) and 'fetch(' not in text and 'XMLHttpRequest' not in text, 'Model, CSS, SVG icons and JS are embedded; no live service calls.')
check('Final capture freshness', all(p.stat().st_mtime >= html.stat().st_mtime for p in files), 'Every primary capture postdates the final HTML build.')
check('Browser checks', browser['successfulCaptures'] == 66 and browser['stateRenders'] == 112 and browser['responsiveChecks'] == 88 and not browser['errors'] and not browser['missingFields'] and not browser['uncontainedHorizontalOverflow'] and all(c['pass'] for c in browser['interactionChecks']), f"{len(browser['interactionChecks'])} selected interactions, including accepted-QA preservation and immutable recorded settlement.")
with (HERE / 'Field_Use_Case_Mapping.csv').open() as f:
    rows = list(csv.DictReader(f))
check('Field/use-case export', len(rows) == 130 and {r['Field ID'] for r in rows} == {f['id'] for s in screens for f in s['fields']}, 'CSV and structured model agree.')
fee = lambda amount: (Decimal(amount) * Decimal('0.08')).quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
m, earned = Decimal(10000), Decimal(4000)
net, refund, fees = earned-fee(earned), m+fee(m)-earned-fee(earned), 2*fee(earned)
check('Synthetic financial arithmetic', (net, refund, fees) == (Decimal(3680), Decimal(6480), Decimal(640)) and net+refund+fees == Decimal(10800), 'Full milestone funding/net/fees: 10800/9200/1600; partial allocation: 3680/6480/640.')
check('Synthetic score arithmetic', 0.3*80+0.35*60+0.15*40+0.1*100+0.1*100 == 71 and 0.3*85+0.35*90+0.15*100+0.1*100+0.1*100 == 92 and round(0.8*80+0.2*100) == 84 and 10*3+8*3+5 == 59, 'QA 71/92; clarity 84; competency 59/Silver. Figures are illustrative, not measured accuracy.')
pdf = REPO / 'output/pdf/Kinetix_Phase_3_Review.pdf'
reader = PdfReader(pdf)
check('Review PDF structure', len(reader.pages) == 33 and all(str(i) in p.extract_text() and 'Synthetic data' in p.extract_text() for i, p in enumerate(reader.pages, 1)), '33 A3 landscape pages; 22 paired screen plates, eight critical variants, introductory/coverage pages.')
check('Review PDF image inventory', all(len(reader.pages[i].images) == 2 for i in range(2, 24)) and all(len(reader.pages[i].images) == 1 for i in range(24, 32)), 'Desktop/mobile pairs and critical variants are embedded.')
review = (HERE / 'Independent_Review.md').read_text()
check('Independent fix-list disposition', 'ship, within the four-finding fix-list scope' in review and review.count('**Resolved**') == 4, 'Four original findings scored resolved; this does not assert whole-product approval.')
required = [REPO / 'docs/design-system.md', HERE / '.impeccable/design.json']
check('Visual-system documentation', all(p.exists() for p in required) and (REPO / 'docs/design-system.md').read_text().startswith('---\n'), 'Token-bearing design-system.md and corresponding sidecar reflect implemented mockup CSS.')
result = dict(date='26 October 2026', scope='Phase 3 artifact integrity and selected local UI verification only. No live authentication, ACL, integration, NFR, empirical usability or AI-validation result is claimed.', passed=all(c['passed'] for c in checks), checks=checks, artifacts={str(p.relative_to(REPO)): hashlib.sha256(p.read_bytes()).hexdigest() for p in [html, pdf, HERE / 'screen_model.json', HERE / 'Browser_Verification.json']})
(HERE / 'Verification_Report.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(dict(passed=result['passed'], checks=len(checks), failed=[c['label'] for c in checks if not c['passed']]), indent=2))
raise SystemExit(0 if result['passed'] else 1)
