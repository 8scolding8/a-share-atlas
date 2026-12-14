import { esc, pct, num, link, icon, cellNames } from './ui.js'
import { valid, ratio } from './engine.js'

export const formatPercent = value => pct(value)
export const selectedCell = params => /^[1-9]$/.test(params.get('cell') || '') ? Number(params.get('cell')) : 1
export const histogramBins = (dist, counts) => counts.map((count,i)=>({
  lo:+(dist.lo+i*dist.step).toFixed(8), hi:+(dist.lo+(i+1)*dist.step).toFixed(8), count
}))
const periods=['前段','后段']
const names=cellNames.map(n=>n.replaceAll(' ',''))
const metrics={share:'全历史占比',mean5:'5 日均值',mean20:'20 日均值',median20:'20 日中位数',win20:'20 日上涨比例'}
const signed=v=>pct(v,valid(v)&&v!==0&&Math.abs(v)<.00005?3:2,true)
const sum=a=>a.reduce((s,v)=>s+v,0)
const row=(ev,period,c)=>ev.cells[period].find(r=>r.cell===c)
const label=c=>c+' '+names[c]
const number=v=>num(v,0)
const small=v=>num(v,3)
const sig=v=>!valid(v)?'—':v<.001?'< 0.001':small(v)
function table(headers,body,caption) {
 return `<div class="mx-scroll" tabindex="0" role="region" aria-label="${esc(caption)}"><table class="table"><caption class="sr-only">${esc(caption)}</caption><thead><tr>${headers.map(x=>`<th scope="col">${esc(x)}</th>`).join('')}</tr></thead><tbody>
 ${body.map(cells=>`<tr>${cells.map((v,i)=>i?`<td>${esc(v)}</td>`:`<th scope="row">${esc(v)}</th>`).join('')}</tr>`).join('')}</tbody></table></div>`
}
function historyGrid(ev,cell,metric,M) {
 const values=names.slice(1).map((_,i)=>{
   if(metric!=='share')return row(ev,'后段',i+1)?.[metric]
   return M.c?.length?M.c.filter(c=>c===i+1).length/M.c.length:null
 })
 const current=M.c?.at(-1)??9,counts=M.c?.filter(c=>c===cell).length
 const heat=metric==='share',prob=metric==='win20'
 const display=heat||prob?formatPercent:signed
 const max=Math.max(.000001,...values.filter(valid).map(v=>Math.abs(v-(prob ? .5 : 0))))
 const selected=row(ev,'后段',cell)
 const tiles=values.map((v,i)=>{
   const rel=valid(v)?(v-(prob ? .5 : 0))/max:0
   return `<button class="mx-cell ${rel<0?'negative':''}" data-cell="${i+1}" aria-pressed="${i+1===cell}" aria-description="${label(i+1)}，${metrics[metric]}${current===i+1?'，截止日所在格':''}" style="--strength:${.04+.22*Math.abs(rel)}">
    <small>${i+1}</small>${current===i+1?'<i title="截止日所在格"></i>':''}<strong>${display(v)}</strong></button>`
 })
 const sample=periods.flatMap(p=>[5,20].map(h=>{
   const r=row(ev,p,cell)
   return [p,h+' 日',number(r?.days),number(r?.['n'+h]),signed(r?.['mean'+h]),signed(r?.['median'+h]),pct(r?.['win'+h])]
 }))
 return `<div class="mx-pair">
 <section class="shell mx-picker"><div class="section-line"><h2>状态矩阵</h2><select aria-label="矩阵指标" data-metric>${Object.entries(metrics).map(([k,v])=>`<option value="${k}" ${k===metric?'selected':''}>${v}</option>`).join('')}</select></div>
 <div class="mx-grid"><span></span><span>低温</span><span>常温</span><span>高温</span>
 ${['上行','走平','下行'].map((t,r)=>`<span>${t}</span>${tiles.slice(r*3,r*3+3).join('')}`).join('')}</div>
 <div class="mx-foot"><span>${heat?'全历史 · '+number(M.c?.length)+' 日':'后段 · 等权全 A'}　${prob?'以 50% 为分界':heat?'按天数计算':'按所选期限统计'}</span><button class="plainlink" data-now>回到第 ${current} 格</button></div></section>
 <section class="shell mx-sample"><div class="section-line"><h2>${label(cell)} · 历史样本</h2>${link('timeline?cell='+cell,'时间线高亮')}</div>
 <div class="mx-figures">
  <div><span>全历史天数</span><b>${number(counts)} <small>${M.c?.length?pct(counts/M.c.length):'—'}</small></b></div>
  <div><span>后段 20 日均值</span><b>${signed(selected?.mean20)}</b></div>
  <div><span>后段上涨比例</span><b>${pct(selected?.win20)}</b></div>
 </div>
 ${table(['分段','期限','状态天数','有效日','均值','中位数','上涨比例'],sample,'当前格的分段统计')}
 <p>全历史从 2007-03-07 开始，分段验证从 2015 年开始。按收益起点分段，前段部分收益跨入后段。等权全 A 逐日计算，未满期或缺值不计入。相邻收益会重叠。</p></section></div>`
}
function distribution(dist,cell) {
 const series=periods.map(p=>dist.cells[cell][p])
 const max=Math.ceil(Math.max(1,...series.flat())/2)*2
 const bars=histogramBins(dist,series[0])
 const labels=['前段','后段']
 const x=i=>i*100/bars.length
 const axis=[0,13,26,39,52]
 const sumText=series.map((r,i)=>`<span><i class="seg-${i}"></i>${periods[i]}　${sum(r)} 个有效日</span>`).join('')
 return `<section class="shell mx-dist"><div class="section-line"><h2>20 日收益分布</h2><div class="mx-key">${sumText}</div></div>
 <div class="mx-hist" role="img" aria-label="前后段收益分布，同一高度代表相同样本数，刻度上限 ${max} 个样本。区间计数可展开查看。">
  <div class="mx-y"><span>${max}</span><span>${max/2}</span><span>0</span></div>
  <div class="mx-bars">${bars.map((b,i)=>`<div class="mx-bin" title="${pct(b.lo)} 至 ${pct(b.hi)}，前段 ${b.count} 天，后段 ${series[1][i]} 天">${series.map((seq,j)=>`<i class="seg-${j}" style="height:${seq[i]/max*100}%"></i>`).join('')}</div>`).join('')}
   <div class="mx-x">${axis.map(i=>`<span style="left:${x(i)}%">${pct(dist.lo+i*dist.step,0)}</span>`).join('')}</div>
  </div></div>
  <p>横轴为收益率，每档 2 个百分点。纵轴为有效日数，两段使用同一刻度，零点竖线区分正负。</p>
  <details><summary>逐档核对样本数</summary>${table(['收益区间',...labels],bars.map((b,i)=>[pct(b.lo,0)+' 至 '+pct(b.hi,0),b.count,series[1][i]]),'收益区间计数')}</details></section>`
}
function transfers(ev,ovt,cell) {
 const pairs=periods.map(p=>ev.transition[p][cell-1]),total=pairs.map(sum)
 const rates=(i,p)=>total[p]?pairs[p][i]/total[p]:null
 const ordered=names.slice(1).map((_,i)=>i).filter(i=>pairs[1][i]||pairs[0][i]).sort((i,j)=>pairs[1][j]-pairs[1][i])
 const rows=names.slice(1).map((_,i)=>[label(i+1),...periods.flatMap((p,j)=>[pairs[j][i],pct(rates(i,j)),ovt?.[p]?.[cell-1]?.[i]??'—'])])
 return `<section class="shell mx-flow"><div class="section-line"><h2>离开第 ${cell} 格后</h2><span>后段共 ${total[1]} 次切换</span></div>
 <div class="mx-dest">${ordered.slice(0,4).map(i=>`<button data-cell="${i+1}"><span>${label(i+1)}</span><span class="mx-meter"><i style="width:${(rates(i,1)??0)*100}%"></i></span><b>${pairs[1][i]} 次</b><span>${pct(rates(i,1))}</span>${icon('right',14)}</button>`).join('')||'<p>本段无切换。</p>'}</div>
 <p>按后段切出次数排序。按日保持原格不计为切换。选取目的格可查看它的分布。</p>
 <details><summary>前后段的全部去向</summary>${table(['去向','前段次数','占比','涉及跨格','后段次数','占比','涉及跨格'],rows,'两段的切换去向')}<p>涉及跨格指切换当天或前一个交易日触发特别规则的切换。</p></details></section>`
}

export function groupStats(M,cell) {
 const types=['跨格确认','普通条件 · 观察','其余日期']
 return types.map((name,k)=>{
   const days=M.c.flatMap((c,i)=>c===cell&&(M.ov[i]?0:M.cf[i]===1?1:2)===k?[i]:[])
   const ret=days.map(i=>ratio(M.ew[i+20],M.ew[i])).filter(valid)
   const count=ret.length
   return {name,days:days.length,count,mean:count?sum(ret)/count:null,win:count?ret.filter(x=>x>0).length/count:null}
 })
}
function groups(ev,dist,M,cell){
 if(![3,9].includes(cell))return ''
 const fresh=M.c?groupStats(M,cell):[]
 const legacy=['经确认','未确认'].map((s,j)=>{
   const r=ev.semantic[(cell===3?0:2)+j]
   return ['旧版'+s,r.days,dist.group_n[cell][s],signed(r.mean20),pct(r.win20)]
 })
 return `<section class="shell mx-bridge"><div class="section-line"><h2>第 ${cell} 格的确认与观察</h2><span>全历史 · 20 个交易日</span></div>
 <div class="mx-halves"><div><h3>按当前规则分开</h3>
 ${table(['分组','天数','有效日','均值','上涨比例'],fresh.map(g=>[g.name,g.days,g.count,signed(g.mean),pct(g.win)]),'当前规则三组对照')}
 <p>当前仅跨格才确认。用公开等权指数点位复算当日至 20 日后的变化，点位保留一位小数，结果会有舍入差异。</p></div>
 <div><h3>旧版合并对照</h3>${table(['分组','天数','有效日','均值','上涨比例'],legacy,'原有确认对照')}
 <p>旧版把跨格与普通条件合并。${cell===9?'81 天中有 4 天尚未满 20 日，均值和上涨比例的分母是 77。':'旧版 65 个确认日中有 12 个跨格日，另 53 天仅作观察。'}</p></div></div></section>`
}
function matrixView({ev,dist,ovt},cell,metric,M) {
 return historyGrid(ev,cell,metric,M)+`<div class="mx-pair mx-bottom">${distribution(dist,cell)}${transfers(ev,ovt,cell)}</div>`+groups(ev,dist,M,cell)
}
function figure(n,v,s) {
 return `<div><span>${n}</span><b>${esc(v)}</b><small>${s}</small></div>`
}
// Group by signal day, then require both ends of the return to be inside the period.
export function closedPeriod(M,[start,end],h){
 const rows=Array.from({length:9},()=>({cross:0,returns:[]}))
 M.date.forEach((day,i)=>{
   if(day<start||day>end)return
   const r=rows[M.c[i]-1]
   if(!M.date[i+h]||M.date[i+h]>end){r.cross++;return}
   const v=ratio(M.ew[i+h],M.ew[i])
   if(valid(v))r.returns.push(v)
 })
 return rows.map(({cross,returns:v})=>({cross,count:v.length,mean:v.length?sum(v)/v.length:null}))
}
function boundaryCheck(ev,M){
 if(!M.date)return ''
 const a=closedPeriod(M,ev.train,5),b=closedPeriod(M,ev.train,20)
 const rows=ev.cells.前段.map((r,i)=>[label(r.cell),r.days,a[i].count,signed(r.mean5),signed(a[i].mean),b[i].count,signed(r.mean20),signed(b[i].mean)])
 return `<details><summary>剔除跨期样本后，结论会变吗？</summary>
 <p>第 1 格的 20 日均值从 ${signed(ev.cells.前段[0].mean20)} 变为 ${signed(b[0].mean)}。原有 ${ev.cells.前段[0].days} 日，剔除 ${b[0].cross} 个跨期样本后还剩 ${b[0].count} 日。</p>
 ${table(['格位','原天数','5 日留存','5 日原值','5 日重算','20 日留存','20 日原值','20 日重算'],rows,'前段剔除跨期样本的均值对照')}
 <p>仅保留起止日期都在前段的收益，用公开等权全 A 点位重算。原值精度更高，末位可能略有差异。此表单独检查边界，未重新拟合参数或替换上方秩相关。</p></details>`
}
function evalView({ev,variants,dist,ovt},M) {
 const info=periods.flatMap(p=>[5,20].map(h=>{
   const x=ev.info[p][h], a=x.within_base
   return [p,h+' 日',small(x.eta2_model),small(x.eta2_base),small(a['60日线上']?.eta2),small(a['60日线下']?.eta2),sig(x.p_model),sig(x.p_base)]
 }))
 const base=periods.flatMap(p=>ev.base[p].map(r=>[p,r.state,r.days,signed(r.mean5),signed(r.mean20),pct(r.win20)]))
 const stability=Object.entries(ev.stability).flatMap(([k,v])=>['前段','后段','全段'].map(p=>{
    const r=v[p];return [k,p,r.switches,num(r.per_year),num(r.mean_days),num(r.median_days),r.flip_back_5d]
 }))
 const oos=[5,20].map(h=>{const r=ev.oos_ic[h];return [h+' 日',num(r.ic_model,3,true),num(r.ic_base,3,true),r.n]})
 const g=ev.sensitivity, tr=g.test
 const change=ev.cells.前段.map((r,i)=>[r,ev.cells.后段[i]])
 const opposite=change.filter(([a,b])=>a.mean20*b.mean20<0)
 const high=Math.max(...change.flatMap(pair=>pair.map(r=>Math.abs(r.mean20))))
 const trace=change.map(pair=>`<a class="mx-shift" href="#grid?cell=${pair[0].cell}"><span>${label(pair[0].cell)}</span>
 ${pair.map((r,i)=>`<span class="mx-versus"><i class="seg-${i}" style="left:${50+Math.min(0,r.mean20)*50/high}%;width:${Math.abs(r.mean20)*50/high}%"></i></span><b>${signed(r.mean20)}</b>`).join('')}</a>`).join('')
 const sem=ev.semantic.map((r,i)=>[i===4?'底部修复':(i<2?'第 3 格':'第 9 格')+(i%2?' · 未确认':' · 经确认'),r.days,r.episodes,i===4?0:dist.group_n[i<2?3:9][i%2?'未确认':'经确认'],signed(r.mean5),signed(r.mean20),pct(r.win20)])
 const t=(i,name)=>variants?.[i]?table(variants[i][0],variants[i].slice(1),name):'<p>此版本未载入对应表格。</p>'
 const transitions=periods.map(p=>`<h3>${p}</h3>${table(['切出格',...names.slice(1).map((_,i)=>'→ '+(i+1))],ev.transition[p].map((arr,j)=>[label(j+1),...arr.map((n,k)=>ovt?.[p]?.[j]?.[k]?n+' ('+ovt[p][j][k]+')':n)]),p+'切换矩阵')}`).join('')
 const shiftRows=change.map(([a,b])=>[label(a.cell),a.days,b.days,signed(a.mean5),signed(b.mean5),signed(a.mean20),signed(b.mean20),pct(a.win20),pct(b.win20)])
 return `<div class="mx-eval">
 <div class="mx-duo">
 <section class="shell mx-comparison"><div class="section-line"><h2>同一格位，两个阶段</h2><span>等权全 A · 20 日均值</span></div>
 <div class="mx-shift mx-columns"><span>趋势 · 温度</span><span><i class="seg-0"></i>前段</span><span><i class="seg-1"></i>后段</span></div>${trace}
 <p>横向零点居中，两段等比例。点击某行可查看对应格位的分布与天数。</p></section>
 <section class="shell mx-read"><h2>前段结果能否延续到后段</h2>
 <div class="mx-figures">${figure('均值反向',opposite.length+' / 9','前后段符号改变') + figure('后段秩相关',num(ev.oos_ic[20].ic_model,3,true),'20 日 · 有效 '+number(ev.oos_ic[20].n)+' 日')}</div>
 <p>第 ${opposite.map(pair=>pair[0].cell).join('、')} 格的平均收益方向发生变化。分组能区分部分历史差异，用前段均值预测后段的排序能力仍弱。</p>
 <h3>以前段均值预测后段</h3>${table(['期限','九格秩相关','均线基准','有效日'],oos,'跨段秩相关')}
 <p>基准仅区分 60 日线上与线下。日度收益重叠。原研究按起点分段，前段最后 20 个交易日的 20 日收益跨入 2020 年，两段没有完全隔离。</p>
 ${boundaryCheck(ev,M)}</section>
 </div>
 <section class="shell mx-notebook"><h2>验证明细</h2>
 <details open><summary>趋势的 20 日与 60 日版本</summary>
 <p>对照区间从 2007-08-01 开始，拐点按加权全 A 反向变动 15% 确定。现行版本用 20 日线与原常数。前段寻优常数只作研究，未应用。</p>${t(0,'趋势版本的滞后与表现')}
 <details><summary>39 个拐点的转档滞后</summary><p>单位为交易日。历史顶底需要事后识别。</p>${t(1,'各转折点比较')}</details>
 <details><summary>映射常数的前十组</summary><p>共搜索 320 组，先按原版的前段切换频率限制筛选，再用分组解释比例排序。</p>${t(2,'映射常数的前十组')}</details></details>
 <details><summary>前后段收益与 60 日均线基准</summary>${table(['格位','天数·前','天数·后','5 日·前','5 日·后','20 日·前','20 日·后','上涨比例·前','上涨比例·后'],shiftRows,'九格未来收益')}
 <p>比较各格的 5 日、20 日均值及 20 日上涨比例。均线基准独立保留 60 日定义。</p>
 ${table(['分段','基准状态','天数','5 日均值','20 日均值','20 日上涨比例'],base,'两段均线基准')}
 <h3>九格的增量信息</h3><p>η² 衡量分组解释的收益变异比例。线上、线下两列分别在基准分组内比较九格。p 值保留原检验结果。</p>
 ${table(['分段','期限','九格 η²','基准 η²','线上 η²','线下 η²','九格 p','基准 p'],info,'分组解释比例')}</details>
 <details><summary>前段选参，后段检验</summary>
 <p>在 ${g.n_grid} 组中，先要求前段年均切换不多于原方案，再按 20 日 η² 选优。前段首位为阈值带 ×${g.best.g}、映射常数 ×${g.best.m}、趋势 ${g.best.kt} 日、温度 ${g.best.km} 日。观察后段后继续择参会引入样本选择偏差。</p>
 ${table(['方案','前段 η²','后段 η²','前段年切换','后段年切换'],[['现行',small(g.orig_train.eta2),small(tr.orig.eta2),num(g.orig_train.sw),num(tr.orig.sw)],['候选',small(g.best.eta2_train),small(tr.best.eta2),num(g.best.sw_train),num(tr.best.sw)]],'前后段对照')}
 ${table(['阈值带倍数','映射倍数','趋势确认天数','温度确认天数','前段 η²','前段年切换'],g.grid.map(r=>[r.g,r.m,r.kt,r.km,small(r.eta2_train),num(r.sw_train)]),'留存的参数组')}</details>
 <details><summary>确认分组与底部修复</summary><p>旧版 cf=1 包含正式跨格和普通辅助确认。当前正式确认仅取跨格条件，旧有辅助条件降为观察。旧版底部修复采用 20 日回看，零触发无法评价收益。</p>
 ${table(['旧版分组','天数','段数','20 日有效','5 日均值','20 日均值','20 日上涨比例'],sem,'原有确认与底部修复')}
 <div class="mx-links">${link('grid?cell=3','第 3 格分组')+link('grid?cell=9','第 9 格分组')}</div></details>
 <details><summary>切换稳定性与转移矩阵</summary>
 <p>持续时间以交易日计。五日切回指离开后五个交易日内返回原格的次数。全段从 2007-03-07 起。</p>
 ${table(['规则','区间','切换','每年','平均持续','持续中位数','五日切回'],stability,'切换稳定性')}
 <p>下表为切出次数，括号内为涉及跨格的次数。按有数据的行计算，两段切换分布的平均总变差距离为 ${small(ev.transition.drift.mean_tvd)}。</p>${transitions}</details>
 <details><summary>关键时点</summary><p>日期按公开事件表保留。点击可回到时间线，按当前规则查看当天状态。</p>
 <div class="mx-links">${(M.keys||[]).map(k=>link('timeline?date='+k.date,esc(k.date+'　'+k.note))).join('')}</div></details>
 </section></div>`
}
export async function mountMatrix(root,params,M) {
 let data
 try {
   const response=await fetch(new URL('./data/evidence.json',import.meta.url))
   if(!response.ok)throw Error('HTTP '+response.status)
   data=await response.json()
   if(data.ev?.last!=='2026-12-11'||data.dist?.h!==20||data.dist?.n!==52||data.variants?.length!==3)throw Error('快照版本不符')
 }catch(e){
   root.innerHTML=`<div class="mx-error" role="alert">历史证据加载失败 · ${esc(e.message)} <button type="button" class="plainlink" data-retry>重新读取</button></div>`
   root.querySelector?.('[data-retry]')?.addEventListener('click',()=>mountMatrix(root,params,M))
   return
 }
 let cell=params.has('cell')?selectedCell(params):M.c?.at(-1)??9
 let metric=Object.hasOwn(metrics,params.get('metric'))?params.get('metric'):'share'
 const tab=params.get('tab')==='eval'?'eval':'matrix'
 function render(){
   const ev=data.ev
   root.innerHTML=`<div class="mx-workspace"><h1 class="sr-only">${tab==='matrix'?'状态矩阵':'模型验证'}</h1>
   <div class="mx-meta"><span>前段　${esc(ev.train.join(' 至 '))}</span><span>后段　${esc(ev.test.join(' 至 '))}</span><span>公开研究 · 历史对照</span></div>
   ${tab==='matrix'?matrixView(data,cell,metric,M):evalView(data,M)}</div>`
 }
 function change(control,fromFlow=false) {
   render()
   if(typeof history!=='undefined')history.replaceState(null,'','#grid?cell='+cell+'&metric='+metric)
   root.querySelector(control)?.focus({preventScroll:true})
   if(fromFlow)root.querySelector('.mx-picker')?.scrollIntoView({block:'start'})
 }
 root.addEventListener('click',e=>{
   const b=e.target.closest('[data-cell],[data-now]')
   if(!b||!root.contains(b))return
   cell=b.hasAttribute('data-now')?M.c.at(-1):Number(b.dataset.cell)
   change('[data-cell="'+cell+'"]',!!b.closest('.mx-dest'))
 })
 root.addEventListener('change',e=>{
   if(e.target.matches('[data-metric]')&&Object.hasOwn(metrics,e.target.value)){
     metric=e.target.value;change('[data-metric]')
   }
 })
 render()
}
