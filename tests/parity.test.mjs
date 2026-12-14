import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync as read } from 'node:fs'
import { grade } from '../docs/levels.js'
import { memberships } from '../docs/oversold.js'
import { display, matches } from '../docs/library.js'
const load=name=>JSON.parse(read(new URL('../docs/data/'+name+'.json',import.meta.url)))
const L=load('library'), O=load('oversold'), M=load('market')
test('the live and trial grade agree over all shared dates',()=>{
 const official=grade(O)
 assert.deepEqual(official.lv.slice(-4807),M.lv)
 assert.deepEqual(official.ne.slice(-4807),M.ne)
 const roster=memberships(L.meta)
 assert.deepEqual(roster.map(g=>g.length),[16,4,4,4])
 assert.equal(new Set(roster.flatMap(g=>g.map(item=>L.rows[item.id].src))).size,28)
 for(const cut of [.01,.02,.05,.10])assert.deepEqual(roster.map(g=>g.filter(v=>v.p!=null&&v.p<=cut).length),O.k[cut].map(v=>parseInt(v.at(-1),36)))
})
test('all horizons use unique sources in counts',()=>{
 for(const [key,expected] of Object.entries(L.counts)){
   const [target,horizon]=key.split('_')
   for(const [only,star,count] of [['hot',0,expected.hot],['pending',0,expected.pending],['sub',0,expected.sub],['',2,expected.strong]]){
    const hits=Object.keys(L.rows).filter(id=>matches(id,L.rows[id],L.meta[id],{only,star,target,horizon}))
    assert.equal(new Set(hits.map(k=>L.rows[k].src)).size,count,key+' '+only)
   }
 }
})
test('financial units use fractional and percentage scales only once',()=>{
 assert.equal(display(.127,'share'),'12.7%')
 assert.equal(display(.1438,'vol'),'14.4%')
 assert.equal(display(.234,'ret'),'+23.40%')
 assert.equal(display(-2.35,'pctnum'),'−2.35%')
 assert.equal(display(-1,'label',['空头排列','其他','多头排列']),'空头排列')
 assert.equal(display(1.5e8,'yuan'),'1.5 亿元')
 assert.equal(display(null,'count'),'—')
 assert.equal(display(0,'count'),'0')
})
