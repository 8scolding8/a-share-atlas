import { point,valid,levels,findDay,clamp,keyEvents,scoreTrail } from './engine.js'
import { spark,link,icon,action,num,pct,esc,cellNames,announce,day } from './ui.js'
import { makeChart } from './plots.js'

const rules=[
 ['均线位置 · 加权','t_wa_ma','MS-01-01','偏离 20 日均线','+1.07%','偏离率 ÷ 2%'],
 ['均线位置 · 等权','t_ew_ma','MS-01-05','偏离 20 日均线','+2.72%','偏离率 ÷ 2%'],
 ['均线斜率','t_slope','','20 日线的 5 日变化','−1.30%','加权与等权的均线变化率取均值，再除以 1%'],
 ['市场广度','t_breadth','MS-05-01','站上 20 日线占比','68.7%','（占比 − 50%）÷ 20%'],
 ['价格动量','t_mom','OS-01-05','20 日涨跌幅分位均值','34.2%','（加权和等权分位的均值 − 50%）÷ 20%']
]
const recent=(v,i,n=60)=>v.slice(Math.max(0,i-n+1),i+1)
function scale(v,isTrend) {
  const min=isTrend?-1:0, a=isTrend?33.5:33, b=isTrend?66.5:66
  const at=clamp((v-min)/(1-min)*100,0,100)
  return `<div aria-hidden="true" class="gauge ${isTrend?'trend':'temp'}" style="--at:${at}%;--low:${a}%;--high:${b}%"><i></i><em></em><b></b></div>
   <div class="ticks" aria-hidden="true"><span>${isTrend?'−1':'0'}</span><span>${isTrend?'−0.33':'0.33'}</span><span>${isTrend?'+0.33':'0.66'}</span><span>${isTrend?'+1':'1'}</span></div>`
}
function headline(M,p) {
  const {i,count,cell,level,candidate,thermal,confirm,cross,observation}=p
  const last=i===M.date.length-1
  const hint=candidate?`${candidate.name}候选 <b>${candidate.days} / ${candidate.need}</b> 日`:thermal?`${thermal.name}候选 <b>${thermal.days} / ${thermal.need}</b> 日`:M.dir[i]?`过渡方向 ${esc(M.dir[i])}`:'暂无换档候选'
  const desc=cross?`跨格判定 · ${cellNames[cell]}`:observation?'普通确认条件满足，仅观察':hint
  return `<div class="lead">
   <div class="lead-text">
    <div class="lead-title"><h1>${p.caption}</h1><span class="flag ${cross?'marked':''}">${icon(cross?'check':confirm==='未确认'?'clock':'grid',14)}${confirm}</span></div>
    <p>第 <b>${cell}</b> 格已持续 <b>${count}</b> 个交易日<span class="sep"></span><span>${desc}</span></p>
   </div>
   ${['trend','temp'].map((k,j)=>`<a class="lead-score" href="${last?(j?'#subitems?section=temp':'#subitems?section=trend'):'#timeline?date='+M.date[i]}"><div class="label">${j?'温度分':'趋势分'} ${icon('right',13)}</div><div class="figure"><b>${num(M[k][i],3,!j)}</b><span>${j?p.heat:p.trend}</span></div>${scale(M[k][i],!j)}</a>`).join('')}
   <div class="lead-links">
    <a href="#oversold${last?'':'?date='+M.date[i]}"><span>超跌分级</span><strong class="${level?'attention':''}">${levels[level]}</strong>${icon('right',16)}</a>
    ${last?`<a href="#lib?filter=hot"><span>极端指标</span><strong>23 <small>/ 138</small></strong>${icon('right',16)}</a>`:`<a href="#timeline?date=${M.date[i]}"><span>1% 尾部</span><strong>${num(M.ne[i],0)} <small>项</small></strong>${icon('right',16)}</a>`}
   </div>
  </div>`
}
function trail(M,p,at=p.i) {
  const points=scoreTrail(M,p.i)
  const selected=points.find(x=>x.i===at)??points.at(-1)
  const x=v=>43+v*280,y=v=>18+(1-v)*73
  const segments=points.map((v,i)=>{
    if(!v.usable)return ''
    const j=points[i-1],a=x(v.temp),b=y(v.trend)
    const path=j?.usable?`<line x1="${x(j.temp)}" y1="${y(j.trend)}" x2="${a}" y2="${b}" stroke="#74d6ff" stroke-width="1.85"/>`:''
    return `<g opacity="${.22+.78*(i+1)/points.length}">${path}<circle cx="${a}" cy="${b}" r="${i?2.6:4}" fill="#85d7fc" stroke="#0d1827" stroke-width=".7"/></g>`
  }).join('')
  const indicator=selected.usable?`<g transform="translate(${x(selected.temp)},${y(selected.trend)})"><circle r="10" fill="#79d5ff" opacity=".2"/><circle r="4.6" fill="#b0ebff" stroke="#0c1929" stroke-width="1.6"/></g>`:''
  return `<div class="trail">
    <div class="trail-reading"><b>${selected.date}</b><span>趋势 ${num(selected.trend,3,true)}</span><span>温度 ${num(selected.temp,3)}</span></div>
    <svg viewBox="0 0 342 190" class="trail-map" role="img" aria-label="近 ${points.length} 个交易日原始分数轨迹。纵轴为趋势分，横轴为温度分，浅色表示较近的交易日。">
     <rect x="43" y="18" width="280" height="146" rx="4" fill="#0a1421"/>
     <rect x="${x(.66)}" y="18" width="95.2" height="146" fill="#e2ae52" opacity=".055"/>
     <path d="M${x(.33)} 18V164 M${x(.66)} 18V164 M43 ${y(.33)}H323 M43 ${y(-.33)}H323" stroke="#3b566f" stroke-width="1" stroke-dasharray="3 3"/>
     <g fill="#9db5ce" font-size="11" text-anchor="end">
      ${[1,.33,-.33,-1].map(v=>`<text x="36" y="${y(v)+4}">${num(v,Math.abs(v)===1?0:2,true)}</text>`).join('')}
     </g>
     <g fill="#9db5ce" font-size="11" text-anchor="middle">
      ${[0,.33,.66,1].map(v=>`<text x="${x(v)}" y="181">${v}</text>`).join('')}
     </g>
     ${segments}${indicator}
    </svg>
    <div class="trail-nav"><span>${points.at(0).date.slice(5)}</span><input data-trail type="range" min="${points[0].i}" max="${p.i}" value="${selected.i}" aria-label="在近期分数轨迹中选择日期" aria-valuetext="${selected.date}，趋势分 ${num(selected.trend,3,true)}，温度分 ${num(selected.temp,3)}" ${points.length===1?'disabled':''}><span>${M.date[p.i].slice(5)}</span></div>
    <div class="trail-note"><span>纵轴趋势，横轴温度。分数越线后仍需连续确认。</span><button class="plainlink" type="button" data-load-day="${selected.i}">定位 ${icon('right',13)}</button></div>
  </div>`
}
function tiles(M,p,showTrail) {
  const counts=new Array(9).fill(0)
  for (let i=0;i<=p.i;i++)counts[M.c[i]-1]++
  return `<section class="tile-area">
   <div class="section-line tile-title"><h2>${showTrail?'分数轨迹':'状态矩阵'}</h2>
   <button type="button" class="view-switch" data-action="trail" aria-pressed="${showTrail}">${icon(showTrail?'grid':'chart',14)}${showTrail?'九格占比':'20 日轨迹'}</button>
   ${link('grid?cell='+p.cell,'分布与表现')}</div>
   ${showTrail?trail(M,p):`
   <div class="tiles">
    <div></div>${['低温','常温','高温'].map(heat=>`<span>${heat}</span>`).join('')}
    ${['上行','走平','下行'].map((label,row)=>`<span class="row-head">${label}</span>${counts.slice(row*3,row*3+3).map((n,col)=>{
       const c=row*3+col+1,active=c===p.cell
       return `<a title="${cellNames[c]} · ${num(n,0)} 天" class="tile ${active?'here':''}" href="#grid?cell=${c}" style="--heat:${.032+.15*n/Math.max(...counts)}" aria-description="第 ${c} 格 ${cellNames[c]}${active?'，当前格':''}"><small>${c}</small> <b>${pct(n/(p.i+1))}</b>${active?'<i></i>':''}</a>`
    }).join('')}`).join('')}
   </div>
   <div class="tile-summary"><span><i></i>所选日期所在格</span><span>截至该日 · ${num(p.i+1,0)} 日</span></div>
  `}</section>`
}
function alerts(M,p) {
  const i=p.i, list=[['波动率分位','rv','MS-10-01'],['相关性分位','corr','MS-11-01']]
  const count=list.filter(([,k])=>M[k][i]>.9).length
  return `<section class="alerts"><div class="section-line"><h2>风险观察 <span class="alert-total">${count}</span></h2><span>预警线 &gt; 90%</span></div>
  ${list.map(([name,k,id])=>`<a href="${i===M.date.length-1?'#lib?id='+id:'#timeline?date='+M.date[i]}" class="risk-row ${M[k][i]>.9?'warn':''}">
   ${M[k][i]>.9?icon('warn',16):icon('pulse',16)}<span>${name}</span>${spark(recent(M[k],i,60),{w:96,h:30,min:0,max:1,rule:.9})}<b>${pct(M[k][i])}</b>${icon('right',14)}
  </a>`).join('')}</section>`
}
function evidenceLines(M,p) {
  const {i}=p, last=i===M.date.length-1
  const rows=rules.map(([name,k,id,,raw])=>{
    const v=M.sub[k][i]
    return `<a class="driver" href="${last&&id?'#lib?id='+id:last?'#subitems':'#timeline?date='+M.date[i]}">
    <span>${name}</span>${spark(recent(M.sub[k],i),{min:-1,max:1,rule:0})}<span class="driver-v">${last?raw:''}</span><strong>${num(v,2,true)}</strong>${icon('right',14)}</a>`
  }).join('')
  const status=p.cross===1?'恐慌跨格':p.cross===2?'过热跨格':'未触发'
  return `<section class="shell drivers">
   <div class="section-line"><h2>趋势拆解</h2>${link(last?'subitems':'timeline?date='+M.date[i],last?'查看全部依据':'查看历史读数')}</div>
   <div class="driver df-head"><span>分项</span><span>近 60 日</span><span class="driver-v">${last?'原始量':''}</span><span>子分</span></div>${rows}</section>
   <section class="shell confirm"><div class="section-line"><h2>确认进度</h2>${link(last?'subitems?section=rules':'method','判定条件')}</div>
   <div class="check-row"><div><span>趋势换档</span><b>${p.candidate?`${p.candidate.name}候选 · ${p.candidate.days} / 5 日`:p.trend+'档'}</b></div>
   <div class="steps">${[0,1,2,3,4].map(x=>`<i class="${x<(p.candidate?.days||0)?'on':''}"></i>`).join('')}</div></div>
   <div class="check-row"><div><span>跨格确认</span><b>${status}</b></div><p>近 ${Math.min(20,i+1)} 日正式确认 ${p.crossDays} 日，辅助观察 ${p.legacyDays-p.crossDays} 日。</p></div>
   <div class="check-row"><div><span>边界置信度</span><b>${num(M.conf[i],2)} ${M.dir[i]?' · '+esc(M.dir[i]):''}</b></div><p>衡量与最近档界的距离，不代表涨跌概率。</p></div></section>`
}
function calendar(M,p) {
  return `<div class="date-bar"><div class="day-nav">${action('prev-day','上一交易日','left')}<label class="date-control">${icon('calendar',16)}<span>${day(M.date[p.i])}</span>${icon('down',13)}<input type="date" aria-label="选择交易日" min="${M.date[0]}" max="${M.date.at(-1)}" value="${M.date[p.i]}"></label>${action('next-day','下一交易日','right')}</div>
   <span class="snap">${p.i===M.date.length-1?'收盘快照':'历史回放'}</span><button class="plainlink latest" data-action="latest" ${p.i===M.date.length-1?'hidden':''}>回到截止日</button>
   <div class="date-tools">${action('share','复制当前日期链接','anchor')}${action('print','打印单页简报','print')}<a class="quiet-link" href="#subitems">指标拆解 ${icon('out',14)}</a></div>
  </div>`
}
function historyControls(M,cell) {
  return `<div class="time-tools">
   <button data-action="prev-event">${icon('left',15)} 上次跨格</button>
   <button data-action="next-event">下次跨格 ${icon('right',15)}</button>
   <label>事件定位<select data-jump><option value="">选择历史节点</option>${M.keys.map(x=>`<option value="${x.date}">${x.date} · ${esc(x.note)}</option>`).join('')}</select></label>
   <label>标出格位<select data-cell><option value="">全部格位</option>${cellNames.slice(1).map((n,i)=>`<option value="${i+1}" ${i+1===cell?'selected':''}>${i+1} · ${n}</option>`).join('')}</select></label>
   <button data-action="reset">${icon('reset',15)} 重置</button>
   <button data-action="csv">${icon('download',15)} 导出区间</button>
  </div>`
}
function eventTable(M,i) {
  const ids=M.ov.flatMap((v,j)=>j<=i&&(v||M.cf[j]===1)?[j]:[]).reverse()
  return `<div class="section-line"><h2>历史确认记录</h2><span>截至 ${M.date[i]} · ${ids.length} 日</span></div>
   <div class="event-table" role="region" aria-label="历史确认记录" tabindex="0"><table class="table"><thead><tr><th>日期</th><th>状态</th><th>用途</th><th>趋势分</th><th>温度分</th><th>中证全指</th></tr></thead><tbody>
    ${ids.map(j=>`<tr><td><button class="plainlink" data-idx="${j}">${M.date[j]}</button></td><td>${cellNames[M.c[j]]}</td><td>${M.ov[j]===1?'恐慌出清':M.ov[j]===2?'过热冲顶':'普通条件 · 仅观察'}</td><td>${num(M.trend[j],3,true)}</td><td>${num(M.temp[j],3)}</td><td>${num(M.wa[j])}</td></tr>`).join('')}
   </tbody></table>${ids.length?'':'<p>这一天之前暂无确认记录。</p>'}</div>`
}

export function overview(root,M,params,historyMode=false) {
  const end=M.date.length-1
  const date=params.get('date')
  const initial=M.date.includes(date)?M.date.indexOf(date):end
  const cell=/^[1-9]$/.test(params.get('cell'))?Number(params.get('cell')):0
  const first=point(M,initial), events=keyEvents(M)
  const $=sel=>root.querySelector(sel)
  root.innerHTML=`${calendar(M,first)}
   <div class="lead-container"></div>
   ${historyMode?historyControls(M,cell):''}
   <div class="overview-layout"><section class="shell plot-shell" aria-label="指数与市场状态走势"></section>
    <aside class="shell side" aria-label="状态定位和风险"></aside></div>
   <div class="study-bottom"></div>
   ${historyMode?'<section class="shell history-events"></section>':''}
   <div class="data-credit">市场状态与超跌均截至 2026-12-11。期权 IV 自 12 月 8 日采用替代口径。${link('method','来源与覆盖')}</div>`
  let current=initial,showTrail=false
  function set(i) {
    current=i
    const p=point(M,i)
    $('.date-control span').textContent=day(M.date[i])
    $('.date-control input').value=M.date[i]
    $('.snap').textContent=i===end?'收盘快照':'历史回放'
    $('.latest').hidden=i===end
    $('[data-action=prev-day]').disabled=i===0
    $('[data-action=next-day]').disabled=i===end
    if(historyMode) {
      $('[data-action=prev-event]').disabled=!events.some(x=>x<i)
      $('[data-action=next-event]').disabled=!events.some(x=>x>i)
      $('.history-events').innerHTML=eventTable(M,i)
    }
    $('.lead-container').innerHTML=headline(M,p)
    $('.side').innerHTML=tiles(M,p,showTrail)+alerts(M,p)
    $('.study-bottom').innerHTML=evidenceLines(M,p)
  }
  const chart=makeChart($('.plot-shell'),M,{full:historyMode,cell,selected:initial,pin:initial!==end,onPick:set,onClear:()=>{if(historyMode)location.hash=`timeline?date=${M.date[current]}`}})
  root.addEventListener('input',e=>{
    if(!e.target.matches('[data-trail]'))return
    const html=document.createElement('template')
    html.innerHTML=trail(M,point(M,current),+e.target.value)
    for(const sel of ['.trail-reading','.trail-map','.trail-note'])$(sel).replaceWith(html.content.querySelector(sel))
    e.target.setAttribute('aria-valuetext',html.content.querySelector('input').getAttribute('aria-valuetext'))
  })
  root.addEventListener('change',e=>{
    if(e.target.matches('.date-control input')){
      if(!e.target.value||!e.target.validity.valid){e.target.value=M.date[current];announce('请选择快照范围内的日期');return}
      const requested=e.target.value, i=findDay(M.date,requested,'next')
      if(M.date[i]!==requested)announce('休市日已对齐到 '+M.date[i])
      chart.jump(i)
    }
    if(e.target.matches('[data-cell]'))location.hash='timeline?date='+M.date[current]+(e.target.value?'&cell='+e.target.value:'')
    if(e.target.matches('[data-jump]')&&e.target.value){
      chart.jump(M.date.indexOf(e.target.value));e.target.value=''
    }
  })
  root.addEventListener('click',async e=>{
    const btn=e.target.closest('button')
    if(!btn)return
    if(btn.hasAttribute('data-load-day')){
      chart.jump(+btn.dataset.loadDay)
      $('.plot-surface').focus({preventScroll:true})
      $('.plot-shell').scrollIntoView({block:'center'})
    }
    if(btn.dataset.idx) {chart.jump(+btn.dataset.idx);$('.plot-shell').scrollIntoView({block:'center'})}
    switch(btn.dataset.action){
      case 'trail': {
        showTrail=!showTrail
        $('.side .tile-area').outerHTML=tiles(M,point(M,current),showTrail)
        $('[data-action=trail]').focus({preventScroll:true})
        break
      }
      case 'prev-day':chart.jump(current-1);break
      case 'next-day':chart.jump(current+1);break
      case 'latest':chart.reset();break
      case 'prev-event':chart.jump(events.findLast(x=>x<current));break
      case 'next-event':chart.jump(events.find(x=>x>current));break
      case 'reset':if(cell)location.hash='timeline';else chart.reset();break
      case 'share': {
        const url=new URL(location.href)
        url.hash=(historyMode?'timeline':'today')+'?date='+M.date[current]+(cell?'&cell='+cell:'')
        try {await navigator.clipboard.writeText(url.href);announce('已复制 '+M.date[current]+' 的链接')}
        catch {window.prompt('复制这个链接',url.href)}
        break
      }
      case 'print':window.print();break
      case 'csv': {
        const [start,stop]=chart.bounds
        const rows=['日期,格位,趋势分,温度分,跨格确认,辅助观察,超跌等级,中证全指,等权全A']
        for(let i=start;i<=stop;i++){
          const p=point(M,i)
          rows.push([M.date[i],M.c[i],M.trend[i],M.temp[i],p.cross?p.caption:'无',p.observation?'是':'否',M.lv[i],M.wa[i],M.ew[i]].join(','))
        }
        const a=document.createElement('a')
        a.href=URL.createObjectURL(new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/csv;charset=utf-8'}))
        a.download='市场图谱_'+M.date[start]+'_'+M.date[stop]+'.csv'
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);break
      }
    }
  })
  return ()=>chart.dispose()
}
export { rules }
