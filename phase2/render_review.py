"""Render the reviewed requirements model as editable UML views and a review pack."""
from pathlib import Path
import csv, html, json, math, re, textwrap, sys
from xml.etree.ElementTree import Element, SubElement, ElementTree

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle, Image, KeepTogether
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
M = json.loads((HERE / 'use_case_model.json').read_text())
UC = {u['id']:u for u in M['use_cases']}
AC = {a['id']:a for a in M['actors']}
FIG = HERE / 'diagrams'
FIG.mkdir(exist_ok=True)
FONT = Path('/usr/share/fonts/noto/NotoSans-Regular.ttf')
FONTB = Path('/usr/share/fonts/noto/NotoSans-Bold.ttf')
pdfmetrics.registerFont(TTFont('Noto', str(FONT)))
pdfmetrics.registerFont(TTFont('NotoB', str(FONTB)))
INK='#172738'; BLUE='#214863'; LIGHT='#edf3f7'; GRAY='#526374'

def esc(s): return html.escape(str(s), quote=True)
def wrap(s, width=300, font=30):
    lines=[]; line=''
    for word in s.split():
        candidate=(line+' '+word).strip()
        if line and pdfmetrics.stringWidth(candidate,'Noto',font)>width:
            lines.append(line); line=word
        else: line=candidate
    if line: lines.append(line)
    return lines

class Scene:
    def __init__(self,w,h):
        self.w=w; self.h=h; self.parts=[]; self.nodes={}; self.actors={}; self.edges=[]; self.text_boxes=[]
    def rect(self,x,y,w,h,fill='white',stroke=INK,r=0):
        self.parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')
    def line(self,x1,y1,x2,y2,color=INK,width=2):
        self.parts.append(f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{color}" stroke-width="{width}"/>')
    def text(self,x,y,s,size=30,anchor='middle',bold=False,color=INK,italic=False):
        self.parts.append(f'<text x="{x}" y="{y}" font-family="Noto Sans, sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" font-style="{"italic" if italic else "normal"}" text-anchor="{anchor}" fill="{color}">{esc(s)}</text>')
        self.text_boxes.append((x,y,s,size,anchor))
    def path(self,pts,dashed=False,arrow=False,triangle=False):
        d='M '+' L '.join(f'{x},{y}' for x,y in pts)
        self.parts.append(f'<path d="{d}" fill="none" stroke="{GRAY}" stroke-width="2.4"'+(' stroke-dasharray="9 7"' if dashed else '')+'/>')
        if arrow or triangle:
            (px,py),(x,y)=pts[-2:]; a=math.atan2(y-py,x-px); length=20 if triangle else 15; breadth=10 if triangle else 7
            p1=(x-length*math.cos(a)+breadth*math.sin(a),y-length*math.sin(a)-breadth*math.cos(a))
            p2=(x-length*math.cos(a)-breadth*math.sin(a),y-length*math.sin(a)+breadth*math.cos(a))
            if triangle:
                self.parts.append(f'<polygon points="{x},{y} {p1[0]},{p1[1]} {p2[0]},{p2[1]}" fill="white" stroke="{GRAY}" stroke-width="2.4"/>')
            else: self.path([p1,(x,y),p2])
    def node(self,id,x,y):
        u=UC[id]; rx=190; ry=78
        self.nodes[id]=(x,y,rx,ry)
        fill='white' if u['kind']=='goal' else LIGHT
        self.parts.append(f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{INK}" stroke-width="2.4"/>')
        self.text(x,y-50,id,22,bold=True,color=BLUE)
        lines=wrap(u['name'],280,29)
        if len(lines)>3: raise ValueError(f'Overlong node: {id} {lines}')
        start=y+({1:14,2:-2,3:-14}[len(lines)])
        for i,s in enumerate(lines): self.text(x,start+i*32,s,29)
    def actor(self,id,x,y):
        a=AC[id]; self.actors[id]=(x,y)
        if a['kind']=='external':
            self.rect(x-86,y-38,172,130,fill='white')
            self.text(x,y-12,'«actor»',17,color=GRAY)
            for i,s in enumerate(wrap(a['name'],150,23)): self.text(x,y+23+i*28,s,23,bold=True)
            self.text(x,y+122,id,20,color=GRAY)
        else:
            self.parts.append(f'<circle cx="{x}" cy="{y-25}" r="16" fill="white" stroke="{INK}" stroke-width="2.5"/>')
            self.line(x,y-9,x,y+44); self.line(x-29,y+10,x+29,y+10); self.line(x,y+44,x-26,y+77); self.line(x,y+44,x+26,y+77)
            for i,s in enumerate(wrap(a['name'],195,25)): self.text(x,y+114+i*29,s,25,bold=True,italic=a['kind']=='abstract')
            self.text(x,y+114+len(wrap(a['name'],195,25))*29,id+(' {abstract}' if a['kind']=='abstract' else ''),18,color=GRAY)
    def save(self,path):
        path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" viewBox="0 0 {self.w} {self.h}" role="img"><title>Kinetix UML use case view</title><rect width="100%" height="100%" fill="white"/>'+''.join(self.parts)+'</svg>')

def key(n): return f'UC-{n:02d}'
def build_view(v):
    n=max(len(v['primary']),len(v['aux']),6); bottom=155+n*166
    guards=[]
    for k,a,b in v['relations']:
        if k=='extend':
            r=next(r for r in M['relationships'] if (r['kind'],r['source'],r['target'])==(k,a,b))
            guards.append((a,b,r['condition']))
    guard_lines=[]
    for i,(a,b,condition) in enumerate(guards,1):
        label=f'E{i}: {a} -> {b}; EP: {M["extension_points"][b]}. [{condition}]'
        guard_lines += wrap(label,1370,23)
    sc=Scene(1500,bottom+112+len(guard_lines)*30)
    sc.text(48,45,v['id']+'  '+v['title'],32,anchor='start',bold=True)
    sc.rect(250,88,1030,bottom-88,stroke=INK)
    sc.text(277,121,'Kinetix',25,anchor='start',bold=True)
    # Place all primary goals in the left column. Helpers/extensions use the right column.
    for i,id in enumerate(v['primary']): sc.nodes[id]=(480,195+i*166,190,78)
    # Assign helper rows explicitly so same-column dependencies can route around intervening cases.
    for i,id in enumerate(v['aux']):
        y=195+(i+.35)*(n-1)*166/max(1,len(v['aux']))
        sc.nodes[id]=(1030,round(y),190,78)
    positions=dict(sc.nodes)
    # Association lines are plain and undirected; authorization remains in the permission matrix.
    human=[a for a in v['actors'] if AC[a]['kind']!='external']
    external=[a for a in v['actors'] if AC[a]['kind']=='external']
    apos={}
    for i,a in enumerate(human): apos[a]=(116,190+i*(bottom-410)/max(1,len(human)-1))
    if v['id']=='P01': apos['A05']=(116,660)
    for i,a in enumerate(external): apos[a]=(1400,230+i*(bottom-410)/max(1,len(external)-1))
    if v['id']=='P05': apos['A08']=(116,430)
    for a,nums in v['secondary'].items():
        x,y=apos[a]
        for num in nums:
            b=key(num); nx,ny,rx,ry=positions[b]
            # Route primary-side actors to auxiliary extension goals through the lower/top margin,
            # avoiding lines through unrelated use-case ellipses.
            if x<nx and nx>900:
                lane=195+math.floor((ny-195)/166)*166+83
                pts=[(x+30,y+10),(228,y+10),(228,lane),(800,lane),(800,ny),(nx-rx,ny)]
                sc.path(pts)
            else:
                sx=x+((86 if AC[a]['kind']=='external' else 30) if x<nx else -86); sy=y+10
                tx=nx-rx if x<nx else nx+rx
                pts=[(sx,sy),(tx,ny)]
                if x<nx and AC[a]['kind']!='external': pts=[(sx,sy),(228,sy),(tx,ny)]
                sc.path(pts)
    for i,(kind,a,b) in enumerate(v['relations']):
        ax,ay,arx,ary=positions[a]; bx,by,brx,bry=positions[b]
        suffix=''
        if kind=='extend': suffix=' E'+str(next(i+1 for i,g in enumerate(guards) if g[:2]==(a,b)))
        label=f'«{kind}»{suffix}'
        if ax==bx:
            lane=1245+(i%2)*24
            pts=[(ax+arx,ay),(lane,ay),(lane,by),(bx+brx,by)]
            labelx=lane+17; labely=(ay+by)/2
            # Vertical rail labels avoid the helper ellipses.
            sc.path(pts,dashed=True,arrow=True)
            lw=pdfmetrics.stringWidth(label,'Noto',21)+10
            sc.parts.append(f'<g transform="translate({labelx},{labely}) rotate(-90)"><rect x="{-lw/2}" y="-22" width="{lw}" height="29" fill="white"/>'
                            f'<text x="0" y="0" font-family="Noto Sans" font-size="21" text-anchor="middle" fill="{BLUE}">{esc(label)}</text></g>')
        else:
            sign=1 if bx>ax else -1
            sx=ax+sign*arx; tx=bx-sign*brx
            # A short diagonal across the clear column gap; distinct lanes preserve edge endpoints.
            pts=[(sx,ay),(tx,by)]
            sc.path(pts,dashed=True,arrow=True)
            lx=(sx+tx)/2; ly=(ay+by)/2-8
            lw=pdfmetrics.stringWidth(label,'Noto',21)+10
            sc.rect(lx-lw/2,ly-21,lw,29,stroke='none')
            sc.text(lx,ly,label,21,color=BLUE)
        sc.edges.append((kind,a,b))
    # Nodes and actors are painted after connectors so text remains clean.
    for id,(x,y,rx,ry) in positions.items(): sc.node(id,x,y)
    for a,(x,y) in apos.items(): sc.actor(a,x,y)
    sc.text(48,bottom+41,'Solid line: participation   |   Shaded ellipse: supporting/event behavior   |   EP: extension point',22,anchor='start',color=GRAY)
    for i,s in enumerate(guard_lines): sc.text(48,bottom+78+i*30,s,23,anchor='start',color=INK)
    return sc

def actor_scene():
    sc=Scene(1500,1080)
    sc.text(48,45,'P00  Actor hierarchy and external services',32,anchor='start',bold=True)
    # All actors are outside the subject in the use-case views. This supporting view shows inheritance only.
    pos={'A02':(620,130),'A03':(420,470),'A06':(930,470),'A04':(220,790),'A05':(620,790),'A01':(1230,130),'A07':(1230,430),'A08':(1230,650),'A09':(1230,870)}
    for child,parent in [('A03','A02'),('A06','A02'),('A04','A03'),('A05','A03')]:
        x,y=pos[child];px,py=pos[parent]
        sc.path([(x,y-45),(px,py+190)],triangle=True)
    for a,(x,y) in pos.items(): sc.actor(a,x,y)
    sc.text(48,1030,'Hollow triangle points to the general role. Admin inherits account access, never marketplace authority.',25,anchor='start',color=GRAY)
    return sc

def drawio(scenes):
    doc=Element('mxfile',host='app.diagrams.net',type='device',version='26.0.0')
    for vid,sc in scenes.items():
        dia=SubElement(doc,'diagram',id=vid,name=vid+' '+('Actors' if vid=='P00' else next(v['title'] for v in M['views'] if v['id']==vid)))
        model=SubElement(dia,'mxGraphModel',dx='1500',dy=str(sc.h),grid='1',gridSize='10',page='1',pageWidth='1500',pageHeight=str(sc.h))
        root=SubElement(model,'root');SubElement(root,'mxCell',id='0');SubElement(root,'mxCell',id='1',parent='0')
        def vertex(id,value,x,y,w,h,style):
            c=SubElement(root,'mxCell',id=id,value=value,style=style,vertex='1',parent='1');SubElement(c,'mxGeometry',x=str(x),y=str(y),width=str(w),height=str(h),attrib={'as':'geometry'})
        if vid!='P00':
            v=next(v for v in M['views'] if v['id']==vid)
            boundary_height=155+max(len(v['primary']),len(v['aux']),6)*166-88
            vertex('boundary','Kinetix',250,88,1030,boundary_height,'rounded=0;fillColor=none;verticalAlign=top;align=left;fontSize=25;spacing=20;')
        for id,(x,y,rx,ry) in sc.nodes.items():
            ep=M['extension_points'].get(id)
            label=id+'\n'+UC[id]['name']+('\nEP: '+ep if ep else '')
            vertex(id,label,x-rx,y-ry,2*rx,2*ry,'ellipse;whiteSpace=wrap;html=0;fontSize=28;fillColor='+('white' if UC[id]['kind']=='goal' else LIGHT)+';strokeColor='+INK+';')
        for id,(x,y) in sc.actors.items():
            a=AC[id]; label=('«actor»\n' if a['kind']=='external' else '')+a['name']+('\n{abstract}' if a['kind']=='abstract' else '')+'\n'+id
            vertex(id,label,x-60,y-40,120,150,('shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;' if a['kind']!='external' else 'shape=rectangle;whiteSpace=wrap;')+'fontSize=24;')
        edgecount=0
        def edge(a,b,kind='association',label=''):
            nonlocal edgecount
            edgecount+=1
            style='edgeStyle=orthogonalEdgeStyle;rounded=0;fontSize=22;'
            if kind in ('include','extend'): style+='dashed=1;endArrow=open;endFill=0;'
            elif kind=='generalization': style+='endArrow=block;endFill=0;'
            else: style+='endArrow=none;'
            c=SubElement(root,'mxCell',id=f'edge{edgecount}',value=label,style=style,edge='1',parent='1',source=a,target=b);SubElement(c,'mxGeometry',relative='1',attrib={'as':'geometry'})
        if vid=='P00':
            for a in M['actors']:
                if a['parent']: edge(a['id'],a['parent'],'generalization')
        else:
            v=next(v for v in M['views'] if v['id']==vid)
            for a,nums in v['secondary'].items():
                for n in nums: edge(a,key(n))
            for k,a,b in v['relations']:
                suffix=''
                if k=='extend':
                    r=next(r for r in M['relationships'] if (r['kind'],r['source'],r['target'])==(k,a,b)); suffix='\n['+r['condition']+']'
                edge(a,b,k,'«'+k+'»'+suffix)
            vertex('notes','\n'.join(v['notes']),260,sc.h-80,1020,76,'text;whiteSpace=wrap;fontSize=20;align=left;')
    ElementTree(doc).write(HERE/'Kinetix_Actor_Use_Cases.drawio',encoding='utf-8',xml_declaration=True)

def markdown():
    index=['# Kinetix Phase 2 Use Case Catalogue','', 'Version 1.0 | 26 October 2026 | Phase 2 review baseline', '',
    'This catalogue models requirements; it does not claim implementation or participant validation. IDs are stable across partial actor views. UC-01 through UC-54 and UC-65 are user goals; UC-55 through UC-64 factor supporting/event behavior. A support case is not an additional product module or AI function.', '',
    'Unless a case is registration, sign-in, confirmation or recovery, a valid session and permission for the action are implicit preconditions. Limited profile/confirmation/support access for an unconfirmed or restricted account does not grant marketplace access. Market actions additionally enforce active status, confirmed email and identity approval where required. Project membership and state guards still apply to each request. Shared actor participation never grants permission on an unrelated project. A user can play both marketplace roles, but cannot apply to their own project.', '',
    '## Index','', '| ID | Use case | Participants | Planned screens | Policy |', '| --- | --- | --- | --- | --- |']
    for u in M['use_cases']:
        index.append(f'| [{u["id"]}](#{u["id"].lower()}) | {u["name"]} | '+', '.join(AC[a]['name'] for a in u['actors'])+f' | {", ".join(u["screens"]) or "Backend event"} | {"/".join(u["rules"])} |')
    index+=['','## Actor and relationship interpretation','','Actors are defined in the Phase 2 review. Internal automatic cases have no invented Timer/System actor. External AI, Stripe test funding and email services participate only at their actual boundary. Payment release remains an internal simulated ledger action.','',
    'A successful path can pause for an external job or human review; pending states are explicit outcomes, never fake success. Includes factor required behavior during the corresponding publication/submission execution; withdrawal is UC-65 and does not execute a new proposal score.','',
    '## Relationships','', '| Kind | Source | Target | Extension point / condition |','| --- | --- | --- | --- |']
    for r in M['relationships']:
        cond=('**'+M['extension_points'][r['target']]+'**: '+r['condition']) if r['kind']=='extend' else 'Required behavior, not a prerequisite/chronology arrow.'
        index.append(f'| {r["kind"]} | {r["source"]} | {r["target"]} | {cond} |')
    for u in M['use_cases']:
        index+=['',f'## {u["id"]}', '', '**'+u['name']+'**', '', f'**Level:** {"User goal" if u["kind"]=="goal" else "Supporting / automatic behavior"}.', '',
        '**Participants:** '+(', '.join(a+' '+AC[a]['name'] for a in u['actors']) or 'No external initiator is required; the stored event/parent operation triggers this internal behavior.')+'.', '',
        '**Trigger:** '+trigger(u), '', '**Preconditions:** '+u['preconditions'], '', '**Main success path:**', '']
        index += [f'{i}. {s}' for i,s in enumerate(u['main_flow'],1)]
        index += ['', '**Alternatives and failures:**', '']+[f'- {s}' for s in u['alternatives']]
        index += ['', '**Postconditions:** '+u['postconditions'], '', '**Trace:** '+('/'.join(u['rules']))+'; '+(', '.join(u['screens']) or 'backend event')+'.']
        rs=[r for r in M['relationships'] if r['source']==u['id'] or r['target']==u['id']]
        if rs:
            index+=['','**Relationships:** '+('; '.join(r['source']+' «'+r['kind']+'» '+r['target']+(' ['+r['condition']+']' if r['kind']=='extend' else '') for r in rs))+'.']
        if u['id'] in M['extension_points']: index+=['','**Extension point:** '+M['extension_points'][u['id']]+'.']
    (HERE/'Kinetix_Use_Case_Catalogue.md').write_text('\n'.join(index)+'\n')
    review=['# Kinetix Phase 2 Actors and Use Case Review','', 'Prepared: 26 October 2026  ', 'Status: Phase 2 modeled and checked; awaiting the user\'s phase review.', '',
    'Phase 1 was accepted for continuation when the user requested the next phase. This package uses that baseline without adding product features. Phase 2 supplies actors, permissions, actor-wise UML views, use case descriptions and coverage. The formal Chapter 2 SRS and the 22 planned mockups are still later phases.', '',
    '## Review files','',
    '- [PDF review pack]('+str(ROOT/'output/pdf/Kinetix_Phase_2_Review.pdf')+') - diagrams, notation, authority and critical gates.',
    '- [Full use case catalogue]('+str(HERE/'Kinetix_Use_Case_Catalogue.md')+') - triggers, preconditions, success paths, exceptions and outcomes for all 65 cases.',
    '- [Editable diagrams.net source]('+str(HERE/'Kinetix_Actor_Use_Cases.drawio')+') - ten editable pages; open in diagrams.net.',
    '- [Source-feature coverage CSV]('+str(HERE/'Scope_Use_Case_Coverage.csv')+') and [actor-permission CSV]('+str(HERE/'Actor_Permissions.csv')+').',
    '- [UML notation evidence]('+str(HERE/'UML_Notation_Research.md')+') and [machine-readable model]('+str(HERE/'use_case_model.json')+').', '',
    '## 1 Actor catalogue','', '| ID | Actor | Meaning / boundary |','| --- | --- | --- |']
    for a in M['actors']: review.append(f'| {a["id"]} | {a["name"]}'+(' (abstract)' if a['kind']=='abstract' else '')+f' | {a["description"]} |')
    review+=['', 'Client and Freelancer specialize Marketplace User, which specializes Account Holder. Admin specializes Account Holder directly. This inheritance shares only genuinely common behavior. Abstract actors are modeling roles, not extra signup choices. One real account can play both Client and Freelancer; Admin is mutually exclusive.', '',
    'The supervisor, university and committee are stakeholders, not application actors. The database, scheduler, queue, internal escrow ledger, all 3 Agents and all 9 Capabilities remain inside the Kinetix subject. Automatic behavior needs no invented System or Timer actor.', '',
    '## 2 Authority matrix','', '| Action | Client | Freelancer | Admin | Guard / use cases |', '| --- | --- | --- | --- | --- |']
    review += ['| '+' | '.join(row)+' |' for row in M['permissions']]
    review += ['', 'Actor associations show participation, not full permission inheritance through use-case arrows. Each request still enforces role, account ownership/project membership and state. A dashboard shared by roles is a different filtered view for each role.', '',
    '## 3 UML views','', 'All nine use case views use **Kinetix** as the boundary. They are partial views of the same model, with one definition per UC ID. P00 is a supporting actor hierarchy, not an additional use case diagram.', '',
    'Solid undirected lines mean participation. Dashed open arrows labeled «include» point from the including case to required factored behavior. «extend» points from the extension to its meaningful base, with a named extension point and explicit condition. A hollow triangle points to the general actor. Sign-in is its own case and a session precondition elsewhere; arrows do not represent lifecycle sequence. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF), clauses 18.1 and 9.2.4.2; exact evidence is in the notation research note.', '',
    '### P00 Actor hierarchy','', f'![Actor hierarchy]({FIG}/P00_Actors.png)', '']
    for v in M['views']:
        review += ['### '+v['id']+' '+v['title'], '', f'![{v["title"]}]({FIG}/{v["id"]}.png)', '', ' '.join(v['notes']), '',
                   '[Editable SVG]('+str(FIG/(v['id']+'.svg'))+'). Cases: '+', '.join(v['primary']+v['aux'])+'.','']
    review += ['## 4 Critical behavior checks','']+['### '+title+'\n\n'+body+'\n' for title,body in CRITICAL]
    review += ['## 5 Coverage and consistency','',
    'All 70 source feature statements map to one or more cases. These links show modeling coverage, not proof that the software is implemented. Internal registry/audit functions map to supporting cases as well as human goals; creating 70 unrelated human goals would misrepresent their nature.', '',
    '| Source | Feature | Use cases | Phase 1 rules |', '| --- | --- | --- | --- |']
    source_text=(ROOT/'Kinetix_Phase_1_Review.md').read_text()
    source_rows={m.group(1):(m.group(2),m.group(3)) for m in re.finditer(r'^\| (7\.\d+ FE-[1-7]) \| (.*?) \| (.*?) \|$',source_text,re.M)}
    for c in M['source_coverage']:
        desc,rules=source_rows[c['source']];review.append('| '+c['source']+' | '+desc+' | '+', '.join(c['use_cases'])+' | '+rules+' |')
    review += ['', '### Fixed AI inventory','', '| Function | Primary use case behavior | Supporting controls |', '| --- | --- | --- |']
    for a,nums in M['ai_coverage'].items(): review.append('| '+a+' | '+', '.join(key(n) for n in nums)+' | UC-55 governance; UC-52 registry; UC-53 oversight; UC-63 audit |')
    review += ['', '### Planned screen coverage','', '| Screen | Cases using the planned interface |', '| --- | --- |']
    for i in range(1,23):
        s=f'M{i:02d}'; review.append('| '+s+' | '+', '.join(u['id'] for u in M['use_cases'] if s in u['screens'])+' |')
    review += ['', 'The M01-M22 labels refer to the approved Phase 1 screen inventory. They are trace references, not completed artwork. Automatic cases without a screen are identified as backend events in the catalogue and are carried into Phase 4 event-response analysis.', '',
    '## 6 Phase 2 checkpoint','',
    '- [x] Nine actor-organized use case diagrams plus one supporting actor hierarchy.',
    '- [x] Client/Freelancer dual roles and separate Admin inheritance/permissions preserved.',
    '- [x] Sixty-five descriptions: 55 user goals and 10 supporting/event behaviors.',
    '- [x] All 70 source features, all 12 fixed AI functions and all 22 planned screens traced.',
    '- [x] Conditions and failure paths preserve screening, approval, QA, escrow and completion gates.',
    '- [x] Editable local sources, PNG/SVG exports and a rendered PDF review pack supplied.',
    '- [ ] User reviews Phase 2 and requests corrections or approves Phase 3.', '',
    'After Phase 2 approval, Phase 3 creates the 22 planned mockups and their screen-state/field annotations. Formal requirements and NFRs follow in Phase 4; Chapter 2 Word assembly and final layout verification follow in Phase 5. No empirical interviews, usability results or AI validation measurements are claimed here.','']
    (ROOT/'Kinetix_Phase_2_Review.md').write_text('\n'.join(review))
    with (HERE/'Scope_Use_Case_Coverage.csv').open('w',newline='') as f:
        w=csv.writer(f);w.writerow(['Source feature','Feature description','Use cases','Phase 1 rules'])
        for c in M['source_coverage']: w.writerow([c['source'],source_rows[c['source']][0],'; '.join(c['use_cases']),source_rows[c['source']][1]])
    with (HERE/'Actor_Permissions.csv').open('w',newline='') as f:
        w=csv.writer(f);w.writerow(['Action','Client','Freelancer','Admin','Guard / use cases']);w.writerows(M['permissions'])

def trigger(u):
    triggers={
      'UC-55':'A registered product operation requests governed AI behavior (including a valid cached-result path).',
      'UC-56':'A posting/proposal version is proposed for publication.',
      'UC-57':'A proposal publication/update needs its versioned relevance score.',
      'UC-58':'The hired Freelancer commits a formal milestone submission or an authorized retry.',
      'UC-59':'The last normal-release eligibility gate becomes true, including an authorized unfreeze.',
      'UC-60':'Admin confirms a reasoned held-fund disposition.',
      'UC-61':'A settlement/completion or unfreeze event rechecks the full successful-project gate.',
      'UC-62':'A persisted security/project event requires notification.',
      'UC-63':'A critical operation or authorized Admin read/export requires an audit record.',
      'UC-64':'A proposal publication/update/invitation/refund event changes credit eligibility or allocation.'}
    return triggers.get(u['id'],'The authorized actor chooses “'+u['name']+'” in the relevant permitted view.')

CRITICAL=[
('Publication and proposal safety', 'A private brief may be incomplete. Publication/matching require Client verification, all 14 PRD core items, at least 16/20 total structured items, explicit Client approval and successful posting screening. Proposals require eligibility, credit policy, CAP-07 screening and CAP-04 scoring. Suspicious/uncertain returned results await Admin; absent required outputs stay pending and invisible. Admin cannot invent a score or waive missing mandatory fields.'),
('One hire and mutual version approval', 'One project has one Freelancer for every milestone. Only one pending selected contract is allowed; switching before mutual approval voids the prior pending draft. Both parties acknowledge the identical contract before workspace creation. Either party can propose an amendment; both must approve the same new version before it applies. Paid/accepted history stays immutable, and added work needs funding.'),
('QA, acceptance and ordinary release', 'Submission initiates QA without requiring tasks already marked Completed. Client reviews the original QA. A completed failed or low-confidence result can be accepted only through a reasoned override, preserving the original score. Missing QA cannot be overridden. Acceptance records Approved; normal Paid requires funded escrow, completed QA, acceptance/override and no project hold. The 60-second release target starts at the last gate becoming true. No silence-based acceptance exists.'),
('Concern, settlement and completion rewards', 'Either party can raise a concern, which freezes all unsettled project escrow. Admin reads relevant project records with a logged purpose and can release, refund or finally partially settle with a reason. All holding concerns must be resolved before explicit unfreeze. Past releases are not automatically clawed back. A successful-project certificate, verified completion, competency contribution and +3 credit event occur once only after all milestones are accepted and fully paid and no hold remains; partial/canceled work does not qualify.'),
('PKR fees and credit integrity', 'For agreed base M, each fee f(M) is 8% rounded half-up to two decimals. Client funds M+f(M); Freelancer receives M-f(M); platform fees are 2f(M). For Rs 10,000 these are Rs 10,800, Rs 9,200 and Rs 1,600. A final held-fund allocation with earned base E refunds M+f(M)-E-f(E), pays E-f(E), and retains 2f(E). Credits start at 10, cost 1 for nonexempt first publication, reward +3 per successful project and one-time +2 for a complete verified Freelancer profile, cap at 20, with no purchases/expiry. Top-5 priority invitations and edits are free.'),
('Scope, privacy and evidence limits', 'Admin has purpose-based logged access for support, fraud and payment reviews; it does not inherit marketplace roles. Parties see their own/permitted project data. AI receives minimized authorized context. All 3 Agents and 9 Capabilities remain internal and fixed. Stripe is test mode; Paid is an internal simulated ledger result. Interviews, questionnaires, usability tests and AI validation datasets/results remain planned. This phase validates document/model consistency and rendered artifacts, not implemented-system performance.')]

def pdf():
    styles=getSampleStyleSheet()
    styles.add(ParagraphStyle(name='TitleK',fontName='NotoB',fontSize=24,leading=31,textColor=colors.HexColor(INK),spaceAfter=15))
    styles.add(ParagraphStyle(name='H1K',fontName='NotoB',fontSize=16,leading=21,textColor=colors.HexColor(INK),spaceAfter=9))
    styles.add(ParagraphStyle(name='H2K',fontName='NotoB',fontSize=11,leading=15,textColor=colors.HexColor(BLUE),spaceAfter=6,spaceBefore=10))
    styles.add(ParagraphStyle(name='BodyK',fontName='Noto',fontSize=9.4,leading=14,spaceAfter=8))
    styles.add(ParagraphStyle(name='SmallK',fontName='Noto',fontSize=8.1,leading=11,spaceAfter=5))
    styles.add(ParagraphStyle(name='CellK',fontName='Noto',fontSize=7.5,leading=10))
    styles.add(ParagraphStyle(name='HeadK',fontName='NotoB',fontSize=8,leading=11,textColor=colors.white))
    story=[]; pagew,pageh=A4; usablew=pagew-72
    def p(s,style='BodyK'): return Paragraph(esc(s),styles[style])
    story += [Spacer(1,50),p('KINETIX','TitleK'),p('Phase 2: Actors and Use Cases','H1K'),p('Review pack | 26 October 2026'),Spacer(1,15),p('Nine actor-organized UML use case diagrams, one actor hierarchy, authority rules and critical behavior gates. This package models the accepted Phase 1 baseline for review; it is not the final Chapter 2 SRS.'),Spacer(1,12)]
    stats=[['9','65','70','22'],['Use case views','Defined cases','Scope features','Planned screens']]
    t=Table([[p(s,'H1K') for s in stats[0]],[p(s,'SmallK') for s in stats[1]]],colWidths=[usablew/4]*4)
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,-1),colors.HexColor(LIGHT)),('VALIGN',(0,0),(-1,-1),'TOP'),('TOPPADDING',(0,0),(-1,-1),10),('BOTTOMPADDING',(0,0),(-1,-1),10)]));story+=[t,Spacer(1,18)]
    for s in ['Review the authority matrix and Client/Freelancer/Admin views together; association lines alone do not grant permission.','Every case has its own trigger, preconditions, main path, exceptions and outcome in phase2/Kinetix_Use_Case_Catalogue.md. The .drawio and SVG files provide editable diagram sources.','Phase 3 will create the 22 planned mockups after this phase is reviewed. Formal FR/NFR writing and Word assembly remain Phases 4 and 5.']: story.append(p(s))
    story += [p('Notation authority','H2K'),Paragraph('OMG UML 2.5.1, clauses 18.1 and 9.2.4.2. <link href="https://www.omg.org/spec/UML/2.5.1/PDF" color="#214863">Official specification</link>. The local UML_Notation_Research.md records the verified clauses and their application.',styles['SmallK']),PageBreak()]
    story += [p('Reading the actor model','H1K'),p('Client and Freelancer inherit Marketplace User; that abstract role inherits Account Holder. Admin inherits Account Holder directly and cannot gain marketplace authority. Visitor is not a signup role. Abstract actors reduce duplication and are not extra account types.'),p('Solid line: participation. Hollow triangle: specialized actor points toward its general role. Dashed open arrow «include»: source requires the target behavior. Dashed open arrow «extend»: optional/guarded behavior points toward its meaningful base. Each conditional extension names an extension point and condition.'),p('All use cases in P01-P09 sit inside the named Kinetix boundary. Internal AI functions, scheduler, queue and ledger are not actors. An automated case needs no invented Timer/System actor. Sign-in is a precondition for authorized work, not a repeated include on every case.')]
    im=Image(str(FIG/'P00_Actors.png'));im._restrictSize(usablew,445);story += [im,p('P00 is a supporting inheritance view. External services exchange data only at their actual boundaries. The Stripe test service funds the sandbox; it does not own Kinetix simulated escrow release.','SmallK'),PageBreak()]
    for v in M['views']:
        story += [p(v['id']+'  '+v['title'],'H1K')]
        im=Image(str(FIG/(v['id']+'.png'))); im._restrictSize(usablew,605)
        story += [im,Spacer(1,4)]
        for note in v['notes']: story.append(p(note,'SmallK'))
        story.append(PageBreak())
    story += [p('Actor authority matrix','H1K'),p('C = owning Client; F = eligible applicant or hired Freelancer as stated. Each shared action still checks identity, membership and state. Admin access has a recorded operational purpose. Detailed guard/use-case references are in Actor_Permissions.csv.','SmallK')]
    cells=[[Paragraph(x,styles['HeadK']) for x in ['Action','Client','Freelancer','Admin']]]
    for row in M['permissions']: cells.append([p(x,'CellK') for x in row[:4]])
    table=Table(cells,colWidths=[usablew*.29,usablew*.23,usablew*.23,usablew*.25],repeatRows=1,hAlign='LEFT')
    table.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor(BLUE)),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#f3f6f8')]),('VALIGN',(0,0),(-1,-1),'TOP'),('TOPPADDING',(0,0),(-1,-1),7),('BOTTOMPADDING',(0,0),(-1,-1),7),('LINEBELOW',(0,0),(-1,0),.5,colors.white)]))
    story += [table,PageBreak(),p('Critical guards and outcomes','H1K')]
    for title,body in CRITICAL: story.append(KeepTogether([p(title,'H2K'),p(body)]))
    story += [PageBreak(),p('Coverage and review checkpoint','H1K'),p('All ten modules and all 70 source feature statements map to use cases in Scope_Use_Case_Coverage.csv. The full review Markdown also maps the 12 fixed AI functions and all M01-M22 planned screens. Coverage proves that the documents account for the source; it is not a software-test result.'),p('The catalogue contains 55 user goals and 10 supporting/event behaviors. Repeated IDs on different actor views refer to the same definition. All extension conditions and named extension points are recorded; required publication checks are distinct from ordinary reading and proposal withdrawal.'),p('Review focus','H2K')]
    for s in ['Are Client, Freelancer and Admin permissions faithful to the accepted baseline?','Do the actor views and failure paths preserve mutual contracts, Client acceptance, whole-project holds and idempotent rewards?','Does any case conflict with the source or an explicit decision? Corrections belong in this phase before screen design.']:
        story.append(p('- '+s))
    story += [p('Next phase','H2K'),p('After Phase 2 approval, Phase 3 creates the planned mockups with their fields, validation, empty/loading/error and permission states. No interviews, usability studies or AI validation results are fabricated.'),p('Files','H2K'),p('Kinetix_Phase_2_Review.md: complete review and coverage.\nphase2/Kinetix_Use_Case_Catalogue.md: all case descriptions.\nphase2/Kinetix_Actor_Use_Cases.drawio: editable ten-page source.\nphase2/diagrams/: SVG and PNG figures.\nphase2/use_case_model.json: structured model.','SmallK')]
    out=ROOT/'output/pdf/Kinetix_Phase_2_Review.pdf';out.parent.mkdir(parents=True,exist_ok=True)
    def footer(c,doc):
        c.setStrokeColor(colors.HexColor('#d8e1e8'));c.line(36,33,pagew-36,33)
        c.setFont('Noto',8);c.setFillColor(colors.HexColor(GRAY));c.drawString(36,20,'Kinetix | Phase 2 review | 26 October 2026');c.drawRightString(pagew-36,20,str(doc.page))
    doc=SimpleDocTemplate(str(out),pagesize=A4,leftMargin=36,rightMargin=36,topMargin=35,bottomMargin=44,title='Kinetix Phase 2 Actors and Use Cases',author='Kinetix project requirements review')
    doc.build(story,onFirstPage=footer,onLaterPages=footer)
    print(out)

if __name__=='__main__':
    if '--pdf' in sys.argv: pdf()
    else:
        scenes={'P00':actor_scene()};scenes['P00'].save(FIG/'P00_Actors.svg')
        for v in M['views']:
            scenes[v['id']]=build_view(v);scenes[v['id']].save(FIG/(v['id']+'.svg'))
        drawio(scenes);markdown()
        (HERE/'diagram_geometry.json').write_text(json.dumps({id:{'width':s.w,'height':s.h,'nodes':s.nodes,'actors':s.actors,'edges':s.edges} for id,s in scenes.items()},indent=2))
        print('Rendered 10 editable SVG views, diagrams.net source, catalogue, review and CSV matrices.')
