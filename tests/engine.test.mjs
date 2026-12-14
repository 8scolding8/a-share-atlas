import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { point, findDay, windowFor, positive, ratio, rebase, keyEvents, pulsePath, cutoff } from '../docs/engine.js'
const M=JSON.parse(readFileSync(new URL('../docs/data/market.json',import.meta.url)))
const end=M.date.length-1
test('current positive score leaves the confirmed trend unchanged',()=>{
 const p=point(M,end)
 assert.equal(p.caption,'下行 · 高温')
 assert.equal(p.count,35)
 assert.equal(p.confirm,'未确认')
 assert.deepEqual(p.candidate,{name:'走平',days:2,need:5})
 assert.equal(p.level,1)
 assert.equal(p.legacyDays,4)
 assert.equal(p.crossDays,0)
})
test('no additional semantic confirmations, including 71 observation dates',()=>{
 const x=M.date.map((d,i)=>point(M,i))
 assert.equal(x.filter(p=>p.confirm==='跨格确认').length,75)
 assert.equal(x.filter(p=>p.observation).length,71)
 assert.equal(x.filter(p=>p.caption==='过热冲顶').length,12)
 assert.equal(x.filter(p=>p.caption==='恐慌出清').length,63)
 assert.equal(x.filter(p=>p.observation&&p.confirm==='未确认').length,71)
 assert.equal(x[0].count,1)
})
test('missing observations split paths and never coerce to a crash',()=>{
 for(const v of [null,undefined,0,NaN,-1,Infinity,"5"]) {
   assert.equal(positive(v),false)
   assert.equal(ratio(v,300),null)
   assert.equal(ratio(300,v),null)
 }
 assert.equal(ratio(100,100),0)
 assert.deepEqual(rebase([10,null,8],0,20),[20,null,16])
 assert.deepEqual(rebase([null,15],0,5),[null,null])
 assert.equal(pulsePath([1,2,null,3,4],0,4,x=>x,x=>x).match(/M/g).length,2)
 assert.equal(cutoff(M.date,M.erp),'2026-11-20')
})
test('no look-ahead for current status, trading-day lookup and chart bounds',()=>{
 assert.deepEqual(point(M,3500),point({...M,trend:M.trend.map((x,i)=>i>3500?0:x)},3500))
 assert.equal(M.date[findDay(M.date,'2026-12-05','next')],'2026-12-07')
 assert.equal(M.date[findDay(M.date,'2026-12-05')],'2026-12-04')
 assert.equal(findDay(M.date,'1992-01-01'),0)
 assert.equal(findDay(M.date,'2999-01-01'),end)
 assert.deepEqual(windowFor(M.date,'all'),[0,end])
 assert.equal(M.date[windowFor(M.date,'1y')[0]],'2025-12-12')
 assert.deepEqual(windowFor(M.date,[end-2,end]),[end-20,end])
 assert.deepEqual(windowFor(M.date,[-20,1]),[0,20])
 assert.ok(keyEvents(M).every((v,i,a)=>M.ov[v]>0&&(!i||a[i-1]<v)))
})

test('the score trail ends at the selected session and never borrows future readings',async()=>{
 const {scoreTrail} = await import('../docs/engine.js')
 const t=scoreTrail(M,end)
 assert.equal(t.length,20)
 assert.equal(t[0].i,end-19)
 assert.equal(t.at(-1).trend,.137)
 assert.equal(t.at(-1).temp,.749)
 assert.deepEqual(scoreTrail(M,0).map(r=>r.i),[0])
 const short={date:['a','b','c','d'],trend:[0,null,.8,1],temp:[0,.9,0,.4]}
 const slice=scoreTrail(short,2)
 assert.equal(slice.length,3)
 assert.equal(slice[1].usable,false)
 assert.equal(slice[0].usable,true)
})
test('a return rounded to zero keeps no misleading direction sign',async()=>{
 const {pct,num} = await import('../docs/ui.js')
 assert.equal(pct(-.0000004,2,true),'0.00%')
 assert.equal(pct(.0000004,2,true),'0.00%')
 assert.equal(num(-.0003,3,true),'0.000')
 assert.equal(pct(null),'—')
 assert.equal(pct(-.006,1,true),'−0.6%')
})
