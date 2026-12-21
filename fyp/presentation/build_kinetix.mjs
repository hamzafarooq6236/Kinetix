import fs from 'node:fs/promises';
import path from 'node:path';
import {FileBlob,PresentationFile} from 'file:///C:/Users/hp/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs';
const ROOT='C:/Users/hp/OneDrive/Desktop/srs/srs';
const BUILD=ROOT+'/presentation';
const SOURCE='C:/Users/hp/OneDrive/Desktop/Relay_SRS_Presentation_v2.pptx';
const p=await PresentationFile.importPptx(await FileBlob.load(SOURCE));
const originals=[...p.slides.items];
const originalIds=(await p.inspect({select:'$.slides[*]',include:['id']})).records.map(r=>r.id);
const made=[];
const NAVY='#0F2F66',BLUE='#1B4F9C',GRAY='#5B6B82';
const sourceSrs='Kinetix_SRS_v1.0.docx, Chapter 2, version 1.0 (26 October 2026).';
const buf=async f=>{const b=await fs.readFile(f);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};
async function clone(n,ref){
 const s=originals[n-1].duplicate();s.moveTo(p.slides.items.length-1);
 const record=(await p.inspect({select:`$.slides[${p.slides.items.length-1}]`,include:['id','elements.id','elements.kind','elements.text','elements.position','elements.style']})).records[0];
 const ts=record.elements.filter(e=>e.kind==='textbox' && e.text);
 const result={s,ts,es:record.elements,source:n}; made.push(result);
 s.speakerNotes.text=`Source: ${sourceSrs} ${ref}\nAll interface examples are synthetic SRS mockups. Quality and AI values are planned acceptance targets, not implementation results.`;
 return result;
}
function shape(d,i){return p.resolve(d.ts[i].id)}
function set(d,i,text,pt){const x=shape(d,i);x.text=text;if(pt)x.text.style={typeface:'Montserrat',fontSize:pt*4/3};return x}
function replaceAll(d,values){if(values.length!==d.ts.length)throw Error(`Slot mismatch source ${d.source}: ${values.length}/${d.ts.length}`);values.forEach((v,i)=>set(d,i,v));}
function text(d,str,x,y,w,h,pt=14,bold=false,color=NAVY){const q=d.s.shapes.add({geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});q.text=str;q.text.style={typeface:'Montserrat',fontSize:pt*4/3,bold,color,verticalAlignment:'top',insets:0,autoFit:'none'};return q}
function remove(d,e){p.delete(e.id)}
function clear(d){d.es.forEach(e=>remove(d,e));d.ts=[];d.es=[];}
function heading(d,t){text(d,t,48,43.2,864,63,28,true)}
function foot(d,t){text(d,t,48,475,864,25,10,false,GRAY)}
async function picture(d,f,pos,alt){return d.s.images.add({blob:await buf(f),contentType:'image/png',fit:'contain',position:pos,alt});}
async function replaceImages(d,files){const es=d.es.filter(e=>e.kind==='image');if(es.length!==files.length)throw Error(`Picture mismatch ${d.source} ${es.length}/${files.length}`);for(let i=0;i<es.length;i++){const im=p.resolve(es[i].id);im.replace({blob:await buf(files[i]),contentType:'image/png',alt:path.basename(files[i])});im.fit='contain';}}
const screen=n=>`${ROOT}/phase3/screens/M${String(n).padStart(2,'0')}_desktop.png`;
function pair(x,label,body,bodyPt=12.5,white=false){x.text=[{runs:[{run:label,style:{bold:true,fontSize:'10pt',typeface:'Montserrat',color:white?'#FFFFFF':BLUE}}],spaceAfter:3},{runs:[{run:body,style:{bold:!white,fontSize:`${bodyPt}pt`,typeface:'Montserrat',color:white?'#FFFFFF':NAVY}}]}];x.text.insets=0;}

// Dark opening, preserving the reference's restrained introductory composition.
{
 const d=await clone(1,'Overview and scope.');clear(d);
 text(d,'KINETIX',72,152,816,100,60,true,'#FFFFFF').text.alignment='center';
 text(d,'Software Requirements Specification',72,270,816,45,20,false,'#CADCFC').text.alignment='center';
 text(d,'AI-assisted freelance project platform',72,327,816,40,14,false,'#9FB8DE').text.alignment='center';
 text(d,'SRS v1.0',72,455,816,25,11,false,'#9FB8DE').text.alignment='center';
}
{
 const d=await clone(2,'Overview; sections 2.1–2.3.');
 const logo=d.es.find(e=>e.kind==='image');
 for(const e of d.es)if(e.id!==logo.id)remove(d,e);
 d.es=[];d.ts=[];
 text(d,'COMSATS University Islamabad',177.6,61,560,29,13,true);
 text(d,'BS Software Engineering (2023–2027)',177.6,96,560,26,10.5,false,GRAY);
 text(d,'Kinetix',57.6,157,490,100,60,true,BLUE);
 text(d,'AI-assisted freelance\nproject platform',57.6,259,480,75,20,true);
 text(d,'Software Requirements Specification (SRS)',57.6,346,520,28,11,false,GRAY);
 text(d,'TEAM MEMBERS',57.6,406,375,20,10,true,BLUE);
 [['Hamza Farooq','FA23-BSE-038'],['Hamza','FA23-BSE-037'],['Abdul Moeed','FA23-BSE-004']].forEach(([name,id],i)=>{
  text(d,name,57.6,436+i*25,175,23,11.5,true);
  text(d,id,235,436+i*25,190,23,10.5,false,GRAY);
 });
 text(d,'SUPERVISOR',480,406,400,20,10,true,BLUE);
 text(d,'Ms. Saadia Maryam',480,436,400,27,11.5,true);
 await picture(d,screen(4),{left:566,top:156,width:344,height:238.9},'Kinetix Client dashboard mockup');
 d.s.speakerNotes.text='Team and supervisor details supplied by the project team on 28 October 2026. University logo and BS Software Engineering (2023–2027) identification follow the supplied Relay reference. Project content: '+sourceSrs;
}
{
 const d=await clone(4,'Overview; sections 2.6.1–2.6.7.');
 replaceAll(d,['Problem and Solution','THE PROBLEM','1','Unclear scope and acceptance criteria','2','Limited evidence of relevant skills','3','Disputes over delivery and payment',"KINETIX’S SOLUTION",'Client-approved structured PRD','Evidence-based talent matching','Versioned contracts and delivery QA','Explicit acceptance and payment holds','10','modules','12','AI functions','1','Freelancer per project','']);
}
{
 const d=await clone(5,'Sections 2.6.1–2.6.10.');
 replaceAll(d,['Project Objectives','01','Turn a project brief into an approved, testable scope','02','Match Clients with eligible individual Freelancers','03','Record mutual approval of the same contract version','04','Track tasks, submissions, QA and revisions','05','Control simulated payments with acceptance and holds','06','Retain delivery evidence, credits and audit history','']);
}
{
 const d=await clone(9,'Section 2.1; rules R02 and R03.');
 replaceAll(d,['User Classes and Access','One marketplace account can activate separate Client and Freelancer profiles','Client','Defines scope, hires one Freelancer, funds milestones and accepts delivery','Freelancer','Maintains evidence, submits proposals and delivers agreed milestones','Administrator','Reviews verification, risk, support, holds and governed AI operations','Admin access is privately provisioned and separate from marketplace roles','']);
}
{
 const d=await clone(6,'Sections 2.2, 2.3 and 2.8. Source technology baseline.');
 replaceAll(d,['Tools and Technologies','Frontend','Next.js 15','React 19','Backend','Node.js 22','Prisma 6','TypeScript 5','Jobs / chat','BullMQ 5','Socket.IO','AI services','Shared AI layer','OpenAI-compatible interface','Embeddings','Data / services','PostgreSQL 17','pgvector','Redis 7','Test pay','']);
 foot(d,'Tailwind 3.4+ for styling. Private file storage, email delivery and Stripe Connect test mode.');
}
{
 const d=await clone(7,'Industry evaluation feedback supplied by the project team on 28 October 2026.');
 replaceAll(d,['Industry Feedback Addressed','Positive industry evaluation','FEEDBACK AREA','EVALUATOR COMMENTS','Project understanding\nExcellent clarity','Problem and solution\nThe team clearly explained the problem, proposed solution and technical approach.','Technology decisions\nWell-justified choices','Selection rationale\nThe team explained the selected tools and technologies, and why alternatives were not chosen.','Overall evaluation\nStrong technical explanation','Distinctive performance\nThe first group to provide a clear, well-justified technical explanation throughout the evaluation. Good job, team.','']);
 d.s.speakerNotes.text='Source: industry evaluation feedback supplied by the project team on 28 October 2026. Full feedback:\nThe students demonstrated excellent clarity and understanding of their proposed project. They were able to clearly explain the problem, proposed solution, technical approach, and the rationale behind their selection of tools and technologies. They also demonstrated a good understanding of why alternative technologies were not selected. Overall, this was the first group that provided a clear and well-justified technical explanation throughout the evaluation. Good job, team.\nThe supplied feedback is positive and does not list corrective concerns. The slide summarizes the evaluator comments without inventing remedial work or an approval status.';
}
{
 const d=await clone(8,'Section 2.6 functional requirement module structure.');
 replaceAll(d,['Key Modules','01','Identity and Verification','02','Project Scoping','03','Talent Matching','04','Contracts and Proposals','05','Project Workspace','06','Escrow and Payments','07','QA and Validation','08','Analytics and Dashboard','09','Collaboration and Support','10','AI Service Layer and Registry','','','10','modules across the project lifecycle','']);
}
{
 const d=await clone(9,'Section 2.5 and the approved scope/policy baseline.');
 replaceAll(d,['Requirements Elicitation','Documented inputs used to establish the Kinetix requirements','Document Review','Reviewed the revised project scope to identify roles, features and prototype boundaries','Desk Research','Studied official Upwork and Fiverr documentation on milestones, proposals and trust','Scope Clarification','Resolved business rules for credits, QA, contracts, payment holds and AI oversight','Outcome: approved requirements and explicit rules for the ten-module prototype','']);
 set(d,2,'Document Review',15);set(d,4,'Desk Research',15);set(d,6,'Scope Clarification',15);
 d.s.speakerNotes.text='Sources: Kinetix_Revised_Scope_v2.docx; Kinetix_Phase_1_Policy_Baseline.md; Kinetix_Phase_1_Marketplace_Research.md (desk research dated 25 October 2026); the supplied project conversation history; '+sourceSrs+' Section 2.5.\nThe research record identifies official Upwork and Fiverr help documentation as desk-research inputs. Project-specific decisions were clarified in the approved scope/policy discussion. Interviews, questionnaires and user studies remain planned; this slide does not claim they were conducted. The next slide explains the mockup and event-response analysis used to specify requirements.';
}
{
 const d=await clone(10,'Section 2.5 requirement identifying technique.');
 replaceAll(d,['Requirements Analysis','Mockup-Based Analysis','Derive fields, actions and visible state rules','22 screens','Event-Response Analysis','Specify callbacks, retries, timers and ledger effects','30 backend events','Traceability','Connect approved scope, use cases and requirements','70 source features','']);
 foot(d,'65 use cases. 130 field/control groups. 112 screen states. No interview or survey findings are claimed.');
}
{
 const d=await clone(11,'Section 2.5.3; FR-022, FR-056, FR-058, FR-059 and FR-093.');
 set(d,0,'Event-Response Examples');set(d,1,'Backend behavior includes failure paths and repeat-event protection');
 const tb=p.resolve(d.es.find(e=>e.kind==='table').id);
 const vals=[['Event','Trigger','System response','Exception'],['Project publication','Client approves PRD','Validate checklist and mandatory risk screening','Missing screening keeps publication pending'],['Delivery QA','Formal milestone submission','Evaluate the exact submission and criteria version','Unavailable QA blocks acceptance'],['Milestone release','Last release gate becomes true','Commit one simulated allocation within 60 seconds','A hold blocks release. Retries retain the clock']];
 for(let r=0;r<4;r++)for(let c=0;c<4;c++)tb.cells.set(r,c,vals[r][c]);
 set(d,2,'');
}
{
 const d=await clone(12,'Sections 2.6.1–2.6.7; normal Client/Freelancer lifecycle.');
 replaceAll(d,['Storyboard: Project Journey','1','Verify','Confirm email and mock identity','2','Define scope','Approve PRD and pass screening','3','Agree terms','Select proposal and approve contract','4','Deliver','Fund, submit and complete QA','5','Accept / pay','Accept explicitly and release if unheld','']);
 await replaceImages(d,[screen(2),screen(7),screen(11),screen(13),screen(15)]);
}
{
 const d=await clone(13,'Section 2.4, Figure 2.1 P01 system overview and actor model.');
 replaceAll(d,['System Use Case Model','ACTOR MODEL','Visitor','Client','Freelancer','Administrator','Shared abstract roles','Three external services','SCOPE','65 use cases across nine views\nAI functions remain inside Kinetix','']);
 const pic=d.es.find(e=>e.kind==='image');remove(d,pic);
 await picture(d,`${ROOT}/phase2/diagrams/P01.png`,{left:48,top:113,width:520,height:383},'Kinetix system overview use-case diagram P01');
}
{
 const d=await clone(14,'Section 2.5.2, screens M01–M22.');
 replaceAll(d,['Mockup Coverage','M01  Account access','M03  Reputation Passport','M05  Freelancer dashboard','M06  Opportunities','M07  Guided brief','M10  Proposal submission','M11  Proposal review','M17  Support tickets','M18  Feedback','M19  Platform operations','M20  Moderation queue','22 screens with desktop and mobile views','']);
 await replaceImages(d,[1,3,5,6,7,10,11,17,18,19,20].map(screen));
 d.s.speakerNotes.text+= '\nThis overview shows eleven screens. The module slides and held-project slide show the remaining eleven. Mockup images are illustrative, not evidence of a running application.';
}
const modules=[
 ['Identity and Verification',2,[['FR-001–008','Account access and role activation'],['FR-035–037','Skills, evidence and Reputation Passport'],['FR-044–047','Admin verification and risk review']],['R02 / R03','Email confirmation and approved mock identity gate marketplace actions.'],'2.6.1'],
 ['Project Scoping',8,[['FR-020–021','Guided brief and generated PRD'],['FR-075–078','Checklist, clarity and budget advice'],['FR-022 / 056','Client approval and posting checks']],['R06','At least 16 of 20 items, including all 14 core items, plus approval and screening.'],'2.6.2'],
 ['Talent Matching',9,[['FR-023–024','Rank, explain, shortlist and invite'],['FR-079–080','Eligibility and weighted ranking'],['FR-038 / 081','Matched opportunities and Top 5 priority']],['R03 / R07','Block self-application by account ID. Restrict candidates to eligible profiles.'],'2.6.3'],
 ['Contracts and Proposals',12,[['FR-025–028','Review, negotiate and approve terms'],['FR-039 / 057','Publish a checked and scored proposal'],['FR-014–015','Approve versioned amendments']],['R08 / R09','Both parties approve the same version. One Freelancer per project.'],'2.6.4'],
 ['Project Workspace',13,[['FR-012 / 089','Tasks and permitted status changes'],['FR-016 / 090','Milestone context and activity history'],['FR-041 / 091','Formal submissions and review reminders']],['R09 / R10','Preserve accepted and paid history. Silence never accepts a delivery.'],'2.6.5'],
 ['Escrow and Payments',15,[['FR-029 / 092','Fund simulated PKR milestones'],['FR-059 / 093','Release only after every required gate'],['FR-034 / 060','Show invoices and final allocations']],['R11','Client pays base +8%. Freelancer receives base −8%. Round fees to two decimals.'],'2.6.6'],
 ['QA and Validation',14,[['FR-030 / 058','Evaluate versioned submission evidence'],['FR-031–032','Request revision or explicitly accept'],['FR-033 / 099','Record a reasoned QA override']],['R13','Unavailable QA blocks acceptance. An override retains the original result.'],'2.6.7'],
 ['Analytics and Dashboard',4,[['FR-017 / 100','Role dashboard and project progress'],['FR-101–102','Explain health metrics and denominators'],['FR-018 / 053','Permitted reports and AI usage']],['R16','Dashboard access follows role and ownership. Exports contain permitted records only.'],'2.6.8'],
 ['Collaboration and Support',16,[['FR-013 / 104','Project chat and versioned summaries'],['FR-010 / 048','Support tickets and Admin responses'],['FR-011 / 049','Governance feedback and moderation']],['R17 / R18','After 50 new human messages, summarize. Uncertain summaries need party approval.'],'2.6.9'],
 ['AI Service Layer and Registry',22,[['FR-052 / 055','Governed registry and shared execution'],['FR-108–110','Retries, quotas and minimized input'],['FR-053–054','Usage, interventions and audit history']],['R14 / R19','Exactly 3 Agents and 9 Capabilities. Missing mandatory AI checks block progress.'],'2.6.10']
];
for(let i=0;i<modules.length;i++){
 const [name,m,reqs,rule,sec]=modules[i];const d=await clone(15,`Section ${sec}; screen M${String(m).padStart(2,'0')}.`);
 set(d,0,name);set(d,1,`MODULE ${String(i+1).padStart(2,'0')}     MOCKUP M${String(m).padStart(2,'0')}`);set(d,2,'KEY REQUIREMENTS');
 reqs.forEach((r,j)=>pair(shape(d,j+3),...r));pair(shape(d,6),`BUSINESS RULE  ${rule[0]}`,rule[1],11);
 set(d,7,'');
 const pic=d.es.find(e=>e.kind==='image');remove(d,pic);
 // Resize the reference screenshot frame to the Kinetix source aspect ratio.
 const frame=d.es.find(e=>e.kind==='shape' && e.position.left<100);p.resolve(frame.id).position={left:45,top:116,width:548,height:381};
 await picture(d,screen(m),{left:48,top:119,width:542,height:375},`Kinetix M${String(m).padStart(2,'0')} ${name} mockup`);
}
{
 const d=await clone(8,'Section 2.6.11 fixed AI policy schedule.');clear(d);heading(d,'Fixed AI Registry');
 text(d,'3 AGENTS',48,122,390,25,12,true,BLUE);
 [['AG-01','PRD Generation'],['AG-02','Semantic Match'],['AG-03','QA Evaluation']].forEach((r,i)=>text(d,`${r[0]}   ${r[1]}`,48,166+i*45,410,30,16,true));
 text(d,'Authorized people approve scope, contracts, acceptance and enforcement.',48,325,400,70,15,true);
 text(d,'Valid low-confidence results require the designated reviewer. Missing mandatory results keep the dependent action pending.',48,414,400,68,11,false,GRAY);
 text(d,'9 CAPABILITIES',505,122,407,25,12,true,BLUE);
 ['Scope Clarity','Budget Realism','Match Explanation','Proposal Scorer','Contract Draft','QA Gap Writer','Fraud Risk Scorer','Ticket Triage','Conversation Summarizer'].forEach((v,i)=>text(d,`CAP-${String(i+1).padStart(2,'0')}   ${v}`,505,162+i*35,407,29,13,i===6));
}
{
 const d=await clone(7,'FR-040, FR-064 and FR-082–084; rule R05.');
 replaceAll(d,['Earn-to-Bid Credits','Governed credit accounting','CREDIT EVENT','REQUIRED BEHAVIOR','Starting balance\n10 credits, once','First Freelancer activation\nA role switch or repeated activation cannot grant another starting balance.','Ordinary proposal\n1 credit','Reserve during checks, charge on first publication\nTop 5 priority proposals and edits are free.','Earned rewards\n+2 profile and +3 completion','Cap: 20 available + reserved\nVerified complete profile earns +2 once. A successful project earns +3. Owed refunds wait if the cap is full.','']);
 d.s.speakerNotes.text+='\nSuccessful completion requires every milestone accepted and fully paid, with no project hold. The completion count, project-linked certificate, competency update and +3 reward occur once. Partial settlement or cancellation does not qualify. Reward overflow is not accrued. Credits cannot be bought, converted to cash or expired.';
}
{
 const d=await clone(5,'FR-029, FR-032, FR-033 and FR-092–094; rule R11.');
 replaceAll(d,['Normal Payment Release','01','The milestone has confirmed simulated funding','02','QA has returned a valid result for the submission','03','The Client accepts, with a reasoned override if needed','04','No unresolved project hold blocks settlement','05','Commit within 60 seconds after the last gate','06','Retries keep the original deadline and cannot pay twice','']);
}
{
 const d=await clone(15,'FR-019, FR-051, FR-060 and FR-094–096; rule R12.');
 set(d,0,'Project Holds and Settlement');set(d,1,'MOCKUP M21');set(d,2,'CONTROLLED RESOLUTION');
 pair(shape(d,3),'FREEZE','A concern freezes all unsettled project escrow.');
 pair(shape(d,4),'REVIEW','Admin resolves every concern before unfreezing.');
 pair(shape(d,5),'FINAL ALLOCATION','Admin records the earned base and refund with reasons.');
 pair(shape(d,6),'R12','Final disposition is immutable. A later normal release cannot pay the same funds again.',11);set(d,7,'');
 const pic=d.es.find(e=>e.kind==='image');remove(d,pic);const frame=d.es.find(e=>e.kind==='shape'&&e.position.left<100);p.resolve(frame.id).position={left:45,top:116,width:548,height:381};
 await picture(d,screen(21),{left:48,top:119,width:542,height:375},'Kinetix M21 held-project review and settlement mockup');
 d.s.speakerNotes.text+='\nFor funded base M and earned base E within [0,M], fee f(x) is 8% rounded half-up to two decimals. Freelancer receives E−f(E), platform receives 2f(E), and Client refund is M+f(M)−E−f(E).';
}
{
 const d=await clone(26,'NFR-PER-01, NFR-SEC-01–02, NFR-USE-02 and NFR-REL-04.');
 replaceAll(d,['Non-Functional Targets','PERFORMANCE','≤ 1 s','p95 non-AI API. Primary pages ≤3 s at reference load.','SECURITY','RBAC','Zero unauthorized access. No unresolved High or Critical findings.','ACCESSIBILITY','AA','Applicable WCAG 2.2 AA, including keyboard alternatives.','RELIABILITY','≥99%','Seven-day evaluation, with at most one hour of announced maintenance excluded.','']);
 foot(d,'Planned acceptance targets. Reference load: 30 authenticated sessions and two concurrent AI jobs.');
}
{
 const d=await clone(26,'NFR-REL-09 and NFR-USE-01; rule R23 planned evaluation.');
 replaceAll(d,['Planned AI and Usability Evaluation','PRD COMPLETENESS','≥85%','At least 15 frozen briefs with a defined completeness rubric.','MATCHING','≥0.80','Mean recall@5 across ≥20 labeled briefs and 50 seeded profiles.','QA AGREEMENT','≥85%','Original QA verdict agreement on ≥30 multi-category submissions.','USABILITY','SUS ≥68','Planned sample: 10 Freelancers and 5 Clients. At least 12/15 complete the main task flow.','']);
 foot(d,'Evaluation is planned. Report failures, overrides, denominators and zero-match cases separately.');
}
{
 const d=await clone(27,'Section 2.8 external interfaces and section 2.3 constraints.');
 replaceAll(d,['Interfaces and Constraints','Software','Model/embedding service, Stripe test mode, email and private storage','Hardware','Ordinary browser, keyboard or touch and a file picker','Communication','HTTPS and authorized project real-time messages','Constraints','English web MVP, individual Freelancers, mock identity and simulated PKR','']);
 foot(d,'Native applications and real-money settlement are outside the MVP.');
}
{
 const d=await clone(28,'Chapter 2 summary and scope.');
 replaceAll(d,['Summary','Approved scope, eligible talent and mutual contracts','Versioned QA, explicit acceptance and governed payments','133 functional requirements across 10 modules','31 quality and 12 interface requirements','Questions?','']);
}

// Remove the original content slides. Retain their actual masters and layouts.
for(const id of originalIds)p.delete(id);
for(const owner of [...p.masters.items,...p.layouts.items])for(const s of owner.shapes.items){
 if(String(s.text).includes('Relay'))s.text.replace('Relay','Kinetix');
}
for(let i=0;i<made.length;i++){
 const d=made[i];
 // PowerPoint can regenerate an emptied source slide-number field, so remove its shape.
 for(const e of d.es)if(e.kind==='textbox'&&e.position.top>500&&e.position.left>800)remove(d,e);
 if(i>0)text(d,String(i+1),855,507,57,19,10,false,GRAY).text.alignment='right';
}
const out=BUILD+'/candidate-v2.pptx';
await (await PresentationFile.exportPptx(p)).save(out);
await fs.writeFile(BUILD+'/deck-content.ndjson',(await p.inspect({select:'$.slides[*]',include:['id','index','elements.kind','elements.text','elements.position','notes.text']})).ndjson);
await fs.writeFile(BUILD+'/manifest.json',JSON.stringify({slideCount:made.length,sourceTemplate:SOURCE,srs:ROOT+'/output/docx/Kinetix_SRS_v1.0.docx',font:'Montserrat',slideSizeEmu:'9144000,5143500',sourceLayouts:made.map(d=>d.source)},null,2));
console.log(`Wrote ${made.length} Kinetix slides: ${out}`);
