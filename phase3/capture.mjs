import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {chromium}=require('/home/hamzah/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const dir=import.meta.dirname,root=path.dirname(dir);
const model=JSON.parse(await fs.readFile(path.join(dir,'screen_model.json'),'utf8'));
const out=path.join(dir,'screens');await fs.mkdir(out,{recursive:true});
const base=pathToFileURL(path.join(root,'Kinetix_Phase_3_Mockups.html'));
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const errors=[],results=[],seenFields=new Set(),layouts=[],interactions=[];
async function context(width,scale=1){
 const ctx=await browser.newContext({viewport:{width,height:1000},deviceScaleFactor:scale,locale:'en-GB',reducedMotion:'reduce'});
 // The render artifact is entirely local. Outside-network requests are never needed.
 await ctx.route('**/*',route=>{const protocol=new URL(route.request().url()).protocol;return ['file:','data:','about:'].includes(protocol)?route.continue():route.abort();});
 return ctx;
}
async function load(page,id,state,width=1440){const url=new URL(base);url.searchParams.set('screen',id);url.searchParams.set('state',state);url.searchParams.set('capture','1');await page.setViewportSize({width,height:1000});await page.goto(url.href);await page.waitForFunction(([s,v])=>window.__mockup?.screen===s&&window.__mockup?.state===v,[id,state],{timeout:8000});await page.evaluate(()=>document.fonts.ready);}
const jobs=[];
for(const s of model.screens){jobs.push({id:s.id,state:s.default,width:1440,scale:1.5,file:`${s.id}_desktop.png`},{id:s.id,state:s.default,width:390,scale:2,file:`${s.id}_mobile.png`},{id:s.id,state:s.variant,width:1440,scale:1.5,file:`${s.id}_variant.png`});}
let next=0;
async function worker(){
 const ctx=await context(1440,1.5);let page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
 while(next<jobs.length){const job=jobs[next++];try{if(job.scale===2){await page.close();await ctx.close();const mobile=await context(390,2);const mp=await mobile.newPage();mp.on('pageerror',e=>errors.push(e.message));await load(mp,job.id,job.state,390);await mp.screenshot({path:path.join(out,job.file)});results.push({...job,ok:true});await mobile.close();return worker();}await load(page,job.id,job.state,job.width);await page.screenshot({path:path.join(out,job.file)});results.push({...job,ok:true});}catch(e){errors.push(`${job.id}/${job.state}: ${e.message}`);results.push({...job,ok:false});}}
 await ctx.close();
}
// Three independent local pages render the fixed fixture set. No live project state is shared.
await Promise.all([worker(),worker(),worker()]);
const ctx=await context(1440);const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));
for(const s of model.screens){
 for(const st of Object.keys(s.states)){
  try{await load(p,s.id,st);const fields=await p.locator('[data-field]').evaluateAll(els=>els.map(e=>e.dataset.field));fields.forEach(x=>seenFields.add(x));const bad=await p.locator('body').innerText();if(/undefined|NaN|\[object Object\]/.test(bad))errors.push(`${s.id}/${st}: invalid displayed value`);}catch(e){errors.push(`${s.id}/${st}: ${e.message}`);}
 }
 for(const width of model.responsive_widths){
  await load(p,s.id,s.default,width);
  const data=await p.evaluate(()=>({width:innerWidth,documentWidth:document.documentElement.scrollWidth,panels:[...document.querySelectorAll('main .panel,main .pagehead,main .toolbar,main h1')].filter(e=>{const r=e.getBoundingClientRect();return r.left<0||r.right>innerWidth+2;}).map(e=>({type:e.tagName,text:e.textContent.trim().slice(0,55),left:Math.round(e.getBoundingClientRect().left),right:Math.round(e.getBoundingClientRect().right)}))}));
  layouts.push({screen:s.id,...data});
 }
}
function check(condition,label){interactions.push({label,pass:!!condition});if(!condition)errors.push('Interaction: '+label);}
async function action(name){await p.locator(`[data-action="${name}"]`).first().click();}
await load(p,'M01','register');check(!(await p.locator('.radios').innerText()).includes('Admin'),'Public role choices omit Admin');
await load(p,'M12','review');await action('ack-contract');check((await p.locator('body').innerText()).includes('Workspace stays closed'),'Unchecked contract acknowledgment does not open workspace');await p.locator('#M12-F02').check();await action('ack-contract');await action('dialog-confirm');check(await p.locator('body').getAttribute('data-state')==='awaiting-other','Client acknowledgment alone waits for Freelancer');
await load(p,'M12','freelancer');await p.locator('#M12-F02').check();await action('ack-contract');await action('dialog-confirm');check(await p.locator('body').getAttribute('data-state')==='locked','Selected Freelancer can complete the same-version acknowledgment');
await load(p,'M14','pending');check(await p.locator('[data-action="noop"]').first().isDisabled(),'Missing QA output cannot be accepted');
await load(p,'M14','override');await p.locator('#M14-F04').fill('');await action('confirm-override');check(!(await p.locator('#dialog').isVisible()),'Override needs a reason and confirmation');await p.locator('#M14-F04').fill('Accept the reviewed known limitation.');await p.locator('#M14-F05').check();await action('confirm-override');await action('dialog-confirm');check(await p.locator('body').getAttribute('data-state')==='accepted','Override records Approved rather than Paid');
await load(p,'M14','accepted-held');check((await p.locator('body').innerText()).includes('whole-project escrow is still held'),'Client acceptance does not clear a project hold');
await load(p,'M10','credit-cost');await action('submit-proposal');await action('dialog-confirm');check((await p.locator('body').innerText()).includes('1 · reserved until publication'),'One-credit origin survives pending proposal state');check((await p.locator('body').innerText()).includes('not visible to the Client'),'Pending proposals remain invisible');
await load(p,'M20','unavailable');check(await p.locator('[data-action="admin-review"]').isDisabled(),'Admin cannot publish a missing required score');check(await p.locator('.rolebtn').count()===0,'Admin has no marketplace role switcher');
await load(p,'M21','settlement');check((await p.locator('[data-amount="net"]').innerText()).includes('3,680'),'Partial settlement net is Rs 3,680');check((await p.locator('[data-amount="refund"]').innerText()).includes('6,480'),'Partial settlement refund is Rs 6,480');check((await p.locator('[data-amount="fees"]').innerText()).includes('640'),'Partial settlement fees are Rs 640');await p.locator('#M21-F02').selectOption('Full refund');check((await p.locator('[data-amount="refund"]').innerText()).includes('10,800'),'Full refund returns original funding');
await load(p,'M21','settled-held');check(await p.locator('[data-action="unfreeze"]').isDisabled(),'Another open concern prevents unfreeze');await load(p,'M21','ready-unfreeze');check(await p.locator('[data-action="unfreeze"]').isEnabled(),'Explicit unfreeze becomes available after all concerns resolve');
await load(p,'M22','budget-hold');check((await p.locator('body').innerText()).includes('Required-check workflows remain pending'),'Token ceiling never bypasses mandatory checks');
await load(p,'M04','overview');await p.locator('.navitem[data-go="M13"]').click();check(await p.locator('body').getAttribute('data-party')==='Client','Client navigation preserves the project party');check(await p.locator('[data-action="start-task"]').count()===0,'Client task view does not offer Freelancer start-work control');
await load(p,'M11','freelancer');check(!(await p.locator('#main').innerText()).includes('Haris Malik'),'Freelancer cannot see other applicants in own offer view');check(await p.locator('[data-action="select-proposal"]').count()===0,'Freelancer cannot select itself for contract award');
// Regression scenarios identified by the independent finish review.
await fs.mkdir(path.join(dir,'qa'),{recursive:true});
await load(p,'M14','passed');await action('accept-delivery');await action('dialog-confirm');
check((await p.locator('#main').innerText()).includes('Pass · 92 / 100'),'Ordinary acceptance preserves original Pass 92');
check((await p.locator('#main').innerText()).includes('Ordinary Client acceptance'),'Ordinary acceptance retains its actual basis');
await p.screenshot({path:path.join(dir,'qa','QA_Accepted_Pass.png')});
await p.evaluate(()=>go('M14','accepted-held'));
check((await p.locator('#main').innerText()).includes('Pass · 92 / 100')&&(await p.locator('#main').innerText()).includes('Ordinary Client acceptance'),'Held ordinary acceptance preserves QA and basis');
await load(p,'M14','low-confidence');await p.locator('[data-state="override"][data-action="state"]').first().click();
check((await p.locator('#main').innerText()).includes('Confidence 0.71'),'Entering override retains low-confidence result');
await p.locator('#M14-F04').fill('Reviewed all criteria and accepted despite uncertainty.');await p.locator('#M14-F05').check();await action('confirm-override');await action('dialog-confirm');
check((await p.locator('#main').innerText()).includes('Pass · 92 / 100')&&(await p.locator('#main').innerText()).includes('0.71'),'Uncertain-result override preserves original Pass 92 and confidence');
check((await p.locator('#main').innerText()).includes('Reviewed all criteria and accepted despite uncertainty.'),'QA override preserves its entered reason');
await p.screenshot({path:path.join(dir,'qa','QA_Accepted_LowConfidence.png')});
await p.evaluate(()=>go('M14','accepted-held'));
check((await p.locator('#main').innerText()).includes('Pass · 92 / 100')&&(await p.locator('#main').innerText()).includes('0.71')&&(await p.locator('#main').innerText()).includes('Reasoned Client QA override'),'Held override preserves original result and basis');
await load(p,'M21','settled-held');
check(await p.locator('#M21-F02').isDisabled()&&await p.locator('#M21-F03').isDisabled()&&await p.locator('#M21-F04').isDisabled()&&await p.locator('#M21-F05').isDisabled(),'Recorded financial disposition controls are locked');
await p.locator('#M21-F02').evaluate(e=>{e.value='Full refund';e.dispatchEvent(new Event('change',{bubbles:true}));});
check((await p.locator('[data-amount="net"]').innerText()).includes('3,680')&&(await p.locator('[data-amount="refund"]').innerText()).includes('6,480')&&(await p.locator('[data-amount="fees"]').innerText()).includes('640'),'Recorded allocation ignores attempted preview recalculation');
check((await p.locator('#M21-F04').inputValue()).includes('Rs 4,000'),'Recorded settlement reason remains intact');
await load(p,'M05','credits');const cr=await p.locator('h2').filter({hasText:'Recent credit events'}).boundingBox();check(cr&&cr.y<650,'Credit variant exposes event history in first desktop viewport');
await load(p,'M02','freelancer');await action('role-switch');await action('dialog-confirm');check((await p.locator('#main').innerText()).includes('Activate your Client role')&&await p.locator('#M02-F01').inputValue()==='Sana Iqbal','Freelancer activates own Client profile without changing identity');
await load(p,'M22','registry');check((await p.locator('#main').innerText()).includes('Formal milestone submission'),'AI registry exposes trigger and output metadata');
await ctx.close();await browser.close();
const missingFields=model.screens.flatMap(s=>s.fields).map(f=>f.id).filter(id=>!seenFields.has(id));
const report={date:'26 October 2026',scope:'Local UI artifact checks only; not implemented-system ACL, integration, NFR or empirical usability testing.',captures:results.length,successfulCaptures:results.filter(x=>x.ok).length,distinctScreens:model.screens.length,stateRenders:Object.values(model.screens).reduce((n,s)=>n+Object.keys(s.states).length,0),responsiveChecks:layouts.length,uncontainedHorizontalOverflow:layouts.filter(x=>x.documentWidth>x.width+1||x.panels.length),fieldCount:model.screens.reduce((n,s)=>n+s.fields.length,0),missingFields,interactionChecks:interactions,errors:[...new Set(errors)],layouts};
await fs.writeFile(path.join(dir,'Browser_Verification.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({captures:report.captures,successful:report.successfulCaptures,states:report.stateRenders,responsiveChecks:report.responsiveChecks,overflow:report.uncontainedHorizontalOverflow,missingFields,interactions:interactions.length,errors:report.errors},null,2));
if(report.errors.length||report.uncontainedHorizontalOverflow.length||missingFields.length)process.exitCode=1;
