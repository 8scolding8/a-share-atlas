import { data as loadData, icon, esc, num, pct, spark } from './ui.js'
import { pulsePath,valid } from './engine.js'

export const formatPercent=x=>pct(x,1)
export function display(x,unit,labels) {
 if (!valid(x)) return '—'
 if (unit==='label') return labels?.[Math.round(x)+(labels?.length===3?1:0)]??num(x,0)
 if (unit==='share'||unit==='vol')return pct(x)
 if (unit==='ret')return pct(x,2,true)
 if (unit==='pctnum')return num(x,2,true)+'%'
 if (unit==='yuan')return num(x/1e8,1)+' 亿元'
 if (unit==='yi')return num(x,1)+' 亿'
 if (unit==='count')return num(x,0)
 if (unit==='frac6'||unit==='frac8'){const d=Number(unit.at(-1));return Math.round(x*d)+'/'+d}
 return num(x,2)
}
export function matches(code, row, meta, state) {
  const f = row.f?.[`${state.target}_${state.horizon}`];
  const q = (state.q || '').toLowerCase().replace(/\s/g, '');
  if (q && !(code + (meta.name || '')).toLowerCase().replace(/\s/g, '').includes(q)) return false;
  if (state.dim && meta.dim !== state.dim) return false;
  if (state.star && Number(state.star) > 0 && (!f || f[4] < Number(state.star))) return false;
  if (state.only === 'hot' && f?.[5] !== 2) return false;
  if (state.only === 'sub' && !['substitute','partial'].includes(row.s)) return false;
  if (state.only === 'pending' && !['pending','fetching'].includes(row.s)) return false;
  return true;
}
export function currentBin(row,meta,key) {
 const k=row.f?.[key]?.[0]
 return valid(meta.lastV)&&Number.isInteger(k)?k:null
}

function probability(result,active) {
 if (!result?.buckets?.length) return ''
 const base=result.base?.win
 const marker=valid(base)?`<s style="left:${100*base}%"></s>`:''
 const lines=result.buckets.map(b=>{
    const ok=valid(b.win)&&valid(b.lo)&&valid(b.hi)
    const span=ok?`<i style="left:${b.lo*100}%;width:${(b.hi-b.lo)*100}%"></i>`:''
    const dot=valid(b.win)?`<em style="left:${b.win*100}%"></em>`:''
    const tip=`${b.label}，上涨比例 ${pct(b.win)}，95% 区间 ${pct(b.lo)} 至 ${pct(b.hi)}，${num(b.ep,0)} 个独立事件`
    return `<li class="${b.k===active?'bin-active':''} ${b.enough===false?'bin-thin':''}" title="${esc(tip)}">
      <span>${esc(b.label)}</span><div>${marker}${span}${dot}</div><b>${pct(b.win)}</b>
      <small>${num(b.ep,0)} 次</small><span class="sr-only">95% 区间 ${pct(b.lo)} 至 ${pct(b.hi)}</span></li>`
 }).join('')
 return `<div class="section-line bin-head"><h4>各档上涨比例</h4><span>全部日子 ${pct(base)}</span></div>
 <ul class="bin-chart">${lines}</ul><p class="lib-muted">横线为 95% 区间，虚线为全部日子的上涨比例。空心点表示少于 3 个事件。${active!=null?'蓝底标记截止日所在档。':'截止日没有分档。'}</p>`
}
function statistics(r) {
 if(!r||!r.checks)return ''
 const ck=r.checks
 return `<details class="lib-explain"><summary>统计证据 · ${r.stars} 星 ${icon('down',14)}</summary>
 <div class="lib-stat"><div><small>秩相关</small><b>${num(r.ic,3,true)}</b></div><div><small>校正前 p</small><b>${num(r.p,4)}</b></div>
 <div><small>校正后 p</small><b>${num(r.p_adj,4)}</b></div></div>
 <p>按交易日计算，原检验用 Newey–West 修正。多重检验阈值为 10%。星级沿用公开研究，单看星级无法判断方向。</p>
 <p>样本内 ${num(r.is,3,true)}　样本外 ${num(r.oos,3,true)}　分界日 2021-12-31</p>
 <p>${Object.entries(r.sub||{}).map(([k,v])=>esc(k)+'　'+num(v,3,true)).join('　·　')}</p>
 <p>${Object.entries({evidence:'相关性证据',stable:'分段稳定性',oos:'样本外一致性',extreme:'极端档差异'}).map(([k,v])=>v+' '+(ck[k]==null?'—':ck[k]?'通过':'未通过')).join('　')}</p>
 </details>`
}

function histogram(items,key) {
  const unique=[...new Map(items.map(item=>[item[1].src,item])).values()]
  const cuts=[0,.05,.2,.4,.6,.8,.95,1]
  const buckets=Array.from({length:7},()=>[])
  let unranked=0
  for(const item of unique) {
    const pos=currentBin(item[1],item[2],key)
    if(item[1].kind==='pct' && Number.isInteger(pos) && buckets[pos])buckets[pos].push(item)
    else unranked++
  }
  const max=Math.max(1,...buckets.map(b=>b.length))
  return `<section class="spectrum"><div class="section-line"><h2>分位分布</h2><span>去重后 ${unique.length} 项</span></div>
    <div class="dist-plot">${buckets.map((bucket,i)=>`<div class="dist-bar ${i===0||i===6?'outer':''}"><b>${bucket.length}</b><i style="height:${100*bucket.length/max}px"></i><span>${num(cuts[i]*100,0)}–${num(cuts[i+1]*100,0)}%</span></div>`).join('')}</div>
    <p>按当前筛选统计，${unranked} 项为取值类或无当前分档。柱高为独立指标数。选择列表中的指标可查看口径与样本。</p></section>`
}

function curve(d,base,mode,lookback,unit) {
  const series=mode==='v'?d.v:d.p
  if(!Array.isArray(series)||!series.some(valid))return '<p class="lib-muted">此序列暂无有效历史。</p>'
  const start=lookback?Math.max(0,series.length-lookback):0,end=series.length-1
  const range=series.slice(start,end+1).filter(valid)
  if(!range.length)return '<p class="lib-muted">此时间范围没有数据，可切到全部历史。</p>'
  const fixed=mode==='p'||d.kind==='value'
  const min=fixed?0:Math.min(...range),max=fixed?1:Math.max(...range)
  const path=pulsePath(series,start,end,i=>(i-start)*500/Math.max(1,end-start),v=>max===min?66:121-112*(v-min)/(max-min))
  const fmt=v=>mode==='p'?pct(v):display(v,unit,d.labels)
  const first=base.cal[d.i0+start],last=base.cal[d.i0+end]
  return `<div class="lib-axis"><span>高 ${esc(fmt(max))}</span><span>低 ${esc(fmt(min))}</span></div>
    <svg class="lib-plot" viewBox="0 0 500 132" preserveAspectRatio="none" role="img" aria-label="${first} 至 ${last}，高 ${esc(fmt(max))}，低 ${esc(fmt(min))}，缺值处断开">
    <path d="M0 9H500 M0 65H500 M0 121H500" stroke="#2d4157" stroke-dasharray="4 5" fill="none"/>
    <path d="${path}" stroke="#79d5ff" stroke-width="1.6" stroke-linejoin="round" vector-effect="non-scaling-stroke" fill="none"/></svg>
    <div class="lib-axis"><span>${first}</span><span>${num(range.length,0)} 个读数</span><span>${last}</span></div>`
}
function bucketTable(result,active) {
  if(!result?.buckets?.length)return '<p class="lib-muted">暂无有效的未来收益样本。</p>'
  const p=x=>pct(x,2,true)
  const tr=(b,chosen)=>`<tr ${chosen?'class="current-bucket"':''}><td>${esc(b.label)}</td><td>${num(b.n,0)}</td><td>${num(b.ep,0)}</td><td>${pct(b.win)}</td><td>${p(b.median)}</td><td>${p(b.mean)}</td></tr>`
  return `<div class="scroll-table" tabindex="0" role="region" aria-label="分档后的历史表现"><table class="table"><thead><tr><th>分档</th><th>天数</th><th>事件</th><th>上涨比例</th><th>中位数</th><th>均值</th></tr></thead>
   <tbody>${result.buckets.map(b=>tr(b,b.k===active)).join('')}${result.base?tr({...result.base,label:'全部'},false):''}</tbody></table></div>
   <p class="lib-muted">天数为有效日，间隔超过 10 个交易日才另计独立事件。相邻收益可能重叠，未满持有期的记录不计入有效样本。</p>`
}

export async function mountLibrary(root, params = new URLSearchParams()) {
  let alive=true, selected=null, seq=0
  const state={target:params.get('target')==='EW'?'EW':'WA',horizon:['5','60'].includes(params.get('horizon'))?params.get('horizon'):'20',q:'',dim:'',star:'0',only:['hot','pending','sub'].includes(params.get('filter'))?params.get('filter'):'',density:'std',family:''}
  const {rows,meta,counts,asof}=await loadData('library')
  const all=Object.entries(rows).map(([id,r])=>[id,r,meta[id]])
  const opts=key=>[...new Set(Object.values(meta).map(m=>m[key]).filter(Boolean))].map(x=>`<option>${esc(x)}</option>`).join('')
  root.classList.add('library')
  root.innerHTML=`<div class="lib-controls">
    <label class="lib-search">搜索指标<input type="search" data-field="q" placeholder="输入编号或名称" autocomplete="off"></label>
    <button class="lib-more" type="button" aria-expanded="false">筛选选项 ${icon("down",14)}</button>
    <label>分类<select data-field="dim"><option value="">全部分类</option>${opts('dim')}</select></label>
    <label>维度<select data-field="family"><option value="">全部维度</option>${opts('l1')}</select></label>
    <label>状态<select data-field="only"><option value="">全部指标</option><option value="hot">极端档</option><option value="sub">替代或部分</option><option value="pending">待接入</option></select></label>
    <label>证据<select data-field="star"><option value="0">全部证据</option><option value="1">至少 1 星</option><option value="2">至少 2 星</option><option value="3">3 星</option></select></label>
    <label>期限<select data-field="horizon"><option value="5">5 日</option><option value="20" selected>20 日</option><option value="60">60 日</option></select></label>
    <label>标的<select data-field="target"><option value="WA">中证全指</option><option value="EW">等权全 A</option></select></label>
    <label>密度<select data-field="density"><option value="std">标准</option><option value="cmp">紧凑</option></select></label>
    <button type="button" data-action="clear">清除筛选</button></div>
    <div class="lib-summary" aria-live="polite"></div>
    <div class="lib-layout"><div class="lib-list" role="region" aria-label="指标列表"></div><aside class="lib-detail" aria-label="指标详情"></aside></div>`
  const $=s=>root.querySelector(s),list=$('.lib-list'),detail=$('.lib-detail')
  for(const k of ['only','target','horizon'])$('[data-field='+k+']').value=state[k]
  function sync(){
    if(!root.isConnected)return
    const qp=new URLSearchParams()
    if(selected)qp.set('id',selected)
    if(state.only)qp.set('filter',state.only)
    if(state.target!=='WA')qp.set('target',state.target)
    if(state.horizon!=='20')qp.set('horizon',state.horizon)
    history.replaceState(null,'','#lib'+(qp.size?'?'+qp:''))
  }
  const key=()=>state.target+'_'+state.horizon
  let visible=[]
  function summaryPanel() {
    const set=new Map()
    for(const [id,r,m] of visible){
      const f=r.f?.[key()]
      if(f?.[5]===2&&!set.has(r.src))set.set(r.src,[id,m,f])
    }
    const extreme=[...set.values()].sort((a,b)=>Math.abs(b[1].lastP-.5)-Math.abs(a[1].lastP-.5))
    detail.innerHTML=histogram(visible,key())+`<div class="lib-picks"><div class="section-line"><h2>极端读数</h2><span>当前筛选 · ${extreme.length} 项</span></div>
    <p>低端和高端分别取最低与最高 5%，要求该档至少 3 个历史事件。取值指标按触发条件判断。</p>
    ${extreme.length?extreme.slice(0,6).map(([id,m])=>`<button class="lib-pick" data-open="${id}"><span>${esc(m.name)}</span><b>${valid(m.lastP)?pct(m.lastP):'触发'}</b>${icon('right',14)}</button>`).join(''):'<p>当前筛选没有符合条件的极端读数。</p>'}
    </div>`
  }
  function renderList(){
    visible=all.filter(([id,r,m])=>matches(id,r,m,state)&&(!state.family||m.l1===state.family))
    const groups=new Map(),c=counts[key()]
    for (const item of visible) {
      const group=item[2].l1
      if(!groups.has(group))groups.set(group,[])
      groups.get(group).push(item)
    }
    const filters=['only','family','dim','star'].filter(k=>state[k]&&state[k]!=='0').length
    $('.lib-more').innerHTML='筛选选项'+(filters?' '+filters:'')+' '+icon('down',14)
    if(selected&&!visible.some(v=>v[0]===selected)){selected=null;seq++}
    const distinct=new Set(visible.map(v=>v[1].src)).size
    $('.lib-summary').innerHTML=`<div class="lib-totals"><button class="lib-highlight" data-action="hot" aria-pressed="${state.only==='hot'}">极端档 ${c.hot} 个独立指标</button><span>低端 ${c.hot_lo} · 高端 ${c.hot_hi} · 触发 ${c.hot-c.hot_lo-c.hot_hi}</span></div><span>全库独立 ${c.n} 项 · 筛选 ${visible.length} 项 · 去重 ${distinct} 项</span>`
    list.classList.toggle('lib-compact',state.density==='cmp')
    list.innerHTML=`<div class="lib-columns"><span>名称 / 编号</span><span>近 60 日</span><span>原值</span><span>分位</span><span>证据</span></div>`+([...groups].map(([group,items])=>
      `<section class="lib-group"><h2>${esc(group)} <span>${items.length}</span></h2>${items.map(([id,r,m])=>{
        const f=r.f?.[key()], hot=f?.[5]===2, label=valid(m.lastV)&&r.kind==='value'&&f?.[0]!=null?r.labels?.[f[0]]:null
        const tags=[r.src!==id?'复用 '+r.src:'', r.s!=='computed'?m.status_cn:'', hot?'极端':'',!valid(m.lastV)&&m.lastD?'截至 '+m.lastD:''].filter(Boolean)
        return `<button class="lib-card ${hot?'lib-hot':''}" data-open="${id}" aria-pressed="${selected===id}">
          <span class="lib-name"><strong>${esc(m.name)}</strong><small class="lib-code">${id}${tags.length?' · '+esc(tags.join(' · ')):''}</small></span>
          <span class="lib-miniline">${spark(m.pTrail?.some(valid)?m.pTrail:m.trail,{w:84,h:28})}</span>
          <span class="lib-value">${esc(display(m.lastV,r.unit,r.labels))}</span>
          <span class="lib-pct">${valid(m.lastP)?pct(m.lastP):esc(label||'—')}</span>
          <span class="lib-rating">${f?.[4]!=null?f[4]+' 星':'—'}</span></button>`
      }).join('')}</section>`).join('')||'<div class="lib-empty">没有匹配的指标。请改用较短的名称或清除筛选。</div>')
    if(!selected)summaryPanel()
  }
  function markSelection() {
    for(const card of list.querySelectorAll('[data-open]'))card.setAttribute('aria-pressed',String(card.dataset.open===selected))
  }
  let trace
  async function open(code,focus=true) {
    const r=Object.hasOwn(rows,code)?rows[code]:null,m=meta[code]
    if(!r){detail.innerHTML='<p role="alert">未找到该指标。</p><button data-action="close">返回列表</button>';return}
    selected=code;markSelection();sync()
    const request=++seq
    detail.innerHTML=`<p role="status">正在读取 ${esc(code)} 的历史数据…</p>`
    try {
      const [block,base]=await Promise.all([loadData('lib/'+r.src_g),loadData('lib/_base')])
      if(!alive||request!==seq||!root.isConnected)return
      const d=block[r.src], result=d.res?.[state.target]?.[state.horizon]
      const active=currentBin(r,m,key()),bucket=result?.buckets?.find(b=>b.k===active)
      const stale=m.lastD&&m.lastD!==asof
      const unit=r.unit
      const value=display(m.lastV,unit,r.labels)
      const src=r.src===code?'':`<p>此条复用 <button class="plainlink" data-open="${r.src}">${r.src}</button>，不重复计票。</p>`
      detail.innerHTML=`<div class="lib-detail-head"><div><span class="lib-code">${code} · ${esc(m.l2)}</span><h2 tabindex="-1">${esc(m.name)}</h2></div>
      <button type="button" data-action="close" class="sq" aria-label="关闭指标详情">${icon('close')}</button></div>
      <div class="lib-stat"><div><small>截止日原值</small><b>${esc(value)}</b></div><div><small>历史分位</small><b>${pct(m.lastP)}</b></div><div><small>末次有效日</small><b>${esc(m.lastD)}</b></div></div>
      <p class="lib-muted">${esc(m.status_cn)}${stale?' · 截止日无值，未用旧值补齐':''}</p>${src}
      <div class="lib-charts"><div class="section-line"><h3>历史走势</h3><div class="lib-switch"><select aria-label="曲线指标" data-curve><option value="v">原值</option>${d.p?.some(valid)?'<option value="p">历史分位</option>':''}</select>
      <select aria-label="走势范围" data-span><option value="60">60 日</option><option value="250">250 日</option><option value="0">全部</option></select></div></div><div class="lib-series"></div></div>
      <details class="lib-explain" open><summary>公式与来源 ${icon('down',14)}</summary>
      <p>${esc(m.status_cn)}　${esc(m.available)}</p>
      ${m.status==='substitute'?'<p class="lib-caution">显示替代读数。下方列出原定义，实际来源以替代说明为准。</p>':''}
      <p>${esc(m.formula_text||m.formula||d.formula_text||d.formula)}</p>
      ${m.formula?`<code>${esc(m.formula)}</code>`:''}<p>来源　${esc(m.source||d.source)}</p>
      <p>预设方向　${esc(m.direction)}</p><p>频率　${esc(m.freq)} · ${esc(m.pct_window||d.pct_window||'按取值判断')}</p>
      <p>覆盖　${esc(d.cover?.first)} 至 ${esc(d.cover?.last)} · ${num(d.cover?.n,0)} 个有效值</p>
      ${m.note?`<p>${esc(m.note)}</p>`:''}</details>
      <div class="lib-results"><h3>${state.target==='WA'?'中证全指':'等权全 A'} · ${state.horizon} 日后</h3>
      ${bucket?`<p>${esc(bucket.label)} · ${num(bucket.n,0)} 天 · ${num(bucket.ep,0)} 个事件 · 上涨比例 ${pct(bucket.win)}${bucket.enough===false?' · 样本偏少':''}</p>`:''}
      ${probability(result,active)}${bucketTable(result,active)}${statistics(result)}</div>
      <div class="lib-related"><h3>相关指标</h3>${(d.clusters||[]).slice(0,8).map(([id,corr])=>`<button data-open="${id}">${esc(meta[id]?.name||id)}　${num(corr,2)}</button>`).join('')||'<p>暂无相关记录</p>'}</div>`
      trace=()=>{$('.lib-series').innerHTML=curve(d,base,$('[data-curve]').value,+$('[data-span]').value,unit)}
      trace()
      detail.scrollTop=0
      if(focus) {
        if(document.activeElement!==document.body&&document.activeElement?.id!=='main')detail.querySelector('h2').focus({preventScroll:true})
        if(innerWidth<=900||detail.getBoundingClientRect().top>innerHeight-180)detail.scrollIntoView({block:'start'})
      }
    }catch{
      if(alive&&request===seq)detail.innerHTML=`<p role="alert">指标 ${esc(code)} 的历史数据读取失败。</p><button class="plainlink" data-open="${esc(code)}">重试</button><button class="plainlink" data-action="close">返回列表</button>`
    }
  }
  const update=e=>{
    const k=e.target.dataset.field
    if(!k)return
    state[k]=e.target.value
    renderList();sync()
    if(selected&&['target','horizon'].includes(k))open(selected,false)
  }
  root.addEventListener('input',e=>{if(e.target.type==='search')update(e)})
  root.addEventListener('change',e=>{
    if(e.target.matches('[data-span],[data-curve]'))trace?.()
    else if(e.target.type!=='search')update(e)
  })
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    if(btn.matches('.lib-more')){
      const on=$('.lib-controls').classList.toggle('show')
      btn.setAttribute('aria-expanded',String(on))
      return
    }
    if(btn.dataset.open){open(btn.dataset.open);return}
    if(btn.dataset.action==='close'){
      const old=selected;selected=null;seq++
      markSelection();summaryPanel();sync()
      const card=[...list.querySelectorAll('[data-open]')].find(x=>x.dataset.open===old)
      if(card)card.focus();else $('[data-field=q]').focus()
    }
    if(btn.dataset.action==='clear'||btn.dataset.action==='hot'){
      const only=btn.dataset.action==='hot'&&state.only!=='hot'?'hot':''
      Object.assign(state,{q:'',dim:'',star:'0',only,family:''})
      for(const k of ['q','dim','star','only','family'])$('[data-field='+k+']').value=state[k]
      renderList();sync()
      if(btn.dataset.action==='hot')$('[data-action=hot]').focus({preventScroll:true})
    }
  })
  renderList()
  if(params.get('id'))await open(params.get('id'))
  return ()=>{alive=false;seq++}
}
