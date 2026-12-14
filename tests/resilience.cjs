/* Failure isolation, visual controls and historical links. Runs against the supplied Atlas URL. */
'use strict'
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const base=new URL(process.env.ATLAS_URL||'http://127.0.0.1:7164/a-share-atlas/')
const out=process.env.ATLAS_EVIDENCE
const report={url:base.href,tests:[]}
const url=route=>new URL('#'+route,base).href
const screenshot=async (p,f)=>{if(out)await p.screenshot({path:path.join(out,f+'.png')})}
let browser
const wait=async(p,route)=>{await p.locator('#main[data-ready="'+route+'"]').waitFor()}
async function view(p,hash){
 const r=await p.goto(url(hash),{waitUntil:'domcontentloaded'})
 if(r)assert.equal(r.status(),200)
 await wait(p,hash.split('?')[0])
 await p.evaluate(()=>document.fonts.ready)
}
async function run(name,fn,options={}) {
 const t={name,errors:[],urls:[]}
 const context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',reducedMotion:'reduce',...options})
 const p=await context.newPage()
 p.setDefaultTimeout(22000)
 p.on('pageerror',e=>t.errors.push(e.message))
 p.on('request',r=>t.urls.push(r.url()))
 try{
   await fn(p,t)
   assert.deepEqual(t.errors,[])
   for(const u of t.urls)assert.ok(u.startsWith(base.origin+base.pathname)||u.startsWith('blob:'),'Out of scope request '+u)
   t.pass=true
 }catch(e){t.pass=false;t.error=e.stack;process.exitCode=1;console.error('FAIL',name,e.message.slice(0,400))}
 finally{
    t.requests=t.urls.length;delete t.urls
    report.tests.push(t)
    console.error(t.pass?'PASS':'FAIL',name)
    await context.close()
 }
}
async function checkLayers(p,route){
 await view(p,route)
 if(route==='oversold'){
   const labels=await p.locator('.cat-row .dot-row').evaluateAll(rows=>rows.map(n=>[n.getAttribute('role'),n.getAttribute('aria-label')]))
   assert.deepEqual(labels,[16,4,4,4].map(total=>['img',total+' 项']))
   assert.equal(await p.getByRole('img',{name:'16 项',exact:true}).count(),1)
   assert.equal(await p.getByRole('img',{name:'4 项',exact:true}).count(),3)
 }
 const pick=s=>p.locator(s)
 await pick('.layer-key').click()
 const before=await pick('.plot-surface').getAttribute('aria-valuenow')
 await pick('[data-score]').check()
 const boxes=pick('[data-layer]')
 assert.equal(await boxes.count(),12)
 for(const key of ['tl','ml','ew','erp','lv','ov']){
   const over=pick('[data-mode=over][data-layer='+key+']')
   const sub=pick('[data-mode=sub][data-layer='+key+']')
   const views=new Set()
   for(const [x,y] of [[false,false],[true,false],[true,true],[false,true]]){
     await over.setChecked(x);await sub.setChecked(y)
     assert.equal(await over.isChecked(),x)
     assert.equal(await sub.isChecked(),y)
     const svg=await pick('.plot-svg').innerHTML()
     assert.ok(!/NaN|Infinity|undefined/.test(svg))
     if(key==='erp'){
       assert.equal(svg.includes('class="erp-line"'),x)
       assert.equal(svg.includes('data-series="erp"'),y)
     }
     if(key==='ew'){
       assert.equal(svg.includes('class="compare-line"'),x)
       assert.equal(svg.includes('data-series="ew"'),y)
     }
     if(key==='tl'||key==='ml')assert.equal(svg.includes('data-series="'+(key==='tl'?'trend':'temp')+'"'),y)
     views.add(svg)
   }
   assert.equal(views.size,4,key+' must render four distinct combinations')
 }
 assert.equal(await pick('.plot-surface').getAttribute('aria-valuenow'),before)
 await pick('[data-action=reset-layers]').click()
 await pick('.layer-key').click()
}
;(async()=>{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})})
 await require('./binding.cjs')(browser,base,report)
 for(const width of [1440,390])await run('date labels stay clear of the tracking line · '+width,async p=>{
   for(const route of ['today?date=2007-03-07','timeline','oversold']){
     await view(p,route)
     const slider=p.locator('.plot-surface')
     async function verify(key){
       const check=await slider.evaluate(chart=>{
         const cursor=chart.querySelector('.plot-cross')
         const lines=[cursor,...cursor.querySelectorAll('span')].map(n=>n.getBoundingClientRect())
         const labels=[...chart.querySelectorAll('svg text')]
         const dates=labels.filter(t=>/^\d{2,4}\/\d{2}$/.test(t.textContent))
         const axis=dates[0].getBoundingClientRect()
         const overlaps=labels.filter(t=>{
           const box=t.getBoundingClientRect()
           return lines.some(l=>l.left>=box.left-.5&&l.left<=box.right+.5&&l.top<box.bottom&&l.bottom>box.top)
         }).map(x=>x.textContent)
         return {overlaps,dates:dates.length,shown:!cursor.hidden&&lines[0].height>50,
           aligned:lines.every(l=>Math.abs(l.left-lines[0].left)<.5&&l.width>=1),
           secondary:lines.filter(l=>l.top>=axis.bottom&&l.height>=8).length}
       })
       assert.ok(check.shown&&check.dates>=2,route+' not rendered')
       assert.deepEqual(check.overlaps,[],route+' '+key)
       assert.ok(check.aligned&&check.secondary,route+' misaligned or missing guide at '+key)
       return check.secondary
     }
     for(const key of ['Home','End']){
       await slider.press(key)
       await verify(key)
     }
     await slider.press('Shift+ArrowLeft')
     const idx=await slider.getAttribute('aria-valuenow')
     const count=await verify('interior')
     await p.locator('.layer-key').click()
     await p.locator('[data-layer=ew][data-mode=sub]').check()
     await p.locator('.layer-key').click()
     assert.equal(await verify('add subplot'),count+1)
     await slider.press('+')
     await verify('zoom')
     for(const w of [width===1440?1100:360,width]){
       await p.setViewportSize({width:w,height:width===1440?900:844})
       await p.waitForFunction(()=>{
         const svg=document.querySelector('.plot-svg')
         return svg.viewBox.baseVal.width===svg.parentElement.clientWidth
       })
       await verify('resize '+w)
       assert.equal(await slider.getAttribute('aria-valuenow'),idx)
     }
   }
 },{viewport:{width,height:width===1440?900:844},isMobile:width<600,hasTouch:width<600})
 await run('20-day trace, selected date and chart focus',async p=>{
   await view(p,'today')
   await p.locator('[data-action=trail]').click()
   const cursor=p.locator('[data-trail]')
   assert.equal(await cursor.getAttribute('max'),'4806')
   assert.equal(await cursor.getAttribute('min'),'4787')
   await cursor.press('ArrowLeft')
   assert.match(await p.locator('.trail-reading').innerText(),/2026-12-10/)
   assert.equal(await p.locator('.date-control input').inputValue(),'2026-12-11')
   await screenshot(p,'trail-1440')
   await p.locator('[data-load-day]').click()
   assert.equal(await p.locator('.date-control input').inputValue(),'2026-12-10')
   await p.locator('[data-action=trail]').click()
   assert.equal(await p.locator('.tile').count(),9)
   await p.locator('[data-action=full]').click()
   await p.getByRole('dialog',{name:'放大行情图'}).waitFor()
   for(let i=0;i<18;i++)await p.keyboard.press('Tab')
   assert.ok(await p.evaluate(()=>!!document.activeElement.closest('.expanded')))
   await p.keyboard.press('Escape')
   assert.equal(await p.locator('.expanded').count(),0)
   assert.ok(await p.locator('[data-action=full]').evaluate(e=>e===document.activeElement))
   await p.locator('[data-action=latest]').click()
   const slider=p.locator('.plot-surface')
   await slider.press('+')
   const at=await slider.getAttribute('aria-valuemin')
   const box=await slider.boundingBox()
   await p.mouse.move(box.x+box.width*.2,box.y+100)
   await p.mouse.down()
   await p.mouse.move(box.x+box.width*.65,box.y+100,{steps:5})
   await p.mouse.up()
   assert.ok(Number(await slider.getAttribute('aria-valuemin'))<Number(at))
   await slider.press('0')
   assert.equal(await p.locator('.date-control input').inputValue(),'2026-12-11')
 })
 for(const route of ['today','timeline','oversold'])await run(route+' · 6 layers × 4 independent combinations',p=>checkLayers(p,route))
 await run('custom interval, non-trading alignment and two-ended brush',async p=>{
   await view(p,'timeline')
   await p.locator('.layer-key').click()
   await p.locator('[data-date=start]').fill('2026-12-06')
   const start=Number(await p.locator('[data-thumb=start]').inputValue())
   const end=Number(await p.locator('[data-thumb=end]').inputValue())
   assert.equal(end-start+1,21)
   await p.locator('[data-date=start]').fill('2026-08-08')
   assert.equal(await p.locator('[data-date=start]').inputValue(),'2026-08-07')
   await p.locator('.layer-key').click()
   await p.locator('[data-thumb=end]').press('ArrowLeft')
   assert.equal(await p.locator('[data-thumb=end]').inputValue(),'4805')
   await p.locator('[data-thumb=start]').press('End')
   assert.equal(await p.locator('[data-thumb=start]').inputValue(),'4785')
 })
 await run('nine cells, all metrics, transitions and method evidence',async p=>{
   await view(p,'grid')
   for(const k of ['mean5','mean20','median20','win20','share']){
     await p.locator('[data-metric]').selectOption(k)
     for(let n=1;n<=9;n++){
       await p.locator('.mx-cell[data-cell="'+n+'"]').click()
       assert.equal(await p.locator('.mx-selected, .mx-cell[aria-pressed=true]').count(),1)
       assert.ok((await p.locator('.mx-sample h2').innerText()).startsWith(n+' '))
       assert.equal(await p.locator('.mx-bin').count(),52)
       assert.equal(await p.locator('.mx-bridge').count(),[3,9].includes(n)?1:0)
     }
   }
   await p.locator('.mx-dest button').first().click()
   assert.equal(await p.locator('.mx-cell[aria-pressed=true]').getAttribute('data-cell'),'3')
   await p.locator('[data-now]').click()
   await p.locator('.mx-sample a').click()
   await wait(p,'timeline')
   assert.equal(await p.locator('select[data-cell]').inputValue(),'9')
   await view(p,'eval')
   assert.equal(await p.locator('.mx-notebook > details').count(),6)
   assert.equal(await p.locator('table').filter({hasText:'各转折点比较'}).locator('tbody tr').count(),39)
 })
 await run('library only fetches selected group and shared calendar',async(p,t)=>{
   await view(p,'lib')
   const chunks=()=>t.urls.filter(u=>u.includes('/data/lib/'))
   assert.deepEqual(chunks(),[])
   await p.locator('.lib-list [data-open="MS-30-01"]').click()
   await p.locator('.lib-series svg').waitFor()
   assert.equal(chunks().length,2)
   assert.match(await p.locator('.lib-detail').innerText(),/2026-11-20/)
   assert.equal(await p.locator('.lib-stat b').first().innerText(),'—')
   assert.equal(await p.locator('.current-bucket').count(),0)
   await p.locator('.lib-list [data-open="MS-30-01"]').click()
   await p.locator('.lib-series svg').waitFor()
   assert.equal(chunks().length,2)
   await p.locator('.lib-list [data-open="OS-13-05"]').click()
   await p.locator('.lib-detail .lib-code').filter({hasText:'OS-13-05'}).waitFor()
   assert.ok(chunks().some(u=>u.endsWith('/OS-04.json')))
   assert.ok(!chunks().some(u=>u.endsWith('/OS-13.json')))
 })
 await run('shareable indicator, benchmark and horizon without search terms',async p=>{
   await view(p,'lib?target=EW&horizon=60&id=MS-10-01')
   await p.locator('.lib-series svg').waitFor()
   assert.equal(await p.locator('[data-field=target]').inputValue(),'EW')
   assert.match(await p.locator('.lib-results h3').innerText(),/等权全 A · 60 日/)
   await p.locator('[data-field=horizon]').selectOption('5')
   await p.locator('.lib-series svg').waitFor()
   await p.locator('[data-field=q]').fill('MS-10-01')
   await p.waitForURL(url('lib?id=MS-10-01&target=EW&horizon=5'))
   assert.equal(new URL(p.url()).hash,'#lib?id=MS-10-01&target=EW&horizon=5')
   await p.reload({waitUntil:'domcontentloaded'})
   await wait(p,'lib')
   assert.match(await p.locator('.lib-results h3').innerText(),/等权全 A · 5 日/)
   await p.locator('[data-action=close]').first().click()
   await p.waitForURL(url('lib?target=EW&horizon=5'))
   assert.equal(new URL(p.url()).hash,'#lib?target=EW&horizon=5')
   await p.locator('[data-action=hot]').click()
   await p.waitForURL(url('lib?filter=hot&target=EW&horizon=5'))
   assert.match(new URL(p.url()).hash,/filter=hot/)
   await p.locator('[data-field=q]').fill('no match 42')
   assert.equal(new URL(p.url()).hash,'#lib?filter=hot&target=EW&horizon=5')
   assert.ok(await p.locator('.lib-empty').isVisible())
 })
 await run('overview links, date boundary check and signal selection',async p=>{
   await view(p,'today')
   await p.locator('.lead-score').nth(1).click()
   await wait(p,'subitems')
   assert.equal(new URL(p.url()).hash,'#subitems?section=temp')
   assert.ok(await p.locator('#temp').evaluate(n=>n.getBoundingClientRect().top<innerHeight/2))
   await view(p,'eval')
   const section=p.locator('.mx-read details')
   await section.locator('summary').click()
   assert.equal(await section.locator('tbody tr').count(),9)
   assert.match(await section.locator('tbody tr').first().innerText(),/177/)
   await view(p,'lowfreq')
   await p.locator('[data-search]').fill('B05')
   await p.locator('.ev-id').filter({hasText:'B05'}).waitFor()
   await p.waitForURL(url('lowfreq?signal=B05'))
   assert.equal(new URL(p.url()).hash,'#lowfreq?signal=B05')
   await p.locator('[data-search]').fill('no match 42')
   await p.locator('[data-list] .ev-empty').waitFor()
   assert.equal(await p.locator('[data-list] [data-id]').count(),0)
   await p.waitForURL(url('lowfreq'))
   assert.equal(new URL(p.url()).hash,'#lowfreq')
   await p.locator('[data-reset]').click()
   await p.locator('.ev-id').filter({hasText:'B26'}).waitFor()
   assert.equal(await p.locator('[data-list] [data-id]').count(),45)
   await p.waitForURL(url('lowfreq?signal=B26'))
   assert.equal(new URL(p.url()).hash,'#lowfreq?signal=B26')
 })
 await run('late indicator request cannot replace the newest selection',async p=>{
   let allow,requested
   const held=new Promise(r=>allow=r), started=new Promise(r=>requested=r)
   await p.route('**/data/lib/MS-10.json',async r=>{requested();await held;await r.continue()})
   await view(p,'lib')
   await p.locator('.lib-list [data-open=MS-10-01]').click()
   await started
   await p.locator('.lib-list [data-open=MS-11-01]').click()
   await p.locator('.lib-detail .lib-code').filter({hasText:'MS-11-01'}).waitFor()
   const finish=p.waitForResponse('**/data/lib/MS-10.json')
   allow()
   await (await finish).finished()
   await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
   assert.match(await p.locator('.lib-detail .lib-code').innerText(),/MS-11-01/)
 })
 await run('failed group retries, invalid signal and missing id stay local',async p=>{
   await p.route('**/data/lib/MS-10.json',r=>r.abort(),{times:1})
   await view(p,'lib?id=MS-10-01')
   await p.locator('.lib-detail [role=alert]').waitFor()
   await p.locator('.lib-detail button[data-open=MS-10-01]').click()
   await p.locator('.lib-series svg').waitFor()
   await view(p,'lib?id=constructor')
   await p.locator('.lib-detail [role=alert]').waitFor()
   await view(p,'lowfreq?signal=B05')
   assert.match(await p.locator('.ev-id').innerText(),/B05/)
 })
 for(const missing of ['middle','start','end'])await run('no invented return when the comparison is missing at '+missing,async p=>{
   await p.route('**/data/market.json',async r=>{
     const res=await r.fetch(),d=await res.json()
     d.ew[d.date.length-({middle:58,start:242,end:1})[missing]]=null
     await r.fulfill({response:res,json:d})
   })
   await view(p,'today')
   await p.locator('.layer-key').click()
   await p.locator('[data-mode=over][data-layer=ew]').check()
   const line=p.locator('.compare-line')
   if(missing==='start'){
      assert.equal(await line.count(),0)
      assert.match(await p.locator('.plot-status').innerText(),/区间起点缺值/)
   }else{
      const d=await line.getAttribute('d')
      assert.equal((d.match(/M/g)||[]).length,missing==='middle'?2:1)
   }
   if(missing==='end'){
      await p.locator('.plot-surface').press('End')
      assert.match(await p.locator('.float-read').innerText(),/等权当日缺值/)
   }
   assert.doesNotMatch(await p.locator('.plot-shell').innerHTML(),/NaN|Infinity|undefined|[−-]100\.00%/)
 })
 for(const width of [1440,390,320])for(const mode of ['static','no-js','module','offline-data','wrong-calendar','bad-json'])await run('static fallback · '+width+' · '+mode,async p=>{
   if(mode==='module')await p.route('**/atlas.js',r=>r.abort())
   if(mode==='offline-data')await p.route('**/data/market.json',r=>r.abort())
   if(mode==='wrong-calendar')await p.route('**/data/market.json',r=>r.fulfill({json:{date:['2026-01-01']}}))
   if(mode==='bad-json')await p.route('**/data/market.json',r=>r.fulfill({contentType:'application/json',body:'{"date":NaN}'}))
   await p.goto(mode==='static'?new URL('?static=1',base).href:url('today'),{waitUntil:'load'})
   if(['offline-data','wrong-calendar','bad-json'].includes(mode))await p.locator('.problem').waitFor()
   assert.match(await p.locator('.fallback').innerText(),/2026-12-11 收盘快照/)
   const line=await p.locator('#fallback-chart path').last().getAttribute('d')
   assert.equal(line.split('L').length,242)
   await p.evaluate(()=>document.fonts.ready)
   const snap=await p.evaluate(()=>({
     overflow:document.documentElement.scrollWidth-innerWidth,
     chart:document.querySelector('#fallback-chart svg').getBoundingClientRect().width,
     nav:[...document.querySelectorAll('#nav a')].map(el=>[el.hash,el.getBoundingClientRect().width,!!document.getElementById(el.hash.slice(1))])
   }))
   assert.ok(snap.overflow<=1&&snap.chart>210,JSON.stringify(snap))
   assert.equal(snap.nav.length,5)
   assert.equal(await p.locator('.fallback > #fallback-chart + #timeline').count(),1)
   assert.equal(await p.locator('#fallback-chart h2').count(),1)
   assert.ok(snap.nav.every(([,w,exists])=>w>30&&exists))
   for(const el of ['.fallback h1','#fallback-chart svg','#nav'])assert.ok(await p.locator(el).isVisible())
   const paragraphs=await p.locator('.fallback p').all()
   assert.equal(paragraphs.length,7)
   for(const paragraph of paragraphs)assert.ok(await paragraph.isVisible())
   if(width<600){
     const endpoints=p.locator('#fallback-chart .chart-ends')
     assert.ok(await endpoints.isVisible())
     assert.match(await endpoints.innerText(),/5,787\.9[\s\S]*4,974\.1/)
     assert.ok(await endpoints.evaluate(n=>parseFloat(getComputedStyle(n).fontSize)>=12))
   }
   if(mode==='no-js')await screenshot(p,'fallback-'+width)
   if(['static','module','no-js'].includes(mode)){
     await p.locator('[data-view=lowfreq]').click()
     await p.waitForFunction(()=>location.hash==='#lowfreq'&&document.querySelector('#lowfreq').getBoundingClientRect().top<innerHeight-70)
     await p.locator('[data-view=today]').click()
     await p.waitForFunction(()=>location.hash==='#today'&&document.querySelector('.fallback h1').getBoundingClientRect().top<innerHeight/2)
   }else{
     assert.ok(await p.locator('.problem button').isVisible())
   }
 },{javaScriptEnabled:mode!=='no-js',isMobile:width<600,hasTouch:width<600,viewport:{width,height:width===1440?900:width===390?844:720}})
})().catch(error=>{console.error(error);report.fatal=String(error);process.exitCode=1}).finally(async()=>{
 report.passed=report.tests.filter(t=>t.pass).length
 report.failed=report.tests.length-report.passed
 console.log(JSON.stringify(report,null,2))
 if(browser)await browser.close()
})
