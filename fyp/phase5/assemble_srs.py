"""Assemble the approved Chapter 2 into the retained university DOCX template."""
from copy import deepcopy
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import io
import json
import re
import sys

from lxml import etree
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.style import WD_STYLE_TYPE
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

HERE=Path(__file__).resolve().parent
FYP=HERE.parent
REPO=FYP.parent
ROOT=FYP
REFERENCE=FYP/'references/Final Report Template_FA_26(BSSE Program).docx'
OUT=REPO/'output/docx/Kinetix_SRS_v1.0.docx'
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
W=NS['w']
sys.path.insert(0,str(ROOT/'phase4'))
import build_requirements as source

def xml_bytes(root):
    return etree.tostring(root,xml_declaration=True,encoding='UTF-8',standalone=True)

def prepare_template():
    """Copy only the requested chapter, retaining its styles and page geometry."""
    HERE.mkdir(exist_ok=True)
    with ZipFile(REFERENCE) as z:
        doc=etree.fromstring(z.read('word/document.xml'))
        body=doc.find('w:body',NS)
        start=next(i for i,e in enumerate(body) if ''.join(e.xpath('.//w:t/text()',namespaces=NS)).startswith('Chapter 2: Requirement Analysis'))
        end=next(i for i,e in enumerate(body) if i>start and ''.join(e.xpath('.//w:t/text()',namespaces=NS)).startswith('Chapter 3:'))
        chapter=[deepcopy(e) for e in list(body)[start:end]]
        section=deepcopy(body.find('w:sectPr',NS))
        for item in list(section):
            if etree.QName(item).localname in ['headerReference','footerReference','titlePg','pgNumType','type']:section.remove(item)
        pg=etree.SubElement(section,qn('w:pgNumType'));pg.set(qn('w:start'),'1')
        for e in list(body):body.remove(e)
        for e in chapter:body.append(e)
        body.append(section)
        for e in doc.xpath('//w:commentRangeStart|//w:commentRangeEnd|//w:commentReference',namespaces=NS):e.getparent().remove(e)
        # The removed report chapters own the corrupt media and embedded objects.
        keep={'[Content_Types].xml','_rels/.rels','word/document.xml','word/_rels/document.xml.rels',
              'word/styles.xml','word/stylesWithEffects.xml','word/settings.xml','word/fontTable.xml',
              'word/numbering.xml','word/webSettings.xml','word/theme/theme1.xml','word/footnotes.xml',
              'word/endnotes.xml','docProps/core.xml','docProps/app.xml'}
        data={n:z.read(n) for n in z.namelist() if n in keep}
        data['word/document.xml']=xml_bytes(doc)
        relns={'r':'http://schemas.openxmlformats.org/package/2006/relationships'}
        for name in ['_rels/.rels','word/_rels/document.xml.rels']:
            rels=etree.fromstring(data[name])
            for rel in list(rels):
                target=rel.get('Target','')
                if rel.get('TargetMode')=='External' or ('word/'+target if name.startswith('word/') else target) not in data:rels.remove(rel)
            data[name]=xml_bytes(rels)
        types=etree.fromstring(data['[Content_Types].xml'])
        for e in list(types):
            if e.get('PartName') and e.get('PartName').lstrip('/') not in data:types.remove(e)
        data['[Content_Types].xml']=xml_bytes(types)
        inventory=[]
        for n in sorted(data):inventory.append({'part':n,'sha256':sha256(data[n]).hexdigest(),'bytes':len(data[n])})
        (HERE/'Template_Part_Inventory.json').write_text(json.dumps(inventory,indent=2),encoding='utf-8')
        target=HERE/'Chapter_2_Template.docx'
        with ZipFile(target,'w',ZIP_DEFLATED) as out:
            for name,blob in data.items():out.writestr(name,blob)
    digest=sha256(REFERENCE.read_bytes()).hexdigest()
    artifact=f'''# Kinetix Chapter 2 template execution contract

Reference: {REFERENCE}
SHA-256: {digest}
Only Chapter 2 is retained by the user's explicit instruction. Other chapters, their private comments/metadata, embedded objects, images, and page furniture are removal slots. This includes damaged images image60.jpeg and image62.jpeg; neither belongs to the retained chapter. The retained reference is not modified.

## Page and style evidence

The retained report uses US Letter portrait 12240 by 15840 twips, one-inch margins on all sides, and half-inch header/footer distances. Chapter 2 inherits the main body section. Reuse one portrait section, restart page numbering at 1 for the standalone SRS, and retain the source footer page-number convention. No unrelated cover/report chapters are retained.

The clean Chapter 2 reference excerpt renders to six pages using native Microsoft Word 16.0. All six pages were inspected. The packaged renderer has no bundled LibreOffice executable on this Windows host; native Word exports PDF, and the packaged render_docx rasterization pipeline renders the page PNGs. The final DOCX is saved by Word after field refresh, as allowed by the template workflow.

Document defaults use Times New Roman. Normal is 12 pt; the Chapter 2 heading uses Heading 1, 16 pt bold with 18 pt before and 6 pt after. Heading 2 is 14 pt, based on Level 2 heading, and Heading 3 is 13 pt. Level 2 heading has 24 pt before and black text. Heading 4 supplies deeper subheads. Body introductory prose is justified with line spacing 271/240. Table body is 11 pt. Caption is 9 pt bold with 10 pt after; its instructional blue is normalized to black for final captions.

The Chapter 2 requirement table has three columns: Feature derived from UI, Functional Requirement FR ID and Statement, and Business Rule. Clone this pattern for the final feature catalogue. Adjust its grid within the 6.5-inch writable width for the content: 1.25, 3.75 and 1.5 inches. Other field, role and event tables retain repeated-record schemas. Permit flowing rows and repeated header rows; avoid fixed heights. Light gray borders and a pale gray header distinguish final data from instructional examples.

## Slots and flow

Replace the chapter's instructional prose and example rows with the approved sections 2.1 through 2.8. Keep the Heading 1-4 style family and source typography/page system. Correct inconsistent original outline levels and numbering by using explicit section labels and disabling inherited list-number prefixes on authored paragraphs. Insert nine approved actor-wise diagrams in 2.4 and 22 distinct desktop mockups in 2.5.2, with high-resolution artwork, caption fields, bookmarks and references. Add mobile adaptations alongside each screen's specification when their readable controls clarify the required behavior. Content may flow over additional pages without shrinking table text below the source's 11 pt.

Remove phase-review instructions, local file paths, draft status, launcher notes and research-process commentary from the final SRS. Keep substantive prototype limitations and planned acceptance targets. Replace R-rule shorthand with a self-contained policy key and retain requirement/source traceability within Chapter 2. Captions, figure/table lists, page fields and cross-references use cached display values and Word field refresh. The requested final is a Word SRS only; PDF and PNG outputs are QA artifacts.

## Preserve and verify

The source theme, numbering definitions and font table are preserve-only in the pre-refresh assembly. Styles are reused; final-authoring overrides remove instructional color and erroneous inherited numbering. The body, document relationships, settings, core metadata, new media and footer are editable. The reference hash and a package-part inventory are recorded. Inspect the Chapter 2 template render, compare its page geometry and type with the final, and verify every final page and image/reference relationship. Native Word may refresh authored fields; no LibreOffice save is used. The final must contain every approved FR, NFR and interface and all 22 screen identities, 130 fields, 30 backend events and 12 AI registry entries.
'''
    (HERE/'artifact.md').write_text(artifact,encoding='utf-8')
    return target

BOOKMARK_ID=1
FIGURES=[]
TABLES=[]
SCREEN_FIG={}
DIAGRAM_FIG={}

def bookmark(paragraph,name):
    global BOOKMARK_ID
    begin=OxmlElement('w:bookmarkStart');begin.set(qn('w:id'),str(BOOKMARK_ID));begin.set(qn('w:name'),name)
    end=OxmlElement('w:bookmarkEnd');end.set(qn('w:id'),str(BOOKMARK_ID));BOOKMARK_ID+=1
    paragraph._p.insert(0,begin);paragraph._p.append(end)

def field(paragraph,instruction,text):
    for kind in ['begin','instruction','separate','result','end']:
        r=OxmlElement('w:r')
        if kind=='instruction':
            e=OxmlElement('w:instrText');e.set(qn('xml:space'),'preserve');e.text=' '+instruction+' '
        elif kind=='result':e=OxmlElement('w:t');e.text=str(text)
        else:e=OxmlElement('w:fldChar');e.set(qn('w:fldCharType'),kind)
        r.append(e);paragraph._p.append(r)

def no_number(p):
    num=p._p.get_or_add_pPr().get_or_add_numPr();numid=OxmlElement('w:numId');numid.set(qn('w:val'),'0');num.append(numid)

def para(doc,text='',style=None,keep=False):
    p=doc.add_paragraph(text,style)
    p.paragraph_format.keep_with_next=keep
    p.paragraph_format.widow_control=True
    return p

def heading(doc,text,level):
    p=doc.add_paragraph(text,f'Heading {level}')
    p.alignment=WD_ALIGN_PARAGRAPH.LEFT
    no_number(p)
    p.paragraph_format.keep_with_next=True
    p.paragraph_format.keep_together=True
    return p

def caption(doc,kind,title):
    items=FIGURES if kind=='Figure' else TABLES
    num=len(items)+1;name=f'{kind.lower()}_{num}'
    p=doc.add_paragraph(style='Caption');p.paragraph_format.keep_with_next=kind=='Table'
    p.add_run(kind+' 2.')
    # Separate chapter sequence names preserve correct numbering in this excerpt.
    field(p,f'SEQ {kind} \\* ARABIC',num)
    bookmark(p,name)
    p.add_run(' '+title);items.append((num,title,name))
    return name,num

def ref(p,name,text):field(p,f'REF {name} \\h',text)

def image(doc,file,title,maxheight=7.5,width=6.5):
    from PIL import Image
    with Image.open(file) as im:w,h=im.size
    scale=min(width/w,maxheight/h)
    p=doc.add_paragraph();p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.keep_with_next=True;p.paragraph_format.space_after=Pt(4)
    shape=p.add_run().add_picture(str(file),width=Inches(w*scale),height=Inches(h*scale))
    shape._inline.docPr.set('descr',title);shape._inline.docPr.set('title',title)
    p.paragraph_format.line_spacing=1
    return caption(doc,'Figure',title)

def table(doc,headers,rows,widths,title):
    caption(doc,'Table',title)
    t=doc.add_table(rows=1,cols=len(headers));t.style='Table Grid';t.alignment=WD_TABLE_ALIGNMENT.CENTER;t.autofit=False
    for c,w in zip(t.columns,widths):c.width=Inches(w)
    for i,text in enumerate(headers):t.rows[0].cells[i].text=str(text)
    for values in rows:
        cells=t.add_row().cells
        for i,text in enumerate(values):cells[i].text=str(text)
    for ri,row in enumerate(t.rows):
        props=row._tr.get_or_add_trPr()
        if ri==0:
            repeat=OxmlElement('w:tblHeader');props.append(repeat)
        # Keep individual data records intact; the table itself may span pages.
        no_split=OxmlElement('w:cantSplit');props.append(no_split)
        for i,cell in enumerate(row.cells):
            cell.width=Inches(widths[i]);cell.vertical_alignment=WD_CELL_VERTICAL_ALIGNMENT.CENTER
            pr=cell._tc.get_or_add_tcPr()
            margins=OxmlElement('w:tcMar')
            for side,value in [('top',80),('bottom',80),('left',90),('right',90)]:
                node=OxmlElement('w:'+side);node.set(qn('w:w'),str(value));node.set(qn('w:type'),'dxa');margins.append(node)
            pr.append(margins)
            borders=OxmlElement('w:tcBorders')
            for side in ['top','left','bottom','right']:
                node=OxmlElement('w:'+side);node.set(qn('w:val'),'single');node.set(qn('w:sz'),'4');node.set(qn('w:color'),'D9D9D9');borders.append(node)
            pr.append(borders)
            if ri==0:
                shading=OxmlElement('w:shd');shading.set(qn('w:fill'),'E7E6E6');pr.append(shading)
            for p in cell.paragraphs:
                p.alignment=WD_ALIGN_PARAGRAPH.LEFT
                p.paragraph_format.space_before=Pt(0);p.paragraph_format.space_after=Pt(2)
                p.paragraph_format.line_spacing=1
                p.paragraph_format.keep_with_next=(ri<len(t.rows)-1) if len(t.rows)<=7 else ri==0
                p.paragraph_format.widow_control=True
                for run in p.runs:
                    run.font.name='Times New Roman';run.font.size=Pt(11);run.font.color.rgb=RGBColor(0,0,0);run.bold=ri==0
    after=para(doc);after.paragraph_format.space_after=Pt(3);after.paragraph_format.space_before=Pt(0);after.paragraph_format.line_spacing=Pt(2)
    return t

def linked_figure_paragraph(doc,text,reference,display):
    p=para(doc,text,keep=True);ref(p,reference,display);p.add_run('.');return p

def normalize(doc):
    if 'Title' not in doc.styles:
        title=doc.styles.add_style('Title',WD_STYLE_TYPE.PARAGRAPH)
        title.base_style=doc.styles['Normal'];title.font.size=Pt(16);title.font.bold=True
    for name in ['Normal','Title','Subtitle','Heading 1','Heading 2','Heading 3','Heading 4','Caption']:
        if name not in doc.styles:continue
        st=doc.styles[name];st.font.name='Times New Roman';st.font.color.rgb=RGBColor(0,0,0)
        rp=st.element.get_or_add_rPr()
        for color in rp.findall(qn('w:color')):
            color.attrib.clear();color.set(qn('w:val'),'000000')
    normal=doc.styles['Normal'];normal.font.size=Pt(12)
    normal.paragraph_format.line_spacing=271/240
    normal.paragraph_format.space_after=Pt(6)
    normal.paragraph_format.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY
    for level,size in [(1,16),(2,14),(3,13),(4,12)]:
        style=doc.styles[f'Heading {level}'];style.font.size=Pt(size);style.font.bold=True;style.font.italic=False
        style.paragraph_format.keep_with_next=True;style.paragraph_format.space_after=Pt(6)
        style.paragraph_format.space_before=Pt(18 if level==1 else 12)
        style.paragraph_format.line_spacing=1.15
    cap=doc.styles['Caption'];cap.font.size=Pt(9);cap.font.bold=True;cap.paragraph_format.line_spacing=1
    sec=doc.sections[0];sec.different_first_page_header_footer=False
    p=sec.footer.paragraphs[0];p.alignment=WD_ALIGN_PARAGRAPH.CENTER
    field(p,'PAGE','1')
    for r in p.runs:r.font.name='Times New Roman';r.font.size=Pt(10)
    core=doc.core_properties;core.title='Kinetix Software Requirements Specification';core.subject='Chapter 2 Requirement Analysis'
    core.author='Kinetix Project Team';core.last_modified_by='Kinetix Project Team';core.comments='';core.keywords='Kinetix, SRS, requirements';core.revision=1
    core.created=datetime(2026,10,26,tzinfo=timezone.utc);core.modified=core.created
    settings=doc.settings.element
    for tag in ['updateFields','trackRevisions']:
        for node in settings.findall(qn('w:'+tag)):settings.remove(node)
    node=OxmlElement('w:updateFields');node.set(qn('w:val'),'true');settings.append(node)

def clean_prose(text):
    replacements={
        'This chapter specifies observable required behavior and acceptance targets across ten modules. The requirements support review before final Word assembly.':'This chapter specifies observable behavior and acceptance targets across ten modules.',
    }
    for a,b in replacements.items():text=text.replace(a,b)
    return text

def assemble(template):
    source.make_content()
    doc=Document(template)
    sec=deepcopy(doc.element.body.sectPr)
    for item in list(doc.element.body):doc.element.body.remove(item)
    doc.element.body.append(sec)
    normalize(doc)
    heading(doc,'Chapter 2 Requirement Analysis',1)
    para(doc,'Kinetix Software Requirements Specification',style='Title')
    para(doc,'Version 1.0 | 26 October 2026')
    para(doc,'Kinetix connects Clients, individual Freelancers and separate Administrators through verified profiles, structured scoping, semantic matching, mutual contracting, milestone work, governed quality assurance and simulated PKR settlement. This chapter specifies the required behavior, constraints, interfaces and measurable acceptance targets for the ten-module academic prototype.')
    para(doc,'The system is an English-language web prototype. Identity approval is simulated and payment processing uses test mode. AI supports authorized human decisions; it does not independently approve contracts, enforce accounts or bypass payment holds. Performance, security, usability and AI-quality values in this specification are acceptance targets for subsequent implementation and evaluation.')
    para(doc,'Chapter Contents',style='Title',keep=True)
    toc=para(doc)
    field(toc,'TOC \\o "1-3" \\h \\z \\u','Update the chapter contents in Microsoft Word.')
    doc.add_page_break()
    # Introductory term table is substantive; phase-review provenance is not.
    intro_table=next(b for b in source.BLOCKS if b[0]=='table')
    heading(doc,'Terms and Requirement Conventions',2)
    table(doc,intro_table[1],intro_table[2],[1.5,5], 'Terms and requirement conventions')
    current_section='';skip=False;screen=None;table_index=0
    blocks=source.BLOCKS
    start=next(i for i,b in enumerate(blocks) if b[0]=='heading' and b[2].startswith('2.1 '))
    for idx,b in enumerate(blocks[start:],start):
        kind=b[0]
        if kind=='heading':
            text=b[2]
            if text=='Referenced source records':
                break
            if b[1]==2:current_section=text[:3]
            # The catalogue is rendered from the same structured records below.
            if text=='2.6 Functional Requirements':
                write_requirements(doc)
                skip=True
                continue
            if skip and text=='2.7 Non-Functional Requirements':skip=False
            if skip:continue
            if text.startswith('M') and re.match(r'M\d{2} ',text):
                screen=source.SCREENS[text[:3]]
                heading(doc,text,4)
                p=para(doc,'The desktop mockup is shown in ',keep=True)
                # Caption IDs are known immediately after adding the figure.
                future=f'figure_{len(FIGURES)+1}';ref(p,future,f'Figure 2.{len(FIGURES)+1}');p.add_run('. Field rules below apply to the identified role and state.')
                name,num=image(doc,ROOT/f'phase3/screens/{screen["id"]}_desktop.png',text+' desktop mockup',maxheight=4.55)
                SCREEN_FIG[screen['id']]=(name,num)
                # Mobile artwork is separately numbered and readable at source-scale.
                p=para(doc,'The mobile adaptation is shown in ',keep=True)
                future=f'figure_{len(FIGURES)+1}';ref(p,future,f'Figure 2.{len(FIGURES)+1}');p.add_run('. It shows the first viewport; the form and board may continue by scrolling.')
                image(doc,ROOT/f'phase3/screens/{screen["id"]}_mobile.png',text+' mobile adaptation',maxheight=6.8,width=2.7)
                continue
            heading(doc,text,min(b[1],4))
        elif skip:continue
        elif kind=='paragraph':
            text=b[1]
            if text.startswith('The approved actor model defines'):
                text='The actor model defines nine actors, including abstract shared roles and three external services, sixty-five use cases and nine view diagrams. Associations show participation rather than chronological workflow. Include denotes mandatory supporting behavior; extend denotes conditional behavior at an extension point. Agents, Capabilities, the ledger and the scheduler remain within the Kinetix system boundary. The functional requirements specify the main, alternate and exception behavior of the use cases.'
            elif text.startswith('The detailed use case catalogue remains'):
                text='The use-case identifiers in the following requirements preserve the same actor responsibilities and permission boundaries as the diagrams. Every use case UC-01 through UC-65 has a corresponding primary functional requirement FR-001 through FR-065.'
            elif text.startswith('Mockup-Based Requirement Analysis identifies'):
                text='Mockup-Based Requirement Analysis identifies feature obligations from screen controls, field validations, visible data, state transitions and role boundaries. Event-Response analysis supplements it for backend-only processes, provider callbacks, timers, retries and accounting. Acceptance scenarios state the observable conditions for later validation.'
            elif text.startswith('For each source feature, preserve'):
                text='Traceability connects source feature, use case, mockup or backend event, requirement and business rule. FR-001 through FR-065 correspond to UC-01 through UC-65. Detailed policy requirements and FR-UI-01 through FR-UI-22 supplement the primary feature requirements. All requirements are within the MVP unless explicitly excluded in section 2.3.'
            elif text.startswith('Scope_Requirement_Traceability.csv contains'):
                text='The table preserves original scope wording for traceability. Current requirements and the policy key in section 2.6.12 govern revisions, including private Admin provisioning, mutual contract approval and both eight-percent fees. Original source wording does not override these approved rules.'
                para(doc,text)
                rows=[]
                for item in source.U['source_coverage']:
                    prim=sorted({int(uc[3:]) for uc,features in source.UC_SOURCES.items() if item['source'] in features})
                    rows.append([item['source'],source.source_text()[item['source']],', '.join(f'FR-{n:03}' for n in prim)])
                table(doc,['Source feature','Original scope statement','Primary requirements'],rows,[.8,3.8,1.9],'Original scope to approved requirement coverage')
                continue
            elif text.startswith('Twenty-two distinct mockups were approved'):
                text='The twenty-two distinct screen mockups cover Client, Freelancer, Admin and common account workflows. Their 130 field/control groups and 112 states derive the screen-level requirements. Mockups illustrate behavior and layout, rather than committing exact production pixel positions. Required fields are conditional on role, state and action. Read-only groups specify display and access behavior rather than writable inputs. Desktop and mobile examples are illustrative; all names, projects, scores and transactions displayed in them are test examples.'
            elif text.startswith('The following event tables specify'):
                text='Each event table defines its trigger, conditions, required response, state effect and exception behavior without prescribing database schemas or endpoint routes. Supporting events share the initiating feature requirements; they do not introduce extra actors or AI functions. Failures preserve committed state and human approval gates.'
            elif text.startswith('All quality targets apply'):
                text='Quality targets apply to the section 2.2 reference environment unless a different condition is stated. Ordinary operations are measured separately from AI. Third-party outages count as failures of affected operations. These targets require implementation and evaluation evidence before conformance can be asserted.'
            elif text.startswith('Interface requirements state'):
                text='Interface requirements define exchanged information, authorization and failure behavior. Provider endpoints, credentials, regions and installed compatible version snapshots are deployment records to be established before integration. Section 2.3 retains the required technology baseline.'
            para(doc,clean_prose(text))
        elif kind=='image':
            p=para(doc,'See ',keep=True);future=f'figure_{len(FIGURES)+1}';ref(p,future,f'Figure 2.{len(FIGURES)+1}');p.add_run(' for '+b[2][4:]+'.')
            name,num=image(doc,ROOT/b[1],b[2],maxheight=7.35)
            DIAGRAM_FIG[b[2][:3]]=(name,num)
        elif kind=='table':
            headers,rows,ratios=b[1:];ratios=ratios or [1]*len(headers)
            widths=[6.5*v/sum(ratios) for v in ratios]
            title=table_title(headers,current_section,screen,rows)
            table(doc,headers,rows,widths,title)
    heading(doc,'2.8.5 Reference Documents',3)
    table(doc,['Reference','Purpose'],[
        ['Kinetix Revised Scope v2','MVP modules, features, exclusions and evaluation objectives.'],
        ['Kinetix Policy Baseline','Detailed business rules, direct stakeholder decisions and selected prototype acceptance defaults; the operational policy key is in section 2.6.12.'],
        ['Kinetix Actor and Use Case Model','Actors, permissions, use cases UC-01 to UC-65 and diagrams P01-P09.'],
        ['Kinetix Screen and State Specifications','Mockups M01-M22, field validations and states.'],
        ['Final Report Template FA 26 BSSE Program Chapter 2','Required chapter sequence and feature-level mockup/event-response specification method.'],
    ],[2,4.5],'Reference documents')
    heading(doc,'Figure Index',2)
    for num,title,name in FIGURES:
        p=para(doc);ref(p,name,f'Figure 2.{num}');p.add_run(' '+title)
    heading(doc,'Table Index',2)
    for num,title,name in TABLES:
        p=para(doc);ref(p,name,f'Table 2.{num}');p.add_run(' '+title)
    OUT.parent.mkdir(parents=True,exist_ok=True);doc.save(OUT)
    # python-docx reserializes numbering XML even though no new lists are added.
    preserved=['word/theme/theme1.xml','word/fontTable.xml','word/numbering.xml']
    with ZipFile(template) as original,ZipFile(OUT) as built:
        parts={n:built.read(n) for n in built.namelist()}
        for n in preserved:parts[n]=original.read(n)
    with ZipFile(OUT,'w',ZIP_DEFLATED) as final:
        for n,blob in parts.items():final.writestr(n,blob)
    # Unchanged template parts retain byte identity before native field refresh.
    with ZipFile(template) as before,ZipFile(OUT) as after:
        assert all(before.read(n)==after.read(n) for n in preserved)
    meta={'output':str(OUT),'reference_sha256':sha256(REFERENCE.read_bytes()).hexdigest(),
          'figures':FIGURES,'tables':TABLES,'screen_figures':SCREEN_FIG,'diagram_figures':DIAGRAM_FIG,
          'requirements':len(source.REQUIREMENTS),'source_features':70,'screens':22,'fields':130,'events':30,'quality':31,'interfaces':12}
    (HERE/'Assembly_Manifest.json').write_text(json.dumps(meta,indent=2),encoding='utf-8')
    print(json.dumps({'file':str(OUT),'figures':len(FIGURES),'tables':len(TABLES)}))

def table_title(headers,section,screen,rows):
    if headers[0]=='Field ID':return screen['id']+' field validation and visibility'
    if headers[0]=='Element':
        first=rows[0][1]
        match=next((e for e in source.EVENTS if e[2]==first),None)
        return match[0]+' '+match[1] if match else 'Backend event response'
    if headers[0]=='ID and quality':return rows[0][0]
    if headers[0]=='ID and interface':return rows[0][0]
    names={'Class':'User classes and characteristics','Action':'Actor permission summary','ID':'Design and implementation constraints'}
    return names.get(headers[0],section+' requirements')

def write_requirements(doc):
    heading(doc,'2.6 Functional Requirements',2)
    para(doc,'Each feature has a unique requirement identifier, a testable shall statement, its screen or backend-event origin, applicable business rules and planned verification. FR-001 through FR-065 correspond to the use-case catalogue; the additional detailed requirements formalize policy calculations and gates. FR-UI-01 through FR-UI-22 make the field and state specifications in section 2.5.2 obligatory. Requirements and failure conditions applying to the same feature are cumulative.')
    for module,name in enumerate(source.MODULES,1):
        heading(doc,f'2.6.{module} {name}',3)
        for req in [r for r in source.REQUIREMENTS if r['module']==module]:
            heading(doc,req['id']+' '+req['title'],4)
            origin='Screens '+(', '.join(req['screens']) or 'backend only')+'; '+', '.join(req['use_cases'])
            p=para(doc,origin,keep=True)
            for mid in req['screens']:
                if mid in SCREEN_FIG:
                    p.add_run('; '+mid+' ');name,num=SCREEN_FIG[mid];ref(p,name,f'Figure 2.{num}')
            text=req['statement']
            if req['behavior']:text+='\nRequired behavior: '+' '.join(req['behavior'])
            rules=' / '.join(req['rules'])+'\nScope: '+', '.join(req['sources'])+'\nEvents: '+(', '.join(req['events']) or 'Authorized screen action')
            table(doc,['Feature derived from UI or event','Functional Requirement FR ID and Statement','Business Rule'],
                  [[req['title'],req['id']+': '+text,rules]],[1.25,3.75,1.5],req['id']+' '+req['title'])
            p=para(doc);p.add_run('Planned verification. ').bold=True;p.add_run(' '.join(req['acceptance']))
    heading(doc,'2.6.11 Fixed PRD and AI Policy Schedules',3)
    for b in source.BLOCKS[source.BLOCKS.index(next(x for x in source.BLOCKS if x[0]=='heading' and x[2].startswith('2.6.11 ')))+1:]:
        if b[0]=='heading' and b[2].startswith('2.7 '):break
        if b[0]=='paragraph':para(doc,b[1])
        elif b[0]=='table':
            widths=[6.5*x/sum(b[3]) for x in b[3]]
            table(doc,b[1],b[2],widths,'PRD checklist' if b[1][0]=='Item' else 'AI registry and human approval gates')
    heading(doc,'2.6.12 Business Rule Key',3)
    labels=[]
    additional={}
    for prefix,data in [('NFR',source.NFRS),('IF',source.INTERFACES)]:
        counts={}
        for row in data:
            counts[row[0]]=counts.get(row[0],0)+1
            identifier=f'{prefix}-{row[0]}-{counts[row[0]]:02}'
            for rule in row[-1].split():additional.setdefault(rule,[]).append(identifier)
    for key,body in source.RULES.items():
        title=body.splitlines()[0]
        refs=[r['id'] for r in source.REQUIREMENTS if key in r['rules']]+additional.get(key,[])
        if key=='R01':refs.insert(0,'CON-01 to CON-08')
        if refs:labels.append([key,title,', '.join(refs)])
    table(doc,['Policy ID','Policy subject','Requirement references'],labels,[.65,2.1,3.75],'Business rule key')

if __name__=='__main__':
    template=prepare_template()
    if '--template-only' not in sys.argv:assemble(template)
