// Optional release gate for all browser suites. Use the id printed by release.py verify.
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
module.exports=async function identify(browser,base,report){
  report.engine=browser.version()
  const id=process.env.ATLAS_RELEASE_ID
  if(!id){report.release=null;return}
  assert.match(id,/^[a-f0-9]{16}$/)
  const context=await browser.newContext()
  try{
    const get=async file=>{
      const url=new URL(file,base)
      const response=await context.request.get(url.href,{timeout:45000})
      assert.equal(response.status(),200,url.pathname)
      assert.equal(response.url(),url.href)
      return response.body()
    }
    const manifest=JSON.parse(await get('release.json'))
    assert.equal(manifest.release_id,id)
    assert.equal(manifest.payload_sha256.slice(0,16),id)
    const entry='r/'+id+'/atlas.js'
    const verify=(name,bytes)=>{
      const digest=createHash('sha256').update(bytes).digest('hex')
      assert.deepEqual(manifest.files[name],{size:bytes.length,sha256:digest},name)
      return digest
    }
    const root=await get('./')
    assert.ok(root.toString('utf8').includes('src="./'+entry+'"'))
    report.release={id,payload_sha256:manifest.payload_sha256,index_sha256:verify('index.html',root),entry_sha256:verify(entry,await get(entry))}
  }finally{await context.close()}
}
