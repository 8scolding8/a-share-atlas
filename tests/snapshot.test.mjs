import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
const load=name=>JSON.parse(read(new URL('../docs/data/'+name+'.json', import.meta.url)))
test('Market calendar and immutable snapshot match the public baseline',()=>{
 const {date,wa,ew,c,tl,ml,ov,cf,lv,trend,temp,erp,rv,corr}=load('market')
 assert.equal(date.length,4807)
 assert.equal(date[0],'2007-03-07')
 assert.equal(date.at(-1),'2026-12-11')
 assert.ok(date.every((d,i)=>!i||date[i-1]<d))
 for (const series of [wa,ew,c,tl,ml,ov,cf,lv,trend,temp,erp,rv,corr]) assert.equal(series.length,date.length)
 assert.deepEqual([wa.at(-1),ew.at(-1),c.at(-1),trend.at(-1),temp.at(-1),rv.at(-1),corr.at(-1)],[4974.1,13428.9,9,0.137,0.749,0.924,0.945])
 assert.equal(ov.filter(x=>x===1).length,63)
 assert.equal(ov.filter(x=>x===2).length,12)
 assert.equal(cf.filter((x,i)=>x===1&&!ov[i]).length,71)
 assert.equal(date[erp.findLastIndex(Number.isFinite)],'2026-11-20')
 assert.ok(erp.slice(-15).every(x=>x===null))
 assert.ok(c.every((v,i)=>v===(2-tl[i])*3+1+ml[i]||ov[i]))
})
test('Library and low-frequency studies have independent populations and cutoffs',()=>{
 const L=load('library'), E=load('events'), O=load('oversold')
 assert.equal(L.asof,'2026-12-11')
 assert.deepEqual(Object.keys(L.rows).sort(),Object.keys(L.meta).sort())
 assert.equal(Object.keys(L.meta).length,153)
 assert.equal(new Set(Object.values(L.rows).map(r=>r.src)).size,138)
 assert.equal(L.counts.WA_20.hot,23)
 assert.equal(E.asof,'2026-12-03')
 assert.equal(E.monitor.length,45)
 assert.equal(O.dates.length,5528)
 assert.equal(O.cfg.x,5)
 assert.equal(O.nmem,28)
 for (const [id,r] of Object.entries(L.rows)) {
  const src=load('lib/'+r.src_g)[r.src]
  assert.ok(src?.name,id)
  assert.equal(L.meta[id].lastV,src.v?.at(-1)??null,id)
 }
})

test('static price figure ends before the next research section',()=>{
 const markup=read(new URL('../docs/index.html',import.meta.url),'utf8')
 const block=markup.split('<div id="fallback-chart">')[1].split('<h2 id="timeline">')[0]
 assert.ok(block.includes('class="chart-ends"'))
 assert.equal(block.match(/<\/div>/g).length,1+block.match(/<div\b/g).length)
})
