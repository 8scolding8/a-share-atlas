// Generate a readable one-year price chart even when scripts or fetch are unavailable.
import { readFileSync, writeFileSync } from 'node:fs'
import { windowFor, pulsePath, positive, ratio } from '../docs/engine.js'
import { num, pct } from '../docs/ui.js'
const from=path=>new URL('../docs/'+path,import.meta.url)
const {date,wa}=JSON.parse(readFileSync(from('data/market.json')))
const [a,b]=windowFor(date,'1y')
if(!wa.slice(a,b+1).every(positive))throw Error('Static chart requires a complete price window')
const v=wa.slice(a,b+1), lo=Math.floor(Math.min(...v)/250)*250, hi=Math.ceil(Math.max(...v)/250)*250
const x=i=>12+864*(i-a)/(b-a), y=n=>216-193*(n-lo)/(hi-lo)
const d=pulsePath(wa,a,b,x,y)
const lines=[0,1,2,3,4].map(k=>{
 const v=lo+k*(hi-lo)/4
 return `<path d="M12 ${y(v)}H878" stroke="#284158" stroke-dasharray="4 5"/><text x="954" text-anchor="end" y="${y(v)+5}">${num(v,0)}</text>`
}).join('')
const block=`<div id="fallback-chart"><div class="section-line"><h2>中证全指 · 近一年</h2><span>${date[a]} 至 ${date[b]}　${pct(ratio(wa[b],wa[a]),2,true)}</span></div>
<svg role="img" aria-label="中证全指从 ${num(wa[a])} 点至 ${num(wa[b])} 点" viewBox="0 0 966 242" fill="#b5c9df" font-size="16">
${lines}<path fill="none" stroke="#79d5ff" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke" d="${d}"/><circle fill="#a4e7ff" cx="876" cy="${y(wa[b])}" r="5"/></svg><div class="chart-ends"><span>起点 ${num(wa[a])}</span><span>终点 ${num(wa[b])}</span></div></div>`
const path=from('index.html'),template=readFileSync(path,'utf8')
const next=template.replace(/<div id="fallback-chart">[\s\S]*?(?=\s*<h2 id="timeline")/,block)
if(!next.includes(block)) throw Error('Static snapshot placeholder was not found')
if(process.argv.includes('--check')){
 if(template!==next) throw Error('Static chart is stale')
}else writeFileSync(path,next)
console.log('Static price curve', date[a],date[b],b-a+1,'observations')
