/* Regression sweep. Screenshot and print files are written only when ATLAS_EVIDENCE is set. */
const fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const {chromium}=require('playwright-core')
const origin=new URL(process.env.ATLAS_URL||'http://127.0.0.1:7164/a-share-atlas/')
const out=process.env.ATLAS_EVIDENCE
const report={base:origin.href,widths:[],results:[],errors:[]}
const routes=['today','timeline','grid','eval','lib','subitems','method','oversold','lowfreq']
const widths=(process.env.ATLAS_WIDTHS||'1440,390,320,375,768,1024,1280,1920').split(',').map(Number)
const sizes={320:720,375:812,390:844,768:1024,1024:768,1280:800,1440:900,1920:1080}
const audit=process.env.ATLAS_AXE!=='0'
const viewCodes=['lib?id=MS-10-01','lib?id=MS-30-01','lowfreq?signal=B05','today?date=2007-03-07']
const checks=async p=>p.evaluate(async()=>{
 await document.fonts.ready
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 const page=document.documentElement,main=document.querySelector('#main')
 const clipped=[...document.querySelectorAll('button,a,select,.figure,.tile,.gauge,.lead,.section-line,.ev-fields,.lib-controls,.driver,.mx-grid,.plot-meta,.plot-top,.plot-surface')].filter(e=>{
   if(!e.getClientRects().length||e.closest('.scroll-table,.mx-scroll,.event-table,.ev-list,.matches')||e.matches('.skip'))return false
   const r=e.getBoundingClientRect()
   return r.right>innerWidth+2||r.left< -2
 }).map(e=>e.tagName+'.'+e.className).slice(0,10)
 return {width:page.scrollWidth,height:page.scrollHeight,ready:main.dataset.ready,heading:main.querySelector('h1')?.textContent,clipped,
   invalid:!!main.querySelector('[role=alert]')||/\b(NaN|Infinity|undefined)\b/.test(main.innerText),
   noSeries:[...main.querySelectorAll('.plot-surface')].some(e=>e.clientWidth<140||e.clientHeight<120||!e.querySelector('path'))}
})
const a11y=p=>p.evaluate(async()=>{
 const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}})
 return {passed:r.passes.length,incomplete:r.incomplete.length,
  failures:r.violations.map(v=>({id:v.id,count:v.nodes.length,example:v.nodes[0].target,message:v.nodes[0].failureSummary.slice(0,300)}))}
})
;(async()=>{
 const b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})})
 try{
  await require('./binding.cjs')(b,origin,report)
  for(const width of widths){
   const name=String(width),height=sizes[width]||900
   const withAxe=audit&&[390,1440].includes(width)
   const p=await b.newPage({locale:'zh-CN',viewport:{width,height},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce'})
   p.setDefaultTimeout(35000)
   p.on('pageerror',e=>report.errors.push([width,e.message]))
   p.on('response',r=>{if(r.status()>=400)report.errors.push([width,r.status(),r.url()])})
   p.on('request',r=>{if(!r.url().startsWith(origin.origin+origin.pathname))report.errors.push([width,'off-site',r.url()])})
   if(withAxe)await p.addInitScript({path:require.resolve('axe-core/axe.min.js')})
   report.widths.push(width)
   for(const route of [...routes,...([320,390,1440].includes(width)?viewCodes:[])]){
    const view=route.split('?')[0], row={size:width,route}
    try{
     await p.goto(new URL('#'+route,origin).href,{waitUntil:'domcontentloaded'})
     await p.locator('main[data-ready="'+view+'"]').waitFor()
     const result=await checks(p)
     Object.assign(row,result)
     if(withAxe)row.axe=await a11y(p)
     if(out&&([390,1440].includes(width)||view==='today')){
       const file=route.replace(/[^a-zA-Z0-9-]/g,'-')+'-'+width
       await p.screenshot({path:path.join(out,file+'.png')})
       if(route==='today'&&width===1440){
         await p.screenshot({path:path.join(out,'today-full.png'),fullPage:true})
         await p.pdf({path:path.join(out,'brief.pdf'),printBackground:true,preferCSSPageSize:true})
         await p.emulateMedia({media:'screen'})
       }
     }
     assert.ok(result.width<=width+1,'Viewport overflow')
     assert.ok(!result.clipped.length,'Controls outside viewport')
     assert.ok(result.heading&&!result.invalid&&!result.noSeries,'Heading, values or chart')
     if(row.axe)assert.ok(!row.axe.failures.length,'Axe violations')
     row.ok=true
    }catch(e){row.ok=false;row.message=e.message.slice(0,200);console.error('FAIL',route,width,row.message,JSON.stringify(row.clipped),JSON.stringify(row.axe?.failures))}
    report.results.push(row)
   }
   console.error('Completed',width,report.results.filter(r=>!r.ok).length,'failures')
   await p.close()
  }
 }finally{
  if(report.errors.length||report.results.some(r=>!r.ok))process.exitCode=1
  console.log(JSON.stringify(report,null,2))
  await b.close()
 }
})().catch(e=>{console.error(e);process.exitCode=1})
