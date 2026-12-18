from pathlib import Path
import json,csv,sys
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A3,landscape
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph
from reportlab.lib.styles import ParagraphStyle
from xml.sax.saxutils import escape

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
M=json.loads((HERE/'screen_model.json').read_text())
pdfmetrics.registerFont(TTFont('Noto','/usr/share/fonts/noto/NotoSans-Regular.ttf'))
pdfmetrics.registerFont(TTFont('NotoB','/usr/share/fonts/noto/NotoSans-Bold.ttf'))
INK='#193236';MUTED='#4e6263';ACCENT='#086b63'

def prototype():
    css=(HERE/'style.css').read_text();js=(HERE/'app.js').read_text();payload=json.dumps(M,ensure_ascii=False).replace('</','<\\/')
    html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Offline synthetic Kinetix requirements mockups"><title>Kinetix Phase 3 mockups</title><style>'+css+'</style></head><body><div id="root"></div><dialog id="dialog" aria-modal="true"></dialog><div id="toast" class="toast hidden" role="status"></div><script>const MODEL='+payload+';</script><script>'+js+'</script></body></html>'
    target=ROOT/'Kinetix_Phase_3_Mockups.html'
    if not target.exists() or target.read_text()!=html: target.write_text(html)

def docs():
    catalog=['# Kinetix Phase 3 Screen and State Specifications','','Version 1.0 | 26 October 2026 | Phase review artifact','',
    'Every name, project, file, score, status, date, metric and transaction below is a synthetic UI example. Screens show independent workflow snapshots, not a claim that every view exists at one instant. No provider, payment, email, verification or real account operation runs. These are interface origins for Phase 4 requirements, not implementation evidence.','',
    'Numbered markers 1-4 correspond to each screen\'s annotations. Field IDs identify controls or read-only values/groups. A field marked required may be conditionally required for its specific role/state/action; the validation column supplies that condition. Native controls and local transitions demonstrate selected behavior; service authorization, persistence and NFR acceptance remain future implementation work.','',
    'The standalone HTML includes all screen/state choices in a review toolbar outside the product UI. Role navigation stays within the illustrated persona; the toolbar can choose another synthetic persona for inspection. Mobile exports show the first 390x1000 viewport; inner content, tables and boards remain scrollable.','',
    '## Navigation and role boundaries','',
    '- Client: dashboard → project scope/PRD → talent/proposals → contract → workspace/QA/payments.',
    '- Freelancer: dashboard → matched opportunities → own proposal/contract → funded workspace/submission/earnings.',
    '- Admin: overview → review queues/held projects/support → governed registry and audit. No marketplace role switcher.',
    '- Common: own profile, in-app notifications, own support and governance participation as authorized.',
    '- Either project party can propose an amendment and edit task descriptions. Only the Client accepts delivery; only the hired Freelancer formally submits it.','']
    rows=[]
    for s in M['screens']:
        id=s['id'];catalog += [f'## {id} {s["title"]}','',f'**Role:** {s["role"]}. **Primary action:** {s["primary_action"]}.','',f'**Use cases:** {", ".join(s["use_cases"])}. **Rules:** {"/".join(s["rules"])}.','',f'![{id} desktop]({HERE}/screens/{id}_desktop.png)','',f'[Mobile first viewport]({HERE}/screens/{id}_mobile.png) · [State variant: {s["states"][s["variant"]]}]({HERE}/screens/{id}_variant.png)','', '**Annotations:**','']
        catalog += [f'{a["id"]}. {a["text"]}' for a in s['annotations']]
        catalog += ['','**Field/control specification:**','','| Field ID | Label | Type | Required | Validation / visibility |','| --- | --- | --- | --- | --- |']
        for f in s['fields']:
            catalog.append(f'| {f["id"]} | {f["label"]} | {f["type"]} | {"Conditional / yes" if f["required"] else "No"} | {f["validation"]} |')
            rows.append([id,s['title'],f['id'],f['label'],f['type'],f['required'],f['validation'],'; '.join(s['use_cases'])])
        catalog += ['','**Reviewable states:**','','| State key | Meaning |','| --- | --- |']
        catalog += [f'| {k} | {v} |' for k,v in s['states'].items()]
        catalog += ['', '**Source feature trace:** '+', '.join(s['source_features'])+'.','']
    (HERE/'Screen_State_Specifications.md').write_text('\n'.join(catalog)+'\n')
    with (HERE/'Field_Use_Case_Mapping.csv').open('w',newline='') as f:
        w=csv.writer(f);w.writerow(['Screen','Screen title','Field ID','Label','Type','Required','Validation / visibility','Use cases']);w.writerows(rows)
    with (HERE/'Screen_Coverage.csv').open('w',newline='') as f:
        w=csv.writer(f);w.writerow(['Screen','Role','Use cases','Included supporting behavior','Phase 1 rules','Source features','Default state','Captured variant'])
        for s in M['screens']:w.writerow([s['id'],s['role'],'; '.join(s['use_cases']),'; '.join(s['expanded_use_cases']),'; '.join(s['rules']),'; '.join(s['source_features']),s['default'],s['variant']])
    verified=(HERE/'Verification_Report.json').exists() and json.loads((HERE/'Verification_Report.json').read_text()).get('passed',False)
    review=['# Kinetix Phase 3 Mockup Review','','Prepared: 26 October 2026  ','Status: Phase 3 mockup package prepared for the user\'s review. Phase 4 is not started.','',
    'The user approved continuation from Phase 2. This package illustrates the fixed policy and actor/use case baseline in 22 distinct screens, with responsive desktop/mobile captures and state variants. It exceeds the requested minimum of ten mockups; variants do not count as additional distinct screens.','',
    '## Review files','',
    f'- [PDF review pack]({ROOT}/output/pdf/Kinetix_Phase_3_Review.pdf).',
    f'- [Offline interactive mockups]({ROOT}/Kinetix_Phase_3_Mockups.html). Open in a browser; use the review toolbar to choose a screen/state.',
    f'- [Detailed field/state specifications]({HERE}/Screen_State_Specifications.md) and [field/use case CSV]({HERE}/Field_Use_Case_Mapping.csv).',
    f'- [Screen coverage CSV]({HERE}/Screen_Coverage.csv), [structured screen model]({HERE}/screen_model.json), and [visual system]({ROOT}/DESIGN.md).',
    f'- [Verification evidence]({HERE}/Verification_Report.json), [local browser checks]({HERE}/Browser_Verification.json), and [independent review with resolved findings]({HERE}/Independent_Review.md).',
    f'- Governing [policy baseline]({ROOT}/Kinetix_Phase_1_Policy_Baseline.md) and [approved use case review]({ROOT}/Kinetix_Phase_2_Review.md).','',
    '## What is shown','',
    'Desktop captures use 1440x1000; mobile captures use the first 390x1000 viewport. The HTML adapts at 320, 390, 768 and 1440 pixels. Tall mobile forms scroll; wide data/kanban containers have their own labeled scrolling region. Screen/state selection and the synthetic-data notice sit outside the product interface.','',
    'All examples are synthetic. The local prototype demonstrates selected UI transitions and confirmation gates, without executing real authentication, identity review, provider calls, messaging, email or transfers. The screenshots are not implementation, research, usability or AI-accuracy results. Screen snapshots can illustrate different moments of the same example workflow.','',
    '## Screen inventory','', '| ID | Distinct mockup | Main role | Captured state variant |','| --- | --- | --- | --- |']
    for s in M['screens']:review.append('| '+s['id']+' | '+s['title']+' | '+s['role']+' | '+s['states'][s['variant']]+' |')
    review += ['', '## Important behavior preserved','',
    '- Public signup is Client/Freelancer; Admin is private and has no marketplace switcher. Own-project application is blocked by the account rule.',
    '- A role profile must be complete before activation. Mock identity uses a declaration/synthetic reference, without real ID upload.',
    '- PRD approval requires 14 core fields, 16/20 overall, explicit Client approval and valid posting screening before matching.',
    '- Eligible wider proposals reserve one credit; priority Top-5 invitations/edits are free. Unavailable required checks stay pending and invisible.',
    '- Both parties acknowledge the same initial contract/amendment. Pending amendments leave the effective version unchanged.',
    '- Client QA override needs a returned result and reason; original QA stays intact. Missing QA cannot be overridden.',
    '- Funding is milestone-specific. Both 8% fees use the same base. Acceptance remains separate from a committed simulated release.',
    '- Concern holds are project-wide; Admin records purpose/reason, conserves allocations, and explicitly unfreezes only after all holding concerns resolve.',
    '- Certificates/competency/credits follow accepted, fully paid, unfrozen project completion; partial/canceled work does not qualify.',
    '- AI registry stays exactly 3 Agents and 9 Capabilities. Admin cannot invent a missing required output or silently edit historical scores.','',
    '## Phase 3 checkpoint','',
    '- [x] Draw all 22 distinct planned screens with meaningful data and role context.',
    '- [x] Provide desktop/mobile exports and one captured state variant per screen.',
    '- [x] Specify fields, actions, validation, alternative states and trace references.',
    f'- [{"x" if verified else " "}] Complete artifact/interaction/responsive verification and independent review.',
    '- [ ] User reviews Phase 3 and requests changes or approves Phase 4.','',
    'After this review, Phase 4 writes the formal Chapter 2 requirements, backend event-response analysis, NFRs and interface requirements. Final Word assembly and rendered layout checks remain Phase 5.','']
    (ROOT/'Kinetix_Phase_3_Review.md').write_text('\n'.join(review))

def pdf():
    out=ROOT/'output/pdf/Kinetix_Phase_3_Review.pdf';out.parent.mkdir(parents=True,exist_ok=True)
    w,h=landscape(A3);c=canvas.Canvas(str(out),pagesize=(w,h));c.setTitle('Kinetix Phase 3 Mockup Review');c.setAuthor('Kinetix requirements review')
    body=ParagraphStyle('body',fontName='Noto',fontSize=11,leading=16,textColor=colors.HexColor(INK))
    small=ParagraphStyle('small',fontName='Noto',fontSize=9.2,leading=13,textColor=colors.HexColor(MUTED))
    count=0
    def paragraph(text,x,y,width=1060,style=body):
        p=Paragraph(escape(text),style);pw,ph=p.wrap(width,1000);p.drawOn(c,x,y-ph);return y-ph
    def header(title,sub):
        c.setFillColor(colors.HexColor(INK));c.setFont('NotoB',19);c.drawString(36,h-43,title)
        paragraph(sub,36,h-58,1110,small)
    def end():
        nonlocal count
        count+=1;c.setStrokeColor(colors.HexColor('#ccd8d5'));c.line(36,36,w-36,36);c.setFillColor(colors.HexColor(MUTED));c.setFont('Noto',8)
        c.drawString(36,21,'Kinetix | Phase 3 review | Synthetic data | 26 October 2026');c.drawRightString(w-36,21,str(count));c.showPage()
    header('KINETIX  /  Phase 3 mockups','22 distinct screens, desktop/mobile adaptations and guarded workflow states for review')
    y=h-125
    for title,text in [
      ('Purpose','Translate the approved scope and use case model into reviewable interfaces. This pack is a mockup review artifact, not the final Chapter 2 Word SRS or an implemented marketplace.'),
      ('How to review','Numbered markers 1-4 explain each screen. Use the offline HTML to inspect the complete state set and scroll the mobile forms. The field/state specification gives stable field IDs, validation and use case links.'),
      ('Evidence boundary','Every displayed person, project, credential, file, number and transaction is synthetic. No actual AI calls, identity verification, email or payment is performed. Interviews, usability studies and validation datasets/results remain planned.'),
      ('Presentation','Light work surfaces, restrained teal actions, consistent forms and explicit status text. These are selected presentation recommendations under the user\'s delegated judgment and remain open to this phase review.'),
      ('Review outputs',f'22 desktop captures + 22 mobile first-view captures + 22 state-variant captures. The HTML exposes {sum(len(s["states"]) for s in M["screens"])} screen/state combinations; {sum(len(s["fields"]) for s in M["screens"])} fields or read-only/control groups are specified.')]:
        c.setFillColor(colors.HexColor(ACCENT));c.setFont('NotoB',14);c.drawString(36,y,title);y=paragraph(text,36,y-12,1010)-33
    end()
    header('Read the screens with their permissions','The local review toolbar is separate from the product interface and can choose synthetic personas/states.')
    y=h-115
    for title,text in [
      ('Client','Own project scoping, PRD approval, matching/proposal decisions, contract acknowledgment, funding and delivery acceptance.'),
      ('Freelancer','Own complete profile/evidence, personalized eligible opportunities, own proposal, funded task work, delivery submission and permitted earnings.'),
      ('Admin','Private account class, logged purpose-based review, returned-result moderation, held-fund disposition, support and AI/audit oversight. No Client/Freelancer role switch.'),
      ('Human gates','Both parties approve the same contract/amendment version. A Client override retains original QA and requires a reason. Normal release still waits for funding, completed QA, acceptance and no project hold.'),
      ('Review files','Kinetix_Phase_3_Mockups.html provides offline navigation. phase3/Screen_State_Specifications.md contains all fields/states. phase3/Screen_Coverage.csv links the approved use cases and source features.'),
      ('Reading small screens','Each right-hand mobile image is a first viewport, not a full-page compressed form. Further content scrolls in the HTML. Desktop/money fields remain readable at document zoom.')]:
        c.setFillColor(colors.HexColor(ACCENT));c.setFont('NotoB',13);c.drawString(36,y,title);y=paragraph(text,36,y-12,1030)-28
    end()
    for s in M['screens']:
        header(s['id']+'  '+s['title'],s['role']+' | Default: '+s['states'][s['default']])
        dw=880;dh=dw*1000/1440;mw=188;mh=mw*1000/390;top=h-87
        c.drawImage(str(HERE/'screens'/f'{s["id"]}_desktop.png'),36,top-dh,width=dw,height=dh)
        c.drawImage(str(HERE/'screens'/f'{s["id"]}_mobile.png'),934,top-mh,width=mw,height=mh)
        c.setFont('Noto',9);c.setFillColor(colors.HexColor(MUTED));c.drawString(934,top-mh-17,'390 px mobile · first viewport')
        y=top-dh-15
        for i,a in enumerate(s['annotations']):
            x=36+(i%2)*558;yy=y-(i//2)*43
            c.setFont('NotoB',10);c.setFillColor(colors.HexColor(ACCENT));c.drawString(x,yy-9,str(a['id'])+'.')
            paragraph(a['text'],x+17,yy,520,small)
        c.setFont('Noto',8);c.setFillColor(colors.HexColor(MUTED));c.drawString(36,47,'Trace: '+', '.join(s['use_cases'])+'  |  '+('/'.join(s['rules'])))
        end()
    for id,state in M['critical_states']:
        s=next(s for s in M['screens'] if s['id']==id)
        header(id+'  /  '+s['states'][state],s['title']+' | Critical state variation; same distinct screen')
        dw=900;dh=dw*1000/1440;top=h-88
        c.drawImage(str(HERE/'screens'/f'{id}_variant.png'),36,top-dh,width=dw,height=dh)
        y=top-14
        for a in s['annotations']:
            c.setFont('NotoB',11);c.setFillColor(colors.HexColor(ACCENT));c.drawString(961,y,str(a['id'])+'.');y=paragraph(a['text'],961,y-14,190,small)-24
        paragraph('The complete alternative state set and conditional fields are in the standalone HTML and field/state specification.',36,96,1020,small)
        end()
    header('Coverage and Phase 3 review gate','Each row is a distinct screen. State variants do not inflate the minimum mockup count.')
    x=36;y=h-105
    for i,s in enumerate(M['screens']):
        if i==11:x=610;y=h-105
        c.setFillColor(colors.HexColor(ACCENT));c.setFont('NotoB',10);c.drawString(x,y,s['id'])
        y=paragraph(s['title'],x+40,y+1,490,body)-6
        y=paragraph(', '.join(s['use_cases']),x+40,y,490,small)-17
    paragraph('Next: user review of the mockups. Phase 4 formalizes FRs, backend event responses, NFRs and interface requirements. Phase 5 assembles and verifies the Chapter 2 Word document. No final SRS or research result is implied by this phase.',36,110,1080,body)
    end();c.save();print(f'{out} ({count} pages)')

if '--pdf' in sys.argv:pdf()
else:prototype();docs();print('Built standalone HTML, screen/state specification and trace CSVs.')
