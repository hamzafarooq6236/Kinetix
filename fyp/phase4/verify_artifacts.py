"""Checks written-artifact consistency and the builder's financial arithmetic only."""
import csv
import hashlib
import json
import re
from decimal import Decimal
from pathlib import Path
from pypdf import PdfReader
import build_requirements as b

HERE=Path(__file__).resolve().parent
FYP=HERE.parent
REPO=FYP.parent
ROOT=FYP
checks=[]
def check(condition,label):
    if not condition:raise AssertionError(label)
    checks.append(label)

def read_csv(name):
    with (HERE/name).open(encoding='utf-8-sig',newline='') as f:return list(csv.DictReader(f))

m=json.loads((HERE/'requirements_model.json').read_text(encoding='utf-8'))
req=m['functional'];ids={r['id'] for r in req}
check(len(req)==len(ids),'Functional IDs are unique')
check({r['id'] for r in req if re.fullmatch(r'FR-0\d\d',r['id'])} >= {f'FR-{i:03}' for i in range(1,66)},'All 65 approved use cases have a primary requirement')
check({r['module'] for r in req}==set(range(1,11)),'All ten modules represented')
check(all(r['statement'].startswith('Kinetix shall ') and r['acceptance'] for r in req),'Every FR has normative statement and planned verification')
check(all(r['rules'] and r['sources'] for r in req),'Every FR has policy and source-feature provenance')
check(all(set(r['rules'])<=set(b.RULES) for r in req),'All FR policy references resolve')
check(all(set(r['use_cases'])<={c['id'] for c in b.U['use_cases']} for r in req),'All FR use-case references resolve')
check(all(set(r['screens'])<=set(b.SCREENS) for r in req),'All FR screen references resolve')
check(all(set(r['events'])<={e[0] for e in m['events']} for r in req),'All event references resolve')
scope=read_csv('Scope_Requirement_Traceability.csv')
check(len(scope)==70 and len({x['Source feature'] for x in scope})==70,'All 70 source features traced uniquely')
check(all(x['Source statement'] and x['Requirements'] and x['Use cases'] for x in scope),'Every source feature has its original statement and forward traces')
for x in scope:
    refs=set(x['Requirements'].split('; '))
    check(refs<=ids and all(x['Source feature'] in r['sources'] for r in req if r['id'] in refs),x['Source feature']+' forward/reverse consistency')
fields=read_csv('Field_Requirement_Traceability.csv')
check(len(fields)==130 and len({x['Field'] for x in fields})==130,'All 130 field/control groups traced')
check(len({x['Screen'] for x in fields})==22,'All 22 distinct mockups represented')
check(all(x['Validation requirement'] in ids for x in fields),'Every field has its exact screen-validation requirement')
check(all(set(x['Feature requirements'].split('; '))<=ids for x in fields),'Every field feature link resolves')
check(sum(len(s['states']) for s in b.S['screens'])==112,'All 112 approved states retained')
check(len(m['events'])==30 and len({e[0] for e in m['events']})==30,'Thirty unique backend events')
check(all(e[2] and e[3] and e[4] and e[5] for e in m['events']),'Each event has trigger, condition, response and exception')
check(all(any(e[0] in r['events'] for r in req) for e in m['events']),'Every backend event reaches functional requirements')
check(len(m['ai_registry'])==12 and sum(a[3]=='Agent' for a in m['ai_registry'])==3 and sum(a[3]=='Capability' for a in m['ai_registry'])==9,'Exactly three Agents and nine Capabilities')
check(set(a[0] for a in m['ai_registry'])==set(b.U['ai_coverage']),'AI inventory matches approved Phase 2')
check(all(a[4] and a[5] and 0<a[6]<1 and a[7] for a in m['ai_registry']),'Every AI entry has trigger, output, threshold and human gate')
quality=read_csv('Quality_Interface_Traceability.csv')
check(len(quality)==43 and len({x['Requirement'] for x in quality})==43,'31 quality and 12 interface requirements traced uniquely')
check(all(set(x['Business rules'].split())<=set(b.RULES) for x in quality),'Quality and interface policy references resolve')

# Actual checks of the monetary helper used in this package, not app implementation.
check(b.fee('1.0625')==Decimal('.09'),'Fee uses half-up rounding at half-cent boundary')
check(b.allocation('10000','10000')==(Decimal('9200'),Decimal('1600'),Decimal('0')),'Full release example reconciles')
check(b.allocation('10000','4000')==(Decimal('3680'),Decimal('640'),Decimal('6480')),'Partial settlement example reconciles')
check(b.allocation('10000','0')==(Decimal('0'),Decimal('0'),Decimal('10800')),'Full refund includes Client fee')
check(b.allocation('1234.56','1234.56')==(Decimal('1135.80'),Decimal('197.52'),Decimal('0')),'Minor-unit full release reconciles')
for cents in [0,1,3,99,100,106,123456,1000000]:
    base=Decimal(cents)/100
    for earned in {Decimal(0),base,(base/2).quantize(Decimal('.01'))}:
        if earned<=base:
            net,fees,refund=b.allocation(base,earned)
            check(min(net,fees,refund)>=0 and net+fees+refund==base+b.fee(base),f'Conservation base {base} earned {earned}')
for earned in ['-0.01','10000.01']:
    try:b.allocation('10000',earned)
    except ValueError:pass
    else:raise AssertionError('Out-of-range earned amount accepted')
check(True,'Invalid earned-base bounds rejected')

md=(HERE/'Kinetix_Phase_4_Requirements_Draft.md').read_text(encoding='utf-8')
html=(HERE/'Kinetix_Phase_4_Requirements_Draft.html').read_text(encoding='utf-8')
for i in range(1,9):check(f'2.{i} ' in md,f'Chapter 2 section 2.{i} present')
check(not re.search(r'(?i)\b(TODO|TBD|FIXME)\b',md),'No unresolved draft placeholders')
check('/home/hamzah' not in md and '/home/hamzah' not in html,'Reading copies contain no stale Linux paths')
check(all(x['Field'] in md for x in fields),'All field rules embedded in chapter content')
check(all(r['id'] in md for r in req),'All functional requirements in reading copy')
check(all((FYP/path).exists() for path in re.findall(r'!\[[^\]]*\]\(([^)]+)\)',md)),'All diagram image links resolve')
pdf=PdfReader(REPO/'output/pdf/Kinetix_Phase_4_Requirements_Draft.pdf')
pdftext='\n'.join(p.extract_text() for p in pdf.pages)
for page_number,page in enumerate(pdf.pages,1):
    page_text=page.extract_text()
    for match in re.finditer(r'(?m)^(?:FR-(?:\d{3}|UI-\d{2})|EV-\d{2}) .+$',page_text):
        expected='Element' if match.group().startswith('EV-') else 'Attribute'
        check(expected in page_text[match.end():],f'Page {page_number} heading stays with its table: {match.group()[:30]}')
check(all(r['id'] in pdftext for r in req),'All functional IDs present in generated PDF')
check(all(x['Field'] in pdftext for x in fields),'All field IDs present in generated PDF')
check('\u25a0' not in pdftext and '\ufffd' not in pdftext,'No black-square or replacement-glyph text in PDF')
check(all(len(p.extract_text())>60 for p in pdf.pages),'No blank PDF pages')
sources=['references/Kinetix_Revised_Scope_v2.docx','references/Final Report Template_FA_26(BSSE Program).docx','phase1/Kinetix_Phase_1_Policy_Baseline.md','phase2/use_case_model.json','phase3/screen_model.json']
report={'passed':True,'scope':'Written-artifact checks and builder arithmetic only; application and empirical evaluation not executed','checks_passed':len(checks),'functional_requirements':len(req),'backend_events':30,'quality_requirements':31,'interface_requirements':12,'scope_features':70,'use_cases':65,'screens':22,'fields':130,'states':112,'ai_functions':12,'pdf_pages':len(pdf.pages),'checks':checks,'source_sha256':{x:hashlib.sha256((FYP/x).read_bytes()).hexdigest() for x in sources}}
(HERE/'Verification_Report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k not in ['checks','source_sha256']}))
