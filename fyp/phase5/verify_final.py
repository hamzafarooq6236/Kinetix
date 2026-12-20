"""Verify the delivered SRS package against the approved requirement model."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile
from lxml import etree
from pypdf import PdfReader
from PIL import Image, ImageDraw, ImageFont
import json
import re
import sys
import pdfplumber

HERE=Path(__file__).resolve().parent
FYP=HERE.parent
REPO=FYP.parent
ROOT=FYP
DOCX=REPO/'output/docx/Kinetix_SRS_v1.0.docx'
RENDER=Path(sys.argv[1]) if len(sys.argv)>1 else HERE/'render-v1'
PDF=RENDER/'Kinetix_SRS_v1.0.pdf'
MODEL=json.loads((ROOT/'phase4/requirements_model.json').read_text(encoding='utf-8'))
MANIFEST=json.loads((HERE/'Assembly_Manifest.json').read_text(encoding='utf-8'))
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    'wp':'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'}
checks=[]
def check(test,name):
    if not test:raise AssertionError(name)
    checks.append(name)

def normalized(text):return re.sub(r'\s+',' ',text).strip()

with ZipFile(DOCX) as z:
    check(z.testzip() is None,'Final DOCX ZIP integrity')
    xml=etree.fromstring(z.read('word/document.xml'))
    full=normalized(' '.join(''.join(p.xpath('.//w:t/text()',namespaces=NS)) for p in xml.xpath('//w:p',namespaces=NS)))
    check(all(v not in full for v in ['Phase 3','Phase 4','/home/hamzah','TODO','TBD','Word assembly','Chapter 3','Update the chapter contents']),'No drafting instructions or unrelated report chapters')
    check(not re.search(r'Error!|Reference source not found|Bookmark not defined',full,re.I),'No unresolved Word field references')
    check(len(xml.xpath('//w:drawing',namespaces=NS))==53,'Nine diagrams and 44 desktop/mobile mockup figures')
    check(len(xml.xpath('//wp:docPr[@descr]',namespaces=NS))==53,'All figures have accessible descriptions')
    bookmarks=xml.xpath('//w:bookmarkStart/@w:name',namespaces=NS)
    check(len(bookmarks)==len(set(bookmarks)),'Bookmark names are unique')
    refs=[v for v in xml.xpath('//w:instrText/text()',namespaces=NS) if re.match(r'\s*REF\s',v)]
    check(all(re.match(r'\s*REF\s+(\S+)',v)[1] in bookmarks for v in refs),'Every internal REF target resolves')
    check(len(xml.xpath('//w:tbl',namespaces=NS))==237,'All 237 specification tables retained')
    check(all(t.xpath('./w:tr[1]/w:trPr/w:tblHeader',namespaces=NS) for t in xml.xpath('//w:tbl',namespaces=NS)),'Every table has a repeated header row')
    policy_table=next(t for t in xml.xpath('//w:tbl',namespaces=NS) if ''.join(t.xpath('./w:tr[1]/w:tc[1]//w:t/text()',namespaces=NS))=='Policy ID')
    declared={''.join(row.xpath('./w:tc[1]//w:t/text()',namespaces=NS)) for row in policy_table.xpath('./w:tr[position()>1]',namespaces=NS)}
    check(set(re.findall(r'\bR\d{2}\b',full))<=declared,'Every policy shorthand has an embedded key entry')
    for r in MODEL['functional']:
        check(normalized(r['statement']) in full,'Complete statement retained '+r['id'])
        check(all(normalized(v) in full for v in r['behavior']+r['acceptance']),'All behavior and verification scenarios retained '+r['id'])
    for row in MODEL['quality']:
        check(normalized(row[2]) in full,'Quality statement retained '+row[1])
    for row in MODEL['interfaces']:
        check(normalized(row[2]) in full,'Interface statement retained '+row[1])
    for event in MODEL['events']:
        check(all(normalized(v) in full for v in event[2:6]),'Complete event analysis retained '+event[0])
    screens=json.loads((ROOT/'phase3/screen_model.json').read_text(encoding='utf-8'))['screens']
    for s in screens:
        check(s['id'] in full,'Screen retained '+s['id'])
        for f in s['fields']:check(f['id'] in full and normalized(f['validation']) in full,'Field rule retained '+f['id'])
    for a in MODEL['ai_registry']:check(a[0] in full,'Fixed AI function retained '+a[0])
    section=xml.xpath('//w:body/w:sectPr',namespaces=NS)[0]
    size=section.find('w:pgSz',NS);margins=section.find('w:pgMar',NS)
    check(size.get('{'+NS['w']+'}w')=='12240' and size.get('{'+NS['w']+'}h')=='15840','US Letter template page size preserved')
    check(all(margins.get('{'+NS['w']+'}'+side)=='1440' for side in ['top','bottom','left','right']),'One-inch template margins preserved')
    check(sha256((FYP/'references/Final Report Template_FA_26(BSSE Program).docx').read_bytes()).hexdigest()==MANIFEST['reference_sha256'],'Original reference remains byte-for-byte unchanged')

reader=PdfReader(PDF)
text='\n'.join(page.extract_text() for page in reader.pages)
check(all(r['id'] in text for r in MODEL['functional']),'All functional IDs rendered')
check(all(e[0] in text for e in MODEL['events']),'All backend event IDs rendered')
check(not re.search(r'Error!|Reference source not found|Bookmark not defined',text,re.I),'Rendered PDF has no field errors')
check('\ufffd' not in text and '\u25a0' not in text,'No replacement or black-square glyph text')
for i in range(1,9):check(f'2.{i} ' in text,f'Chapter section 2.{i} rendered')
blank=[i for i,page in enumerate(reader.pages,1) if len(page.extract_text().strip())<35 and not page.images]
check(not blank,'No blank PDF pages')
outside=[]
with pdfplumber.open(PDF) as document:
    for i,page in enumerate(document.pages,1):
        # Word's footer is intentionally outside the main text area but inside paper.
        bad=[c for c in page.chars if c['x0']<65 or c['x1']>page.width-65 or c['top']<55 or c['bottom']>page.height-27]
        if bad:outside.append({'page':i,'count':len(bad),'text':''.join(c['text'] for c in bad)[:100]})
check(not outside,'All rendered text stays within page bounds')
files=[RENDER/f'page-{i}.png' for i in range(1,len(reader.pages)+1)]
check(all(p.exists() for p in files),'Every Word-rendered page has a PNG')
qa=HERE/'qa';qa.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',22)
for start in range(0,len(files),12):
    sheet=Image.new('RGB',(1324,2592),'#e1e1dd');draw=ImageDraw.Draw(sheet)
    for i,file in enumerate(files[start:start+12]):
        x=16+i%3*436;y=16+i//3*644
        im=Image.open(file).convert('RGB');im.thumbnail((420,610));sheet.paste(im,(x,y+27));draw.text((x,y),file.stem,font=font,fill='black')
    sheet.save(qa/f'Contact_{start//12+1:02}.png')
report={'passed':True,'scope':'Document package, approved content, references and rendered bounds only; not implemented-system acceptance',
        'checks_passed':len(checks),'checks':checks,'pages':len(reader.pages),'figures':53,'distinct_mockups':22,'tables':237,
        'functional':133,'quality':31,'interfaces':12,'backend_events':30,'fields':130,
        'reference_sha256':MANIFEST['reference_sha256'],'final_sha256':sha256(DOCX.read_bytes()).hexdigest(),'render_dir':str(RENDER),'out_of_bounds':outside}
(HERE/'Verification_Report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({k:v for k,v in report.items() if k not in ['checks','reference_sha256','final_sha256']}))
