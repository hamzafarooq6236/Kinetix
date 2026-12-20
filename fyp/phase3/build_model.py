"""Phase 3 screen/field/state model. All example records are synthetic."""
from pathlib import Path
import json

HERE=Path(__file__).resolve().parent
ROOT=HERE.parent
U=json.loads((ROOT/'phase2/use_case_model.json').read_text())
S=[]
def screen(n,title,role,default,variant,states,action,annotations,fields):
    id=f'M{n:02d}'
    fs=[]
    for i,row in enumerate(fields,1):
        label,kind,required,validation=row
        fs.append(dict(id=f'{id}-F{i:02d}',label=label,type=kind,required=required,validation=validation))
    cases=[u['id'] for u in U['use_cases'] if id in u['screens']]
    expanded=set(cases)
    while True:
        more={r['target'] for r in U['relationships'] if r['source'] in expanded and r['kind']=='include'}
        if more<=expanded:break
        expanded|=more
    rules=sorted({r for u in U['use_cases'] if u['id'] in expanded for r in u['rules']})
    source=[r['source'] for r in U['source_coverage'] if set(r['use_cases'])&expanded]
    S.append(dict(id=id,title=title,role=role,default=default,variant=variant,states=states,primary_action=action,annotations=[dict(id=i,text=t) for i,t in enumerate(annotations,1)],fields=fs,use_cases=cases,expanded_use_cases=sorted(expanded),rules=rules,source_features=source))

screen(1,'Account access','Visitor / Account Holder','register','invalid',
 {'sign-in':'Sign in','register':'Public registration','confirmation':'Email confirmation','recovery':'Password recovery','invalid':'Inline validation / invalid credentials','expired':'Expired confirmation link'},'Sign in / create marketplace account',[
 'Public registration offers Client or Freelancer only. Admin access uses the same sign-in entry after private provisioning.',
 'Labeled email/password inputs support paste, keyboard focus and a visible password control; missing input stays beside its field.',
 'Email confirmation and recovery are separate flows with single-use expiry and neutral recovery responses.',
 'The role choice does not skip profile, email or mock-identity gates for marketplace actions.'
 ], [('Email address','Email',True,'Normalized unique email at registration; neutral recovery response.'),('Password','Password',True,'15-128 characters; reject compromised values at the service boundary.'),('Starting role','Choice',True,'Client or Freelancer only; no Admin option.'),('Display name','Text',True,'Required for registration; saved to the shared profile.')])
screen(2,'Role profiles and mock identity','Client / Freelancer','profile','activate',
 {'profile':'Client profile and shared identity','activate':'Activate Freelancer role','activate-client':'Activate Client role','freelancer':'Freelancer profile','pending':'Mock verification pending','incomplete':'Second-role fields incomplete'},'Save profile / activate second role',[
 'Identity and email belong to one account; role-specific profiles and activation are separate.',
 'An incomplete second role remains inactive. Activation is self-service after its required profile is complete.',
 'Mock identity collects a declaration and synthetic reference, never a CNIC image, real ID or biometric.',
 'Approval is an Admin decision. One-time credit grants are automatic/idempotent, not editable profile values.'
 ], [('Display name','Text',True,'Own shared profile only.'),('Contact email','Read-only',True,'Confirmation status cannot be self-awarded.'),('Timezone','Choice',True,'Default Asia/Karachi; dates are labeled PKT.'),('Skills','Text',True,'Required for Freelancer activation; normalized skill terms.'),('Availability','Choice',True,'Available, Limited or Unavailable.'),('Minimum project budget (PKR)','Money',False,'Nonnegative decimal; affects eligibility.'),('Synthetic verification reference','Text',True,'Synthetic reference and declaration only.'),('Mock identity declaration','Checkbox',True,'Required before request; no real identity document upload.'),('Freelancer headline','Text',True,'Required for Freelancer profile completion.'),('Freelancer description','Long text',True,'Required role description.'),('Supported work category','Choice',True,'At least one supported category for Freelancer activation.'),('Client classification','Choice',True,'Individual or Organization.'),('Organization name','Text',False,'Optional for an Organization Client.'),('Portfolio reference','Text',False,'Optional; raw private credentials are separate.')])
screen(3,'Reputation Passport and competence','Freelancer / permitted Client summary','passport','evidence',
 {'passport':'Owner Passport','evidence':'Submit certificate evidence','client-summary':'Permitted Client summary','pending':'Evidence pending review','completion':'Completed-project certificate'},'Submit competence evidence / view completion certificate',[
 'The owner sees the evidence history; Clients receive permitted verified metadata without raw private uploads.',
 'Synthetic example: three qualifying completions, 59 competency points and Silver tier; score provenance is visible.',
 'Optional uploaded certificates require Admin approval. There is no built-in test-taking engine or invented issuer grade.',
 'A project-linked certificate, verified completion and credit reward require all milestones accepted/paid and no hold.'
 ], [('Skill or credential title','Text',True,'Identify the competence evidence.'),('Issuer','Text',True,'Record the supplied issuer; do not invent test scores.'),('Issue date','Date',True,'Valid date not after expiry.'),('Expiry date','Date',False,'Optional; expired evidence loses its separate contribution.'),('Evidence file','File',True,'PDF/PNG/JPEG, at most 10 MB; private raw file.'),('Credential reference','Text',False,'Optional issuer/reference information.'),('Relevant skills','Text',True,'Identify the skills supported by the evidence.'),('Issuer assessment score','Text',False,'Only if explicitly evidenced by the external issuer; otherwise Not Assessed.')])
screen(4,'Client dashboard','Client','overview','notifications',
 {'overview':'Projects and next decisions','notifications':'In-app notifications','empty':'No projects yet','loading':'Loading project data','error':'Project data unavailable'},'Create a project / open next decision',[
 'The role dashboard shows only the Client account\'s permitted projects and financial view.',
 'Progress and health are distinct. A held project overrides its normal health label.',
 'Next decisions lead to PRD, contract, QA or funding screens without granting Freelancer submission authority.',
 'PDF/CSV export uses the same permissions; in-app and email delivery are shown separately.'
 ], [('Project status filter','Choice',False,'Filter the Client\'s own projects.'),('Report format','Choice',True,'PDF or CSV; at most 5,000 permitted rows.'),('Notification state','Read-only',False,'Unread/read state belongs to the current account.')])
screen(5,'Freelancer dashboard','Freelancer','overview','credits',
 {'overview':'Work, proposals and earnings','credits':'Earn-to-Bid history','empty':'No active work','loading':'Loading role data','error':'Role data unavailable'},'Open funded work / browse matched opportunities',[
 'Work and earnings are role/ownership scoped. Held or funded money is not counted as settled income.',
 'Available credits and reserved credits are displayed separately; initial 10, cost 1, completion +3 and one-time profile +2 remain fixed.',
 'Synthetic completion/QA metrics are examples, not completed evaluation results.',
 'Credit history identifies free priority invites, pending reservations and qualifying refunds; credits cannot be purchased.'
 ], [('Work status filter','Choice',False,'Own hired projects only.'),('Report format','Choice',True,'Own permitted PDF/CSV data.'),('Credit history type','Choice',False,'Charges, reservations, rewards and refunds are distinct.')])
screen(6,'Matched Opportunities','Freelancer','feed','empty',
 {'feed':'Eligible personalized feed','empty':'No eligible matches','loading':'Matching in progress','unavailable':'Matching service unavailable','ineligible':'Verification/profile gate'},'Open an eligible matched project',[
 'This is a personalized eligible feed, not an unrestricted public project board.',
 'Priority Top-5 invitations explicitly cost zero; other eligible first proposals use one credit.',
 'Self-owned projects and inactive/unverified/ineligible profiles are excluded by account-level checks.',
 'Empty and unavailable results stay honest; no ineligible profiles or projects are inserted to fill a list.'
 ], [('Search matched projects','Search',False,'Search only the existing eligible feed.'),('Work category','Choice',False,'Filter eligible items; does not expand visibility.'),('Invitation filter','Choice',False,'All eligible or priority invitations only.')])
screen(7,'ScopeScribe guided brief','Client','brief','milestones',
 {'brief':'Guided brief editor','milestones':'Milestone and acceptance details','missing':'Required-field validation','generating':'PRD generation queued','unavailable':'Generation unavailable / retry'},'Save draft / generate reviewable PRD',[
 'A private draft can be saved incomplete; generation never treats invented values as confirmed requirements.',
 'Budgets use PKR, dates show PKT, and project milestones share one hired Freelancer.',
 'Deliverables, measurable acceptance criteria and a visible revision allowance belong to the scope.',
 'Generation can queue/fail without losing the brief. A generated PRD still needs Client approval and screening.'
 ], [('Project title','Text',True,'Required core PRD item.'),('Work category','Choice',True,'Supported work category.'),('Problem and goals','Long text',True,'Required; actual Client input.'),('Project budget (PKR)','Money',True,'Positive base budget; milestone bases must sum to it.'),('Delivery deadline (PKT)','Date',True,'Milestone dates fit this deadline.'),('Target users','Text',True,'Required core PRD item.'),('Deliverables','Long text',True,'Named outputs; no open-ended invented scope.'),('Constraints and exclusions','Long text',True,'Explicit None is allowed when confirmed.'),('Required skills','Text',True,'Normalized required skill terms.'),('Revisions per milestone','Integer',True,'Initial visible default 2; mutually agreed later.'),('Milestone title','Text',True,'Named milestone deliverable.'),('Milestone base (PKR)','Money',True,'All milestone bases sum to project budget.'),('Milestone date (PKT)','Date',True,'Within project deadline.'),('Milestone acceptance criteria','Long text',True,'Observable mandatory pass conditions.'),('Explicit exclusions','Long text',True,'Confirmed None is permitted; do not invent exclusions.'),('Overall success criteria','Long text',True,'Required core PRD item.'),('Technical preferences','Text',False,'Optional checklist item 15.'),('Reference assets','Text',False,'Optional checklist item 16.'),('Dependencies','Text',False,'Optional checklist item 17.'),('Risks and assumptions','Text',False,'Optional checklist item 18.'),('Communication preferences','Text',False,'Optional checklist item 19.'),('Preferred start window','Text',False,'Optional checklist item 20.')])
screen(8,'PRD review and approval','Client','review','pending',
 {'review':'Ready for Client review','pending':'Posting checks pending / not published','approved':'Approved and checks cleared','incomplete':'Core/checklist gate failed','unavailable':'Required screening unavailable'},'Approve version and submit posting checks',[
 'The gate needs all 14 core fields, at least 16/20 structured checklist items, explicit Client approval and successful posting screening.',
 'Clarity, budget realism and scope-creep are separately labeled advice/indicators; they do not replace the checklist gate.',
 'The Client reviews the exact PRD version. Later locked changes use a mutually approved amendment.',
 'Pending/held/unavailable screening prevents publication and matching; retries preserve the draft.'
 ], [('PRD version','Read-only',True,'The exact version is retained with approval.'),('Checklist coverage','Read-only',True,'All 14 core; at least 16 of 20 total.'),('Client approval acknowledgment','Checkbox',True,'Explicit review/approval of the shown version.'),('Posting screening status','Read-only',True,'No missing-output or pending-screening bypass.')])
screen(9,'Ranked talent and explanations','Client','matches','low-confidence',
 {'matches':'Stored eligible ranking','low-confidence':'Shortlist human confirmation','empty':'No eligible candidates','unavailable':'Matching unavailable / retry'},'Review candidate / confirm shortlist or invite',[
 'A stored ranking is tied to the approved PRD/configuration version; refresh is not continuous live reranking.',
 'Up to five eligible candidates receive priority invitations. Low-confidence shortlists require Client confirmation first.',
 'A match explanation shows relevant public evidence and score factors, not private risk/contact data.',
 'Shortlist/reject/invite feedback is recorded without automatically retraining or awarding a contract.'
 ], [('Candidate filter','Choice',False,'Only stored eligible candidates.'),('Candidate decision','Choice',True,'Shortlist, reject or invite; no contract award here.'),('Shortlist confirmation','Checkbox',True,'Required when the returned shortlist is below threshold.')])
screen(10,'Project details and proposal','Freelancer','invited','unavailable',
 {'invited':'Priority invitation, zero credits','credit-cost':'Wider eligible application, one credit','pending':'Pending checks and scoring','unavailable':'Required scoring unavailable','submitted':'Published proposal','withdrawn':'Withdrawn application','invalid':'Required proposal field missing'},'Submit version for required checks',[
 'Proposal access checks the active verified profile, current project eligibility and account-level self-application ban.',
 'The invitation origin shows zero or one-credit cost before submission; edits do not charge again.',
 'Required scam/spam screening and proposal scoring finish before visibility. Missing output stays pending without manual-score bypass.',
 'Withdrawal is separate from submission, preserves history, and does not run a new score or refund a published voluntary withdrawal.'
 ], [('Proposed approach','Long text',True,'Relevant approach against the approved PRD.'),('Proposed base amount (PKR)','Money',True,'Positive amount; both 8% fee effects are disclosed.'),('Delivery date (PKT)','Date',True,'Valid date consistent with offered terms.'),('Relevant evidence links','Text',False,'Permitted portfolio/evidence references.'),('Revision allowance','Integer',True,'Visible offered count; initial example 2.'),('Proposal visibility','Read-only',True,'Only after valid required checks/scoring.')])
screen(11,'Proposal review and negotiation','Client / own applicant','proposals','counteroffer',
 {'proposals':'Client proposal list','counteroffer':'Versioned counter-offer','freelancer':'Own counter-offer review','pending-update':'Previous valid version / edit pending'},'Review offer / select one proposal for draft contract',[
 'Only screened/scored published proposals appear to the owning Client; viewing uses stored scores.',
 'Filters distinguish proposal score, price, delivery, verification and status.',
 'A counter-offer versions amount/date/revisions/clarification. It is not yet an effective contract.',
 'Only one pending selected contract is allowed; one Freelancer covers the whole project.'
 ], [('Proposal sort','Choice',False,'Stored score, amount, date, verification or status.'),('Counter-offer base (PKR)','Money',True,'Positive agreed base; versioned offer.'),('Counter-offer date (PKT)','Date',True,'Within mutually proposed terms.'),('Revision allowance','Integer',True,'Explicit versioned term.'),('Deliverable clarification','Long text',False,'Material PRD changes require Client reapproval.')])
screen(12,'Contract and amendment review','Both project parties','review','amendment',
 {'review':'Initial version review','awaiting-other':'One acknowledgment only','freelancer':'Selected Freelancer acknowledgment','locked':'Both acknowledged same version','amendment':'Proposed amendment / old version effective','held-amendment':'Held funds prevent activation'},'Acknowledge exact version / propose amendment',[
 'Both parties must acknowledge the identical version before it locks and opens the workspace.',
 'Changing a draft invalidates acknowledgments for the new version; one acknowledgment is insufficient.',
 'Either party can propose an amendment. Current terms remain effective until mutual approval.',
 'Accepted/paid history is immutable; extra work needs funding, and held funds cannot be altered through an amendment.'
 ], [('Contract version','Read-only',True,'Same version for both acknowledgments.'),('Review acknowledgment','Checkbox',True,'Explicit party acknowledgment; never impersonate the other party.'),('Amendment reason','Long text',True,'Explain changed unaccepted scope/terms.'),('Revised milestone base (PKR)','Money',True,'Only eligible unaccepted work; preserve paid amounts.'),('Amendment acknowledgment','Checkbox',True,'Both parties on the same new version.')])
screen(13,'Workspace and task board','Client / hired Freelancer','board','unfunded',
 {'board':'Contracted workspace','unfunded':'Funding gate blocks work start','add-task':'Create/edit task description','client':'Client task management'},'Create task / start funded work / submit work',[
 'Both project parties may create/edit task descriptions; task edits do not change contractual criteria, amount or dates.',
 'Only the hired Freelancer starts work or formally submits delivery, with milestone funding required first.',
 'Six task states remain distinct from milestone states. QA can evaluate submitted tasks before payment-dependent completion.',
 'Versioned PRD/contract context and activity are visible; progress uses milestone value, QA and Client acceptance.'
 ], [('Milestone filter','Choice',True,'Tasks belong to an effective milestone.'),('Task title','Text',True,'Create/edit description only.'),('Task description','Long text',False,'Cannot silently amend contractual terms.'),('Task state','Read-only / action',True,'Role/state gates control transitions.')])
screen(14,'Delivery, QA and acceptance','Client / hired Freelancer','failed','override',
 {'failed':'Client review of returned failed QA','override':'Reasoned Client QA override','pending':'QA output unavailable / pending','passed':'Returned pass / explicit Client acceptance','low-confidence':'Returned pass with uncertain QA','freelancer':'Freelancer upload/submission','accepted':'Approved, payment eligibility rechecked','accepted-held':'Accepted but escrow remains held','revision':'Revision requested'},'Submit delivery / accept or request revision',[
 'The original returned QA score, verdict, confidence and criteria gaps are retained against the submitted version.',
 'Failed or low-confidence QA can be accepted only with an explicit Client override and reason; missing QA cannot be overridden.',
 'Acceptance records Approved, not Paid. Funding and project-wide holds independently gate release.',
 'Freelancer uploads follow file/storage limits. Allowed revisions preserve prior reports; extra scope uses an amendment.'
 ], [('Delivery files','File',True,'Allowed project formats; 50 MB/file, 20 files/submission, 500 MB/project.'),('Submission notes','Long text',False,'Refer to agreed acceptance evidence.'),('QA verdict and confidence','Read-only',True,'Preserve original result and version.'),('Client override reason','Long text',True,'Required only for failed/uncertain QA acceptance.'),('Override confirmation','Checkbox',True,'Acknowledge known result; cannot bypass funding/hold.'),('Revision reason','Long text',True,'Identify unmet agreed criteria and allowed round.')])
screen(15,'Milestone escrow and payments','Client / Freelancer as permitted','funding','held',
 {'funding':'Client funding preview','funded':'Verified simulated funding','held':'Project-wide escrow hold','freelancer':'Freelancer financial view','failed':'Test funding failed / retry'},'Confirm simulated funding / raise project concern',[
 'Separate milestone allocations show base, funding, held, paid and refunded values in PKR.',
 'For Rs 10,000 base: Client funds 10,800, Freelancer receives 9,200, platform fees total 1,600.',
 'A valid deduplicated test-provider confirmation funds work; a failed/canceled callback does not.',
 'Either project party can raise a reasoned concern. All unsettled project escrow freezes; normal approval cannot unfreeze it.'
 ], [('Milestone allocation','Choice',True,'Fund the selected effective milestone only.'),('Agreed base (PKR)','Read-only',True,'Both 8% fees use this base.'),('Funding confirmation','Checkbox',True,'Explicit simulated total/fee acknowledgment.'),('Concern reason','Long text',True,'Required for project-wide hold request.'),('Financial history','Read-only',True,'Own/party-permitted invoices and states only.')])
screen(16,'Project chat and summaries','Both project parties','summary-review','pinned',
 {'summary-review':'Below-threshold summary review','pinned':'Party-approved summary','rejected':'Unpinned rejected summary','summary-unavailable':'Summary unavailable, chat usable'},'Send a message / review uncertain summary',[
 'Chat, mentions, original messages and file references remain inside the authorized project thread.',
 'A summary trigger counts 50 new human messages, excluding generated/system entries.',
 'One party reviews a low-confidence summary before pinning. High-confidence results may pin automatically.',
 'Summary decisions preserve original chat and cannot create tasks, change terms, translate messages or release money.'
 ], [('Message','Long text',True,'Nonempty human message; authenticated project thread.'),('File reference','Text',False,'Only permitted project file references.'),('Summary confidence','Read-only',True,'Operational heuristic, not proof of correctness.'),('Summary decision','Choice',True,'Approve/pin or reject; project parties only.')])
screen(17,'Support ticket and responses','Marketplace user / Admin','ticket','admin',
 {'ticket':'Owner ticket history','new':'New support request','admin':'Admin triage and response','untriaged':'AI triage unavailable','reopen':'Reopen within seven days'},'Send reply / create ticket / record Admin resolution',[
 'Users see their own ticket history; Admin handles category, priority, response and state.',
 'Unavailable triage leaves an untriaged visible ticket. Admin can correct returned suggestions with a reason.',
 'Reopen within seven days; later requests become linked follow-ups. The 24-hour unanswered flag is not a staffed SLA.',
 'A payment concern uses its explicit action and project hold flow; ticket text alone does not move funds.'
 ], [('Ticket subject','Text',True,'Account, technical or payment request.'),('Category','Choice',True,'Account, technical, payment or policy feedback.'),('Description or reply','Long text',True,'Relevant permitted context; no secrets.'),('Admin priority','Choice',True,'Admin only; correction needs a reason.'),('Admin decision reason','Long text',True,'For corrected priority/resolution.')])
screen(18,'Feedback and policy suggestions','Marketplace user / Admin','feedback','voted',
 {'feedback':'Suggestion list','voted':'One account vote already recorded','suggestion':'Create suggestion','admin':'Admin moderation and status'},'Submit suggestion / vote once per account',[
 'Feature and policy suggestions have visible Submitted/Under Review/Accepted/Rejected status.',
 'One account gets one vote, even when it holds both marketplace roles.',
 'Issue reporting routes to support rather than becoming a public dispute forum.',
 'Admin moderation records a reason; no extra AI moderation function is added.'
 ], [('Suggestion title','Text',True,'Feature or policy suggestion.'),('Suggestion details','Long text',True,'Describe the proposed improvement.'),('Suggestion type','Choice',True,'Feature or policy; issues use support.'),('Moderation reason','Long text',True,'Admin only for hide/restore/status decision.')])
screen(19,'Platform and AI operations','Admin','overview','budget-warning',
 {'overview':'Synthetic operational dashboard','budget-warning':'80% monthly token warning','loading':'Metrics loading','error':'Metrics unavailable'},'Open review queue / inspect permitted report',[
 'Admin metrics separate funding/held/recognized fees and never call deposits revenue.',
 'Technical schema-valid completion and human agreement use separate labels and denominators.',
 'Human agreement remains Not evaluated; all visible operational numbers are synthetic examples.',
 'Usage, confidence, interventions, fraud, QA and held-fund queues lead to purpose-authorized review.'
 ], [('Reporting period','Choice',True,'Label the period and denominators.'),('Report format','Choice',True,'Authorized PDF/CSV, at most 5,000 rows.'),('AI budget usage','Read-only',True,'Warn at 80%; hold new external calls at 100%.')])
screen(20,'Verification and moderation queue','Admin','identity','unavailable',
 {'identity':'Mock declaration/reference review','evidence':'Private competence evidence','proposal':'Returned suspicious/uncertain result','unavailable':'Missing required score: publication blocked','account':'Reasoned account enforcement'},'Record a reasoned Admin review decision',[
 'Separate queues distinguish mock identity, private skill evidence, content screening and account enforcement.',
 'Returned suspicious/uncertain outputs can be reviewed with a reason, while mandatory fields still need correction.',
 'An unavailable required screen/score cannot be invented or bypassed by Admin approval.',
 'Account restriction is an explicit human decision; a CAP-07 score alone never enforces it.'
 ], [('Review queue','Choice',True,'Identity, evidence, submissions or account flags.'),('Synthetic verification reference','Read-only',True,'No real ID image/biometric collection.'),('Existing risk/score output','Read-only',True,'Returned provenance/confidence; absent output stays pending.'),('Admin review reason','Long text',True,'Required for approve/reject/enforcement decisions.')])
screen(21,'Held-project review and settlement','Admin','settlement','settled-held',
 {'settlement':'Final partial allocation preview','settled-held':'Allocation recorded; another concern remains','ready-unfreeze':'All holding concerns resolved','invalid':'Missing reason / invalid earned base'},'Confirm held-fund disposition / explicitly unfreeze',[
 'Admin first records a support/fraud/payment purpose before reading project PRD, contract, chat, files, QA or payments.',
 'Release, refund and partial settlement are alternative dispositions; paid history cannot be clawed back automatically.',
 'With M=10,000 and E=4,000: Freelancer net 3,680, Client refund 6,480, fees 640; total equals funded 10,800.',
 'All holding concerns must be resolved before explicit unfreeze. Partial settlement is not a successful-project award.'
 ], [('Review purpose','Choice',True,'Support, fraud or payment; access is logged.'),('Settlement outcome','Choice',True,'Full earned release, full refund or final partial settlement.'),('Earned base E (PKR)','Money',True,'0 <= E <= funded base M; no duplicate disposition.'),('Settlement reason','Long text',True,'Required and retained with outcome.'),('Allocation confirmation','Checkbox',True,'Acknowledge conserved amounts and final disposition.')])
screen(22,'AI registry, call history and audit','Admin','registry','budget-hold',
 {'registry':'Fixed 3 Agents / 9 Capabilities','call-history':'Versioned output/approval history','audit':'Purpose-based append-only audit inspection','budget-hold':'Token ceiling blocks new external AI calls','configuration':'Versioned configuration draft'},'Review configuration / save a future version',[
 'The registry contains exactly AG-01..03 and CAP-01..09, with threshold, trigger, human gate and usage metadata.',
 'Configuration edits apply to future jobs under an audited version; saved historical scores remain unchanged.',
 'At the 1,000,000-token monthly ceiling, required-check workflows stay pending while ordinary account/history/chat remain usable.',
 'AI input references, outputs, acknowledgments and authorized Admin reads/exports are audited without raw secrets or identity files.'
 ], [('Registry function','Choice',True,'Fixed 12 functions; cannot add a thirteenth.'),('Confidence threshold','Decimal',True,'0-1; human gates remain in force.'),('Monthly provider token budget','Integer',True,'Initial 1,000,000; audited configuration change.'),('Configuration reason','Long text',True,'Required; versioned future effect.'),('Audit purpose','Text',True,'Required operational purpose for authorized inspection/export.'),('Module','Read-only',True,'Selected function module.'),('Tier / identifier','Read-only',True,'Agent or Capability, using the fixed registry ID.'),('Trigger','Read-only',True,'Explicit event requesting the selected function.'),('Output type','Read-only',True,'Validated returned output type.'),('Human gate','Read-only',True,'Required acknowledgment or review; cannot bypass mandatory output.')])

critical=[('M08','pending'),('M10','unavailable'),('M12','amendment'),('M14','override'),('M15','held'),('M20','unavailable'),('M21','settled-held'),('M22','budget-hold')]
model=dict(project='Kinetix',phase=3,date='26 October 2026',screen_count=22,desktop=dict(width=1440,height=1000),mobile=dict(width=390,height=1000),responsive_widths=[320,390,768,1440],screens=S,critical_states=critical,synthetic_example=dict(client='Areeba Khan',freelancer='Sana Iqbal',admin='Nida Ahmed',project='Campus Society Event Portal',project_base_pkr=30000,milestone_base_pkr=10000,client_fee_pkr=800,freelancer_fee_pkr=800,client_funding_pkr=10800,freelancer_net_pkr=9200,platform_fees_pkr=1600,completed_projects=3,competency_points=59,badge='Silver',available_credits=11,reserved_credits=1))
(HERE/'screen_model.json').write_text(json.dumps(model,indent=2,ensure_ascii=False)+'\n')
print(f'{len(S)} screens, {sum(len(s["fields"]) for s in S)} specified fields, {sum(len(s["states"]) for s in S)} reviewable states.')
