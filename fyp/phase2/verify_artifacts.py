"""Document/model integrity audit, not an implementation test suite."""
from pathlib import Path
import csv, json, re, math
from xml.etree import ElementTree as ET
from PIL import Image
from pypdf import PdfReader

HERE=Path(__file__).resolve().parent
FYP=HERE.parent
REPO=FYP.parent
ROOT=FYP
m=json.loads((HERE/'use_case_model.json').read_text())
u={x['id']:x for x in m['use_cases']}; a={x['id']:x for x in m['actors']}
checks=[]
def check(condition, message):
    if not condition: raise AssertionError(message)
    checks.append(message)

check(len(u)==65 and len(u)==len(m['use_cases']), '65 unique stable case IDs')
check(sum(x['kind']=='goal' for x in u.values())==55, '55 user goals and 10 supporting/event behaviors')
check(set(a)=={f'A{i:02d}' for i in range(1,10)}, '9 actor IDs, including abstract common roles')
for id,x in u.items():
    check(all(x.get(f) for f in ['name','rules','preconditions','main_flow','alternatives','postconditions']),f'{id}: complete behavior fields')
    check(set(x['actors'])<=set(a),f'{id}: actor references resolve')
    check(all(re.fullmatch(r'R(?:0[1-9]|1[0-9]|2[0-4])',r) for r in x['rules']),f'{id}: policy references resolve')

ancestors={}
for id in a:
    chain=[];n=id
    while a[n]['parent']:
        n=a[n]['parent'];check(n not in chain,'Actor inheritance acyclic at '+id);chain.append(n)
    ancestors[id]=set(chain)
check(ancestors['A06']=={'A02'},'Admin inherits only shared account access')
check(ancestors['A04']=={'A03','A02'} and ancestors['A05']=={'A03','A02'},'Client and Freelancer share marketplace/account behavior')
check(not any(x['name'] in ['System','Timer','Scheduler','Ledger'] for x in a.values()),'No invented internal mechanism actors')

rels={(r['kind'],r['source'],r['target']):r for r in m['relationships']}
check(len(rels)==len(m['relationships']),'Relationship triples unique')
for (kind,source,target),r in rels.items():
    check(source in u and target in u and source!=target,f'{kind}: references resolve {source}->{target}')
    if kind=='extend':check(bool(r['condition']) and target in m['extension_points'],f'Guard and named extension point: {source}->{target}')
check(('extend','UC-33','UC-32') in rels,'QA override points to acceptance base')
check(('include','UC-32','UC-59') not in rels,'Client acceptance does not unconditionally include payment')
check(not any(r['target']=='UC-03' for r in m['relationships']),'Sign-in is not repeatedly included')
check(not any(r['source']=='UC-65' for r in m['relationships']),'Withdrawal does not require new screening/scoring')

seen=set();shown_rel=set();minimum_font=[]
geo=json.loads((HERE/'diagram_geometry.json').read_text())
for v in m['views']:
    ids=v['primary']+v['aux'];check(len(ids)==len(set(ids)),v['id']+': no duplicate ovals')
    check(set(ids)<=set(u),v['id']+': use case IDs resolve');seen.update(ids)
    for r in v['relations']:
        check(tuple(r) in rels,v['id']+': relationship matches catalogue '+str(r));shown_rel.add(tuple(r))
    for actor,ns in v['secondary'].items():
        for n in ns:
            id=f'UC-{n:02d}'
            check(id in ids,v['id']+': association endpoint present '+id)
            check(actor in u[id]['actors'] or bool(ancestors[actor]&set(u[id]['actors'])),v['id']+': participation authorized '+actor+'/'+id)
    dims=geo[v['id']];nodes=dims['nodes']
    for id,(x,y,rx,ry) in nodes.items():
        check(x-rx>=250 and x+rx<=1280 and y-ry>=88,v['id']+': ellipse inside boundary '+id)
    for i,(id,p) in enumerate(nodes.items()):
        for other,q in list(nodes.items())[i+1:]:
            # Conservative ellipse bounding-box disjointness; the generated two-column layout is rectangularly separated.
            check(abs(p[0]-q[0])>=p[2]+q[2] or abs(p[1]-q[1])>=p[3]+q[3],v['id']+': distinct node bounds '+id+'/'+other)
    svg=ET.parse(HERE/'diagrams'/f'{v["id"]}.svg')
    texts=[e for e in svg.getroot() if e.tag.endswith('text')]
    check(any(e.text=='Kinetix' for e in texts),v['id']+': named system boundary')
    for id in ids:check(any(e.text==id for e in texts),v['id']+': visible UC ID '+id)
    im=Image.open(HERE/'diagrams'/f'{v["id"]}.png')
    check(im.size==(int(dims['width']*2),int(dims['height']*2)),v['id']+': PNG has expected 2x dimensions')
    scale=min((595.2756-72)/dims['width'],605/dims['height'])
    minimum_font.append(29*scale)
check(seen==set(u),'Every case appears in at least one partial actor view')
check(shown_rel==set(rels),'Every include/extend relationship appears in a diagram')
check(min(minimum_font)>=8.5,'Use-case names remain at least 8.5 pt in the PDF diagram layout')

sources={c['source'] for c in m['source_coverage']}
expected={f'7.{section} FE-{feature}' for section in range(1,11) for feature in range(1,8)}
check(len(m['source_coverage'])==70 and sources==expected,'All 70 source features traced exactly once')
for c in m['source_coverage']:check(bool(c['use_cases']) and set(c['use_cases'])<=set(u),'Source trace resolves: '+c['source'])
ai={f'AG-{i:02d}' for i in range(1,4)}|{f'CAP-{i:02d}' for i in range(1,10)}
check(set(m['ai_coverage'])==ai,'Fixed 3-Agent/9-Capability AI inventory retained')
check({s for x in u.values() for s in x['screens']}=={f'M{i:02d}' for i in range(1,23)},'All 22 planned screens mapped; no mockups claimed')
check(len(list(csv.DictReader((HERE/'Scope_Use_Case_Coverage.csv').open())))==70,'Coverage CSV contains 70 data rows')
drawio=ET.parse(HERE/'Kinetix_Actor_Use_Cases.drawio')
check(len(drawio.getroot().findall('diagram'))==10,'Editable diagrams.net source contains 10 pages')
for d in drawio.getroot().findall('diagram'):
    cells=d.findall('.//mxCell');ids={c.get('id') for c in cells}
    for c in cells:
        if c.get('edge')=='1':check(c.get('source') in ids and c.get('target') in ids,'Editable edge endpoints resolve: '+d.get('id'))
check(len(ET.parse(HERE/'diagrams/P00_Actors.svg').getroot())>10,'Actor hierarchy SVG is parseable')

pdf=REPO/'output/pdf/Kinetix_Phase_2_Review.pdf'
reader=PdfReader(pdf)
text='\n'.join(p.extract_text() or '' for p in reader.pages)
check(14<=len(reader.pages)<=22,'PDF page count within review-pack range')
check(all((p.extract_text() or '').strip() for p in reader.pages),'PDF contains no text-empty pages')
check('Coverage and review checkpoint' in text and 'Actor authority matrix' in text,'PDF includes coverage and permission review sections')
for doc in [HERE/'Kinetix_Phase_2_Review.md',HERE/'Kinetix_Use_Case_Catalogue.md']:
    txt=doc.read_text()
    for path in re.findall(r'\]\((?!https?://|#)([^)]+)\)',txt):check((doc.parent/path).resolve().exists(),'Local review link resolves: '+Path(path).name)
check(len(re.findall(r'^## UC-\d\d$',(HERE/'Kinetix_Use_Case_Catalogue.md').read_text(),re.M))==65,'Catalogue contains 65 detailed descriptions')
report={"result":"PASS","checks":len(checks),"actors":len(a),"use_cases":len(u),"user_goals":55,"supporting_cases":10,"use_case_views":9,"actor_hierarchy_views":1,"source_features":70,"ai_functions":12,"planned_screens":22,"pdf_pages":len(reader.pages),"smallest_case_name_size_pt":round(min(minimum_font),2),"scope":"Artifact/model integrity only; no implemented-system or empirical evaluation claims.","visual_review":"Separate rendered-page inspection is required; this script cannot prove legibility or UML interpretation."}
(HERE/'Verification_Report.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report,indent=2))
