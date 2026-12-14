import {grade,measure} from './levels.js'
import {chartData,levels,valid} from './engine.js'
import {data,link,esc,num,pct,icon} from './ui.js'
import {makeChart} from './plots.js'

// Public four-category roster. Reverse the specified tails once, before ranking.
export const roster=[
  Array.from({length:16},(_,i)=>'OS-01-'+String(i+5).padStart(2,'0')),
  ['01','02','03','05'].map(k=>'OS-02-'+k),
  ['01','02','03','04'].map(k=>'OS-03-'+k),
  ['02','03','04','06'].map(k=>'OS-04-'+k)
]
const reverse=new Set(['OS-02-02','OS-02-03','OS-03-01','OS-03-02','OS-03-03',...roster[3]])
export function memberships(meta) {
  return roster.map(group=>group.map(id=>{
    const m=meta[id], reversed=reverse.has(id)
    return {id,name:m.name,p:valid(m.lastP)?reversed?1-m.lastP:m.lastP:null,reversed}
  }).sort((a,b)=>(a.p??2)-(b.p??2)))
}
const table=(name,cols,rows)=>`<div class="scroll-table" tabindex="0" role="region" aria-label="${name}"><table class="table"><thead><tr>${cols.map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(c=>'<td>'+c+'</td>').join('')}</tr>`).join('')}</tbody></table></div>`

export async function mountOversold(root,params,M) {
  const [D,lib]=await Promise.all([data('oversold'),data('library')])
  const groups=memberships(lib.meta), last=D.dates.length-1
  let selected=D.dates.indexOf(params.get('date'))
  if(selected<0)selected=last
  const official=grade(D), $=s=>root.querySelector(s)
  const initial={tail:.05,ext:.01,x:5}
  let settings={...initial}, L=official, target='WA', horizon=20, chart
  let a=0,b=last
  const isTrial=()=>settings.x!==5||settings.tail!==.05||settings.ext!==.01
  root.innerHTML=`<section class="shell os-review">
   <div class="os-today"></div>
   <div class="category-overview"></div>
  </section>
  <details class="shell roster"><summary>逐项查看 28 个指标 <span>固定快照 · 2026-12-11 ${icon('down',15)}</span></summary>
   <p class="desc">统一为分位越低越接近超跌。反向项用 1 减原分位。下表固定显示截止日，历史和试算在下方图表中查看。</p>
   <div class="os-categories">${groups.map((g,i)=>`<section><h3>${D.catName[D.cats[i]]} <span>${g.length} 项</span></h3>${g.map(v=>`<a class="os-item ${valid(v.p)&&v.p<=.05?'tail-hit':''}" href="#lib?id=${v.id}"><span>${esc(v.name)}<small>${v.id} ${v.reversed?'· 反向':''}</small></span><b>${pct(v.p)}</b>${icon('right',14)}</a>`).join('')}</section>`).join('')}</div>
   <p class="desc">A/D 线位置与跌停家数没有可用分位，放量倍数未限定跌市方向，三项不纳入。等权和加权的价格项较多，指标票数不能当作独立统计证据。</p></details>
  <section class="os-lab">
   <div class="section-line"><h2>历史试算</h2><span class="trial-status" role="status"></span></div>
   <div class="trial">
    <label>常规尾部<select data-setting="tail"><option value="0.05">5%</option><option value="0.1">10%</option></select></label>
    <label>极端尾部<select data-setting="ext"><option value="0.01">1%</option><option value="0.02">2%</option></select></label>
    <label>三级至少<select data-setting="x">${D.cfg.xs.map(x=>`<option value="${x}" ${x===5?'selected':''}>${x} 项</option>`).join('')}</select></label>
    <button type="button" class="restore" data-restore>${icon('reset',15)} 恢复现行</button>
   </div>
   <div class="trial-desc"></div>
   <div class="shell os-chart"></div>
  </section>
  <section class="shell os-samples"><div class="section-line"><h2>触发之后的表现</h2>
   <div class="perf-picks"><select data-target aria-label="收益标的"><option value="WA">中证全指</option><option value="EW">等权全 A</option></select>
    <select data-horizon aria-label="收益期限"><option value="20">20 日</option><option value="60">60 日</option></select></div></div>
   <div class="samples"></div>
  </section>
  <section class="shell os-compare"><div class="section-line"><h2>三级门槛对照</h2><button type="button" class="plainlink" data-compare>展开全部门槛 ${icon('down',15)}</button></div><div class="compare-out"></div></section>
  <div class="data-credit">股债性价比仅作参照。试算只改变这页的统计，离开页面后恢复现行。${link('method','样本与口径')}</div>`
  function showDay(i) {
    selected=i
    const c=official.counts.map(s=>s[i]), count=c.filter((v,j)=>j<3&&v>0).length
    const rating=official.lv[i], tail=official.ne[i]
    const top=official.counts.map((s,j)=>[D.catName[D.cats[j]],s[i]]).filter(([,v])=>v>0).map(([name,v])=>name+' '+v+' 项').join('、')
    $('.os-today').innerHTML=`<div class="os-lead"><h2>${levels[rating]}</h2><span>${D.dates[i]} · 现行</span></div>
    <p>${top?top+'进入 5% 尾部。':'各类均未进入 5% 尾部。'}进入 1% 尾部的有 <b>${tail}</b> 项。</p>
    <div class="ladder">${[['一级','任一类至少 2 项进入 5% 尾部',Math.max(...c),2],['二级','价格、广度、波动各有 1 项进入 5%',count,3],['三级','至少 5 项进入 1% 尾部',tail,5]].map(([k,desc,n,threshold])=>`<div class="${n>=threshold?'met':''}"><span>${k}</span><span>${desc}</span><b>${n} / ${threshold}</b></div>`).join('')}</div>`
    $('.category-overview').innerHTML=`<div class="cat-head"><span>参与类别</span><span>指标数量</span><span>进 5%</span><span>进 1%</span></div>
      ${c.map((n,j)=>`<div class="cat-row"><span>${D.catName[D.cats[j]]}</span><span class="dot-row" role="img" aria-label="${roster[j].length} 项">${roster[j].map((_,k)=>`<i class="${k<n?'hit':''}"></i>`).join('')}<b>${roster[j].length}</b></span><b class="${n?'tail-hit':''}">${n}</b><b>${official.extCounts[j][i]}</b></div>`).join('')}
     <p class="desc">同日取满足的最高级别，不用综合分位和右侧确认。早期可用个数可能少于 28 项。</p>`
    $('.trial-desc').innerHTML=`<span>${D.dates[i]} · ${isTrial()?'试算':'现行'} <b>${levels[L.lv[i]]}</b></span><span>进入 ${pct(settings.ext,0)} 尾部 <b>${L.ne[i]}</b> 项</span>${isTrial()?`<span>现行对照 · ${levels[rating]}</span>`:''}`
    $('.trial-status').textContent=isTrial()?'试算中 · 不改变现行判定':'现行门槛'
    $('[data-restore]').disabled=!isTrial()
  }
  function samples() {
    const sample=measure(D,L,{start:a,end:b,target,horizon})
    const fmt=x=>pct(x,2,true)
    function summarise(title,s) {
      const r=s.by[horizon]
      return [title,num(s.days,0),s.episodes??'—',r.n,r.pending,r.missing,fmt(r.mean),fmt(r.median),pct(r.win),fmt(r.mae),r.mae_n]
    }
    const stats=[1,2,3].map(n=>summarise(levels[n],sample.levels[n]))
    stats.push(summarise('全部交易日',sample.baseline))
    const byPeriod=[1,2,3].flatMap(n=>['early','late'].map(segment=>{
      const r=sample.levels[n].by[horizon][segment]
      return [levels[n],segment==='early'?'至 2021 年末':'2022 年起',r.n,fmt(r.mean),pct(r.win),fmt(r.worst)]
    }))
    $('.samples').innerHTML=`<p class="desc">${D.dates[a]} 至 ${D.dates[b]} · ${isTrial()?'试算':'现行'} · 每级独立统计，同一天可以满足多级。按段首的下一交易日收盘为基点。</p>
      ${table('分级历史表现',['口径','触发日','段数','有效样本','未满期','缺值','均值','中位数','上涨比例','平均最大不利','不利样本'],stats)}
      <p class="desc">相邻触发相隔不超过 20 个交易日合为一段。先在全历史合段，再筛选段首位于区间内的样本。段尾与收益终点可以超过区间末日。胜率只计已满期且有有效价格的样本。</p>
      <details><summary>分段对照与最差路径 ${icon('down',15)}</summary>${table('分段样本',['级别','段首分组','有效样本','均值','上涨比例','最差单段不利'],byPeriod)}</details>
      ${[3,2,1].map(n=>`<details><summary>${levels[n]} · ${sample.levels[n].episodes} 段 ${icon('down',15)}</summary>
       ${sample.levels[n].episodes?table('逐段结果',['段首 · 定位图表','段尾','触发日','基点日','期末日','收益','最大不利'],[...sample.levels[n].eps].reverse().map(s=>{
         const r=s.by[horizon]
         return [`<button class="plainlink" data-os-date="${s.startIndex}">${s.start}</button>`,s.end,s.days,r.entry||'—',r.exit||'—',r.status==='pending'?'未满期':r.status==='missing'?'缺数据':fmt(r.ret),fmt(r.mae)]
       })):'<p class="desc">此区间没有该级别的新触发段。</p>'}</details>`).join('')}`
    if(!$('.compare-out').hidden)compare()
  }
  function compare() {
    const rows=D.cfg.xs.map(x=>{
      const summary=measure(D,grade(D,{...settings,x}),{target,start:a,end:b,horizon}).levels[3]
      const r=summary.by[horizon]
      return [`<button class="plainlink" data-x="${x}">${x} 项${x===5?' · 现行项数':''}</button>`,summary.days,summary.episodes,r.n,pct(r.mean,2,true),pct(r.win),pct(r.mae,2,true)]
    })
    $('.compare-out').innerHTML=`<p class="desc">每行固定 ${pct(settings.ext,0)} 尾部、${D.cfg.targets[target]}、${horizon} 日和当前时间区间。点击项数应用试算。样本内比较存在选择偏差。</p>`+table('三级阈值对照',['至少进入','天数','段数','有效样本','平均收益','上涨比例','平均最大不利'],rows)
  }
  function refresh() {
    settings=Object.fromEntries([...root.querySelectorAll('[data-setting]')].map(el=>[el.dataset.setting,Number(el.value)]))
    L=isTrial()?grade(D,settings):official
    chart.replace(chartData(D,L,M))
  }
  $('.compare-out').hidden=true
  chart=makeChart($('.os-chart'),chartData(D,L,M),{oversold:true,flag:'超跌等级',selected,pin:selected!==last,onPick:showDay,onRange:(start,stop)=>{a=start;b=stop;samples()}})
  root.addEventListener('change',e=>{
    if(e.target.hasAttribute('data-setting'))refresh()
    if(e.target.hasAttribute('data-target')){target=e.target.value;samples()}
    if(e.target.hasAttribute('data-horizon')){horizon=Number(e.target.value);samples()}
  })
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    if(btn.hasAttribute('data-restore')){
      for(const el of root.querySelectorAll('[data-setting]'))el.value=initial[el.dataset.setting]
      refresh()
    }
    if(btn.hasAttribute('data-compare')){
      const out=$('.compare-out')
      out.hidden=!out.hidden
      btn.innerHTML=(out.hidden?'展开全部门槛':'收起对照')+icon(out.hidden?'down':'close',15)
      if(!out.hidden)compare()
    }
    if(btn.dataset.osDate){chart.jump(+btn.dataset.osDate);$('.os-chart').scrollIntoView({block:'center'})}
    if(btn.dataset.x){$('[data-setting=x]').value=btn.dataset.x;refresh();$('.os-lab').scrollIntoView({block:'start'})}
  })
  return ()=>chart.dispose()
}
