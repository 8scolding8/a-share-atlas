import { num, pct, esc, icon, data as loadData } from './ui.js'

const BASE = 'https://github.com/8scolding8/a-share-market-state/blob/57d3b08d2a60e0d3f1f358eaad9da61c1309f25f/docs/lowfreq/'
export function sourceUrl(name) {
  return /^[^/\\\x00-\x1f]+[.](?:md|csv|png|json)$/.test(name) ? BASE+encodeURIComponent(name) : null
}
const link=name=>sourceUrl(name)?`<a href="${sourceUrl(name)}" target="_blank" rel="noopener noreferrer">${esc(name)} ${icon('out',12)}</a>`:''
export function displayValue(v) {return v==null||v===''?'—':String(v)}
export function filterSignals(rows, {query='', type='', direction=''}={}) {
  const q=query.trim().toLowerCase()
  return rows.filter(row=>(!type||row.类型===type)&&(!direction||row.方向===direction)&&(!q||Object.values(row).some(v=>String(v??'').toLowerCase().includes(q))))
}
export function eventSummary(rows) {
 return ['底','顶','组合'].map(key=>{
    const batch=rows.filter(r=>key==='组合'?r.类型==='组合':r.类型==='单'&&r.方向===key)
    return [batch.filter(r=>r.近20日到过阈值==='True').length,batch.length]
 })
}
const number=v=>v===''||v==null||!Number.isFinite(Number(v))?null:Number(v)
export function fieldValue(k,v) {
 if(v==='True')return '是'
 if(v==='False')return '否'
 const x=number(v)
 if(x===null)return displayValue(v)
 if(k==='整体校正p')return num(x,4)
 if(/期望÷/.test(k))return num(x,2)
 if(/胜率|失败率|相似度/.test(k))return pct(x,2)
 if(/下界|期望|盈利|亏损|不利|结果|最差|贡献|超额|带方向|相对阈值/.test(k))return pct(x,2,true)
 return String(Number(x.toPrecision(6))).replace('-','−')
}
function field(k,v,label=k) {
 const result=fieldValue(k,v)
 return `<div${result.length>26?' class="ev-long"':''}><dt>${esc(label)}</dt><dd>${esc(result)}</dd></div>`
}
function rows(arr) {
 return arr.length?arr.map(row=>`<dl class="ev-fields">${Object.entries(row).map(([k,v])=>field(k,v)).join('')}</dl>`).join(''):'<p class="ev-empty">这项研究暂无对应记录。</p>'
}
function summary(data) {
 const counts=eventSummary(data.monitor)
 return `<div class="ev-overview">
 <section class="ev-recent"><h2>近 20 个交易日触及阈值</h2>
 <div>${counts.map(([a,n],i)=>`<div class="ev-band">
    <div>${['底部单项','顶部单项','组合观察'][i]}<strong>${a}<small> / ${n}</small></strong></div>
    <div class="ev-ticks" aria-hidden="true" style="--count:${n}">${Array.from({length:n},(_,j)=>`<i class="${j<a?'filled':''}"></i>`).join('')}</div></div>`).join('')}</div></section>
 <aside class="ev-caution">${icon('warn',18)}<div><h2>只作独立观察</h2><p>单项样本偏少，多重检验校正后结果不显著。组合有筛选偏差。这里的读数不改变市场格位。</p></div></aside>
 </div>`
}
function comparison(p) {
 if(!p)return '<p class="ev-empty">暂无收益风险记录。</p>'
 const groups=['期望','保守下界','平均最大不利']
 const max=Math.max(.01,...groups.flatMap(g=>[60,120].map(n=>Math.abs(number(p[g+n])??0))))
 const bar=(g,h)=>{
   const value=number(p[g+h])
   const w=value===null?0:Math.abs(value)/max*50
   return `<div class="ev-line"><span><i class="bar-${h}" style="left:${value<0?50-w:50}%;width:${w}%"></i></span><b>${pct(value,2,true)}</b></div>`
 }
 return `<div class="ev-compare">
 <div class="ev-head"><h3>历史收益与风险</h3><span class="ev-horizon"><i class="bar-60"></i>60 日<i class="bar-120"></i>120 日</span></div>
 <div class="ev-samples">${[60,120].map(h=>{
    const n=number(p['n'+h]),win=number(p['胜率'+h])
    const count=n!==null&&win!==null?Math.round(n*win):null
    return `<div><span>${h} 日方向胜率</span><b>${pct(win)}</b><small>胜 ${num(count,0)} / 满期 ${num(n,0)} 次</small></div>`
 }).join('')}</div>
 <div class="ev-scale"><span></span><div><span>−${pct(max)}</span><span>0</span><span>+${pct(max)}</span></div><span></span></div>
 ${groups.map((g,i)=>`<div class="ev-lines"><span>${['期望收益','保守下界','平均最大不利'][i]}</span><div>${bar(g,60)}${bar(g,120)}</div></div>`).join('')}
 <p class="ev-note">底部按上涨、顶部按下跌计胜。校正 p 值与样本数需合看，尚未满期的结果保留为「—」。</p>
 <dl class="ev-fields ev-metrics">${field('n60',p.n60,'满期 n60')+field('n120',p.n120,'满期 n120')+field('整体校正p',p.整体校正p,'整体校正 p')}</dl>
 </div>`
}

export async function mountEvents(root,params=new URLSearchParams()) {
 const data=await loadData('events'), all=data.monitor
 if (!root.isConnected) return
 const requested=params.get('signal')
 const state={query:'',type:'',direction:'',selected:requested||'B26'}
 root.innerHTML=`<section class="ev-page" aria-label="低频信号研究">${summary(data)}
 <div class="ev-workspace">
 <section class="ev-browser" aria-labelledby="ev-list-title">
 <div class="ev-head"><h2 id="ev-list-title">信号目录</h2><span data-count aria-live="polite"></span><button class="plainlink" type="button" data-reset>重置筛选</button></div>
 <div class="ev-filters"><input type="search" data-search aria-label="搜索低频信号" placeholder="编号、条件或环境">
 <select aria-label="类型" data-type><option value="">全部类型</option><option value="单">单项</option><option value="组合">组合</option></select>
 <select aria-label="方向" data-direction><option value="">全部方向</option><option value="底">底部</option><option value="顶">顶部</option></select></div>
 <div class="ev-list" data-list></div></section>
 <section class="ev-detail" aria-labelledby="ev-detail-title"><div data-detail></div></section></div>
 <details class="ev-sources"><summary>完整研究资料 · ${data.files.length} 份公开文件</summary>
 <p>对应公开快照 57d3b08，点击在 GitHub 查看原文或下载。</p><div class="ev-files">${data.files.map(link).join('')}</div></details></section>`
 const $=q=>root.querySelector(q), list=$('[data-list]'),detail=$('[data-detail]'), count=$('[data-count]')
 const sorted=[...all].sort((a,b)=>Number(b.当前已到==='True')-Number(a.当前已到==='True')||Number(b.近20日到过阈值==='True')-Number(a.近20日到过阈值==='True')||Number(b.类型==='单')-Number(a.类型==='单')||Number(b.保守下界120)-Number(a.保守下界120))
 function renderDetail() {
   const item=all.find(row=>row.编号===state.selected)
   if(!item){detail.innerHTML='<h2 id="ev-detail-title">暂无匹配结果</h2><p class="ev-note">试试缩短关键词或重置筛选。</p>';return}
   const perf=data.performance.find(row=>row.编号===item.编号)
   const tracking=data.tracking.filter(row=>row.编号===item.编号)
   const risks=data.risks.filter(row=>row.方向===item.方向)
   const similar=data.similar.filter(row=>row.方向===item.方向&&String(row.事件到位||'').split(/[、,，\s]+/).includes(item.编号))
   const current=item.当前已到==='True', single=item.类型==='单'
   const fmt=v=>item.编号==='B26'?pct(number(v),2):fieldValue('读数',v)
   const actual=single?`<div class="ev-stat"><span>最新读数</span><b>${esc(fmt(item.最新读数))}</b><small>${esc(displayValue(item.读数日期))}</small></div>
     <div class="ev-stat"><span>触发阈值</span><b>${esc(item.方向侧)} ${esc(fmt(item.阈值))}</b><small>${esc(displayValue(item.可得))}</small></div>`:
     `<div class="ev-stat"><span>成员读数</span><strong>${esc(displayValue(item.成员状态))}</strong><small>「且」要求最近 10 个交易日内都出现过，「或」取任一项。</small></div>`
   detail.innerHTML=`<div class="ev-head ev-detail-head">
   <div><p class="ev-id">${esc(item.编号)}　${item.方向==='底'?'底部':'顶部'} · ${single?'单项':'组合'}</p><h2 tabindex="-1" id="ev-detail-title">${esc(item.条件)}</h2></div>
   <span class="ev-state ${current?'reached':''}">${current?'已触及阈值':item.当前已到==='False'?'未触及阈值':'读数缺失'}</span></div>
   <div class="ev-now">${actual}<div class="ev-stat"><span>最近一段起点</span><b>${esc(displayValue(item.最近一次触发段的首日))}</b><small>近 20 日触及　${fieldValue('近20日到过阈值',item.近20日到过阈值)}</small></div></div>
   ${comparison(perf)}
   <div class="ev-disclosures">
   <details><summary>样本外跟踪 <span>${tracking.length} 条</span></summary>${rows(tracking)}</details>
   <details><summary>统计方法与完整读数</summary>
   <p>60 日内的多次触发合为一段，按触发次日收盘计算，收益标的为中证全指，2005 年前接上证综指。期望收益为带方向的平均收益。保守下界对盈利封顶后扣除同类市场环境的平均值，按 n ÷ (n + 5) 收缩，取 2,000 次重复抽样的第 20 百分位。</p>
   <p>“失败”定义为 120 日亏损，或其间最大不利幅度超过 15%。单项校正 p 值来自同方向候选的整体检验。空值不参与比较。</p>
   ${rows([item])}${perf?rows([perf]):''}</details>
   <details><summary>失效条件 <span>同方向 · ${risks.length} 条</span></summary>${rows(risks)}</details>
   <details><summary>相似事件 <span>本编号 · ${similar.length} 条</span></summary>${rows(similar)}</details></div>
   <div class="ev-footer"><button class="plainlink" data-return>返回目录</button>
   ${link('触发明细.csv')} ${link('样本外跟踪.csv')} ${link('第三步检验.md')}</div>`
   $('[data-return]').onclick=()=>list.querySelector('[aria-pressed=true]')?.focus()
 }
 const pick=()=>{if(!root.isConnected)return
   const title=$('#ev-detail-title')
   title?.focus({preventScroll:true})
   if(innerWidth<=850||detail.getBoundingClientRect().top<0)detail.scrollIntoView({block:'start'})
 }
 function renderList(reset=false) {
   const filtered=filterSignals(sorted,state)
   if(!filtered.some(row=>row.编号===state.selected))state.selected=filtered[0]?.编号||''
   count.textContent=`${filtered.length} / ${all.length} 项`
   list.innerHTML=filtered.length?filtered.map(item=>{
    const touched=item.当前已到==='True'
    const tag=touched?'已触及':item.当前已到!=='False'?'缺读数':item.近20日到过阈值==='True'?'近 20 日触及':'未触及'
    return `<button type="button" class="ev-row" data-id="${esc(item.编号)}" aria-pressed="${item.编号===state.selected}">
      <span class="ev-row-id">${esc(item.编号)} <small>${esc(item.方向)} · ${esc(item.类型)}</small></span>
      <span class="ev-row-condition">${esc(item.条件)}</span>
      <span class="ev-row-status ${touched?'reached':''}">${tag}</span></button>`
   }).join(''):'<p class="ev-empty">没有匹配的信号，请调整或重置筛选。</p>'
   if(reset){
     list.scrollTop=0
     history.replaceState(null,'',state.selected?'#lowfreq?signal='+encodeURIComponent(state.selected):'#lowfreq')
   }
   renderDetail()
 }
 for(const [control,key] of [['search','query'],['type','type'],['direction','direction']]){
   $('[data-'+control+']').addEventListener(control==='search'?'input':'change',e=>{state[key]=e.target.value;renderList(true)})
 }
 $('[data-reset]').onclick=()=>{
   Object.assign(state,{query:'',type:'',direction:'',selected:'B26'})
   for(const k of ['search','type','direction'])$('[data-'+k+']').value=''
   renderList(true)
 }
 list.onclick=e=>{
   const b=e.target.closest('button[data-id]')
   if(!b)return
   state.selected=b.dataset.id
   for(const row of list.children)row.setAttribute('aria-pressed',String(row===b))
   renderDetail();pick()
   history.replaceState(null,'','#lowfreq?signal='+encodeURIComponent(state.selected))
 }
 renderList()
 if(requested&&requested===state.selected)pick()
}
