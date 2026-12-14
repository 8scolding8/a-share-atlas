import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const data=n=>JSON.parse(readFileSync(new URL('../docs/data/'+n+'.json',import.meta.url)))
const M=data('market'), {ev,dist,variants}=data('evidence')
const ix=M.date.map((_,i)=>i)
const sum=a=>a.reduce((x,y)=>x+y,0)
test('the three MA variants, 39 turning points and 10 calibration rows are present',()=>{
 assert.deepEqual(variants.map(t=>t.length),[4,40,11])
 assert.deepEqual(variants[0].slice(1).map(r=>r.length),[9,9,9])
 assert.match(variants[0][2][0],/20 日.*现行/)
 assert.match(variants[0][3][0],/修改建议/)
 assert.equal(variants[1][1][0],'2007-10-16')
})
test('all 18 cell distributions reconcile to their own 20-day denominators',()=>{
 for(const [key,segment] of [['前段',ev.train],['后段',ev.test]]){
  for(const r of ev.cells[key]){
   const selected=ix.filter(i=>M.c[i]===r.cell&&M.date[i]>=segment[0]&&M.date[i]<=segment[1])
   assert.equal(selected.length,r.days)
   for(const h of [5,20]){
      const ret=selected.filter(i=>i+h<M.date.length).map(i=>M.ew[i+h]/M.ew[i]-1)
      assert.equal(ret.length,r['n'+h])
      // Public index levels are rounded to one decimal place.
      assert.ok(Math.abs(sum(ret)/ret.length-r['mean'+h])<.00005, key+' '+r.cell+' '+h)
   }
   assert.equal(sum(dist.cells[r.cell][key]),r.n20)
  }
 }
})
test('old confirmation days, valid outcomes and new override days are distinct',()=>{
 for(const cell of [3,9]){
   for(const yes of [true,false]){
    const label=yes?'经确认':'未确认'
    const rows=ix.filter(i=>M.c[i]===cell&&(M.cf[i]===1)===yes)
    const valid=rows.filter(i=>i+20<M.date.length)
    const s=ev.semantic[(cell===3?0:2)+Number(!yes)]
    assert.equal(rows.length,s.days)
    assert.equal(valid.length,dist.group_n[cell][label])
    assert.equal(valid.length,sum(dist.groups[cell][label]))
    assert.equal(valid.filter(i=>M.ew[i+20]>M.ew[i]).length/valid.length,s.win20)
   }
 }
 assert.equal(ix.filter(i=>M.ov[i]).length,75)
 assert.equal(M.cf.filter(v=>v===-1).length,3508)
 assert.equal(M.cf.filter(v=>v===1).length,146)
 assert.equal(ix.filter(i=>M.cf[i]===1&&!M.ov[i]).length,71)
 assert.equal(ix.filter(i=>M.c[i]===9).length,660)
})

test('segment check excludes late outcomes, not just late start dates',async()=>{
 const {closedPeriod}=await import('../docs/matrix.js')
 for(const h of [5,20]){
   const series=closedPeriod(M,ev.train,h)
   assert.equal(series.length,9)
   assert.equal(sum(series.map(x=>x.cross)),h)
   assert.equal(sum(series.map(x=>x.count)),ev.cells.前段.reduce((n,x)=>n+x.days,0)-h)
   for(const r of ev.cells.前段){
     const i=series[r.cell-1]
     assert.equal(i.count+i.cross,r.days)
     if(!i.cross)assert.ok(Math.abs(i.mean-r['mean'+h])<.00005)
   }
   const changed={...M,ew:M.ew.map((v,i)=>M.date[i]>ev.train[1]?v*3:v)}
   assert.deepEqual(closedPeriod(changed,ev.train,h),series)
 }
 const rows=closedPeriod(M,ev.train,20)
 assert.equal(rows[0].cross,15)
 assert.equal(rows[0].count,177)
 assert.equal(rows[6].cross,5)
 assert.ok(Math.abs(rows[0].mean+.00202)<.00001)
 assert.ok(ev.cells.前段[0].mean20>0)
 const bad={date:['2026-01-05','2026-01-06','2026-01-07'],c:[1,1,1],ew:[null,8,12]}
 assert.deepEqual(closedPeriod(bad,['2026-01-05','2026-01-07'],1)[0],{count:1,cross:1,mean:0.5})
 assert.deepEqual(closedPeriod(bad,['2026-01-05','2026-01-07'],1)[1],{count:0,cross:0,mean:null})
})
