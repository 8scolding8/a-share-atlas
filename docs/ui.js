import { valid } from './engine.js'

const paths={
 search:'M16 16l5 5M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0Z',
 help:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3h.01',
 book:'M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1Zm0 0v14',
 calendar:'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM3 10h18M7 3v4m10-4v4',
 right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',down:'M5 9l7 7 7-7',out:'M5 19 19 5M6 5h13v13',
 arrow:'M3 12h17m-7-7 7 7-7 7',back:'M9 5 2 12l7 7M2 12h20',close:'M5 5l14 14M5 19 19 5',
 full:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
 layers:'m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
 sliders:'M3 6h9m4 0h5M3 12h2m4 0h12M3 18h10m4 0h4M16 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM9 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 warn:'m10.4 4.2-8 14A1.8 1.8 0 0 0 4 21h16a1.8 1.8 0 0 0 1.6-2.8l-8-14a1.8 1.8 0 0 0-3.2 0ZM12 10v4m0 3h.01',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2',
 chart:'M3 4v16h18M6 15l5-6 4 3 6-8',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 library:'M4 3v18M9 3v18M14 4l6 16',pulse:'M2 12h5l3-9 4 18 3-9h5',
 events:'M3 4v16m18-9H3m5-7v6m5 2v6m5-14v6',
 anchor:'M10 14l4-4M8 10l-2 2a4.3 4.3 0 0 0 6 6l2-2m2-2 2-2a4.3 4.3 0 0 0-6-6l-2 2',
 download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
 reset:'M3 11a9 9 0 1 1 3 8M3 4v7h7',
 check:'m4 12 5 5L20 6', info:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 11v6m0-10h.01',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 flag:'M5 22V3c5-3 9 3 15 0v11c-6 3-10-3-15 0',
 zoom:'M15.5 15.5 21 21m-3-11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-11 0h6m-3-3v6',
 print:'M6 9V3h12v6M6 17H3V9h18v8h-3m-12-3h12v7H6z'
}
export const icon=(name,size=18)=>`<svg class="ico" width="${size}" height="${size}" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.info}"/></svg>`
export const esc=x=>String(x??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const numericFormats=new Map()
export function num(x,n=1,sign=false){
 if(!valid(x))return '—'
 if(!numericFormats.has(n))numericFormats.set(n,new Intl.NumberFormat('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}))
 const text=numericFormats.get(n).format(Math.abs(x))
 const prefix=!/[1-9]/.test(text)?'':x<0?'−':sign?'+':''
 return prefix+text
}
export const pct=(x,n=1,sign=false)=>valid(x)?num(100*x,n,sign)+'%':'—'
export const cellNames=['','上行 · 低温','上行 · 常温','上行 · 高温','走平 · 低温','走平 · 常温','走平 · 高温','下行 · 低温','下行 · 常温','下行 · 高温']
export function day(d) {
  return d.replaceAll('-','.')+'　周'+'日一二三四五六'[new Date(d+'T00:00:00Z').getUTCDay()]
}
export const link=(to,label)=>`<a class="plainlink" href="#${to}">${label}${icon('right',14)}</a>`
export const action=(id,name,glyph,more='')=>`<button type="button" class="sq" data-action="${id}" title="${name}" aria-label="${name}" ${more}>${icon(glyph)}</button>`
const requests=new Map()
async function readJSON(url,retry=true){
  const options={cache:retry?'default':'reload'}
  if(typeof AbortSignal.timeout==='function')options.signal=AbortSignal.timeout(25000)
  const response=await fetch(url,options)
  if(!response.ok)throw Error('HTTP '+response.status)
  try{return await response.json()}
  catch(error){
    // A 200 response can still lose its body in transit. Never retry invalid JSON or change versions.
    if(retry&&error instanceof TypeError)return readJSON(url,false)
    throw error
  }
}
export async function data(name) {
  if (!/^(market|events|evidence|library|oversold|manifest|lib\/(?:_base|(?:OS|MS)-\d\d))$/.test(name)) throw Error('无效数据文件')
  if (!requests.has(name)) requests.set(name,(async()=>{
    const d=await readJSON(new URL('./data/'+name+'.json',import.meta.url))
    if (name==='market' && (d.date?.length!==4807 || d.date.at(-1)!=='2026-12-11' || ['wa','ew','tl','ml','c','trend','temp','ov','lv','rv','corr','conf','erp','ne','cf'].some(k=>d[k]?.length!==d.date.length))) throw Error('市场日历或快照版本不匹配')
    if (name==='library' && (d.asof!=='2026-12-11' || Object.keys(d.meta||{}).length!==153)) throw Error('指标库快照版本不匹配')
    if (name==='oversold' && (d.dates?.length!==5528 || d.dates.at(-1)!=='2026-12-11' || d.cfg?.x!==5)) throw Error('超跌数据不完整')
    if (name==='events' && (d.asof!=='2026-12-03'||d.monitor?.length!==45||d.performance?.length!==45||!['tracking','risks','similar','files'].every(k=>Array.isArray(d[k])))) throw Error('低频数据不完整')
    return d
  })().catch(error=>{requests.delete(name);throw error}))
  return requests.get(name)
}
let timer
export function announce(text) {
  const out=document.querySelector('.toast')
  clearTimeout(timer);out.textContent=text;out.hidden=false
  timer=setTimeout(()=>{out.hidden=true},3000)
}
export function spark(series, opts={}) {
  const w=opts.w||120,h=opts.h||32,good=series.filter(valid)
  if (!good.length) return '<span class="muted">缺数据</span>'
  const min=opts.min??Math.min(...good), max=opts.max??Math.max(...good)
  const y=v=>h-3-(h-6)*(max===min?0.5:(v-min)/(max-min))
  let d='',pen=false
  series.forEach((v,i)=>{
    if(!valid(v)) {pen=false; return}
    d+=(pen?'L':'M')+(i*w/Math.max(1,series.length-1)).toFixed(1)+' '+y(v).toFixed(1)
    pen=true
  })
  const rule=valid(opts.rule)?`<line y1="${y(opts.rule)}" y2="${y(opts.rule)}" x1="0" x2="${w}" stroke="currentColor" opacity=".35" stroke-dasharray="2 2"/>`:''
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" preserveAspectRatio="none">${rule}<path d="${d}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-width="1.6"/></svg>`
}
