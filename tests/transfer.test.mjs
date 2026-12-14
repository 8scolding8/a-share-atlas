import test from 'node:test'
import assert from 'node:assert/strict'
import {data} from '../docs/ui.js'

test('retry a broken body once on the same version and share the pending response',async()=>{
 const original=globalThis.fetch, calls=[]
 globalThis.fetch=async (url,options)=>{
   calls.push({url:String(url),options})
   return {ok:true,json:async()=>{if(calls.length===1)throw new TypeError('connection closed');return {ok:true}}}
 }
 try{
   assert.deepEqual(await Promise.all([data('lib/MS-16'),data('lib/MS-16')]),[{ok:true},{ok:true}])
   assert.equal(calls.length,2)
   assert.equal(calls[0].url,calls[1].url)
   assert.equal(calls[1].options.cache,'reload')
   assert.ok(calls[0].options.signal)
   assert.deepEqual(await data('lib/MS-16'),{ok:true})
   assert.equal(calls.length,2)
 }finally{globalThis.fetch=original}
})
test('corrupt JSON and HTTP failures stay visible, repeated truncation is bounded',async()=>{
 const original=globalThis.fetch
 try{
   for(const [kind,expected] of [['syntax',1],['http',1],['truncated',2]]){
     let calls=0
     globalThis.fetch=async()=>{
       calls++
       return {ok:kind!=='http',status:404,json:async()=>{throw kind==='syntax'?new SyntaxError('Invalid JSON'):new TypeError('Interrupted')}}
     }
     await assert.rejects(data('lib/MS-03'),kind==='syntax'?/Invalid JSON/:kind==='http'?/404/:/Interrupted/)
     assert.equal(calls,expected)
   }
   globalThis.fetch=async()=>({ok:true,json:async()=>({ready:true})})
   assert.deepEqual(await data('lib/MS-03'),{ready:true})
 }finally{globalThis.fetch=original}
})
