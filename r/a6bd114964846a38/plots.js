import {clamp,windowFor,pulsePath,positive,valid,ratio,rebase,findDay,cutoff,keyEvents,levels,trends,heats} from './engine.js'
import {icon,esc,num,pct,action,cellNames,announce} from './ui.js'

const rangeOptions=[['3m','3个月'],['ytd','今年'],['1y','1年'],['3y','3年'],['5y','5年'],['10y','10年'],['all','全部']]
const layers=[['ew','等权全 A'],['tl','趋势'],['ml','温度'],['ov','恐慌与过热'],['lv','超跌分级'],['erp','股债性价比']]
const palette={
  tl:['#3c6799','#61748e','#69c8d7'], ml:['#5187ad','#537e96','#bda37e'],
  lv:['#192d44','#746945','#e6b550','#fff1a3'], ov:['#192d44','#75dbca','#ffcb75']
}
const dash=(s='')=>s?' stroke-dasharray="'+s+'"':''
const line=(x,y,x2,y2,color,stroke=1,dotted='')=>`<path d="M${x} ${y}L${x2} ${y2}" fill="none" stroke="${color}" stroke-width="${stroke}"${dash(dotted)}/>`
const label=(x,y,v,align='start',fill='#9babbe',size=12)=>`<text x="${x}" y="${y}" text-anchor="${align}" fill="${fill}" font-size="${size}">${esc(v)}</text>`
const rect=(x,y,w,h,color,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" ${extra}/>`
const graph=(d,color,w=1.5,extra='')=>d?`<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`:''
function bands(v,start,end,at) {
  let pivot=start
  for(let i=start+1;i<=end+1;i++) if (i>end||v[i]!==v[pivot]) {
    at(v[pivot],pivot,i-1);pivot=i
  }
}
function ticks(min,max,n) {
  const rough=(max-min)/n
  if (rough<=0 || !valid(rough)) return [min]
  const exp=10**Math.floor(Math.log10(rough))
  const step=[1,1.5,2,2.5,3,4,5,6,8,10].map(x=>x*exp).find(x=>x>=rough)
  const out=[]
  for(let i=Math.ceil(min/step);i<=Math.floor(max/step);i++)out.push(i*step)
  return out
}
function toolbar(full,isOS) {
  const list=rangeOptions.map(([key,text])=>`<button type="button" data-range="${key}" aria-label="${key.endsWith('m')?'近3个月':key.endsWith('y')?'近'+text:text}" aria-pressed="false">${text}</button>`).join('')
  const picks=layers.map(([id,text])=>`<div class="layer-item"><span>${text}</span>${['over','sub'].map(k=>`<label><input type="checkbox" data-layer="${id}" data-mode="${k}" aria-label="${text}${k==='sub'?'副图':'叠加'}"><span>${k==='sub'?'副图':'叠加'}</span></label>`).join('')}</div>`).join('')
  return `<div class="plot-top">
   <div class="plot-price"><div class="plot-name"><h2>中证全指</h2><span>000985</span></div><div class="quote"></div></div>
   <div class="plot-actions"><div class="ranges" role="group" aria-label="时间范围">${list}</div><button class="layer-key" data-action="layers" aria-expanded="false">${icon('layers',16)} 图层</button>${action('full','放大图表','full')}</div>
   </div>
   <div class="layer-panel" hidden>
    <div class="panel-head"><strong>图表设置</strong><button type="button" class="plainlink" data-action="reset-layers">恢复默认</button>${action('layers','收起设置','close')}</div>
    <div class="layer-choices">${picks}</div>
    <div class="plot-dates"><label>从<input type="date" data-date="start"></label><label>到<input type="date" data-date="end"></label><label><input type="checkbox" data-log> 对数刻度</label><label><input type="checkbox" data-heat> 热度与恐慌合成</label><label><input type="checkbox" data-score> 在趋势、温度副图加分数线</label></div>
    <p>叠加画在指数图上，副图单独显示。两种方式可同时开启。自定区间至少包含 21 个交易日，起止日就近对齐。</p>
   </div>
   <div class="plot-meta"></div>
   <div class="plot-surface" role="slider" tabindex="0" aria-label="交易日读数，左右键逐日，按回车固定，按 Escape 解除" aria-valuemin="1">
     <svg class="plot-svg" aria-hidden="true"></svg><div class="plot-cross" hidden></div><div class="float-read" hidden></div>
   </div>
   <div class="plot-tail"><div class="plot-legend"></div><button type="button" data-action="details" class="quiet-link" aria-expanded="false">${icon('info',15)} 图例与操作</button></div>
   <div class="plot-help" hidden></div>
   <div class="scrub" ${full||isOS?'':'hidden'}><div class="scrub-track"></div><input type="range" min="0" step="1" data-thumb="start" aria-label="区间开始日"><input type="range" min="0" step="1" data-thumb="end" aria-label="区间结束日"></div>
   <div class="plot-status" role="status" hidden></div>`
}

export function makeChart(root,source,options={}) {
  let M=source, end=M.date.length-1, isOS=!!options.oversold, full=!!options.full
  let preference=options.range || (full?'3y':isOS?'5y':'1y')
  let [a,b]=windowFor(M.date,preference)
  let selected=options.selected??end, pinned=!!options.pin, custom=false
  if(selected<a||selected>b) { [a,b]=windowFor(M.date,[selected-145,selected+145]); custom=true }
  let highlighted=Number(options.cell)||0
  const baseLayer=()=>({ over:new Set(isOS?['erp','lv']:['ov']), sub:new Set(isOS?['lv']:['tl','ml']) })
  let layer=baseLayer(), logarithm=false, emotions=false, scores=full, pointer=null, view=null, destroyed=false
  const $=q=>root.querySelector(q)
  root.innerHTML=toolbar(full,isOS)
  root.classList.add('plot')
  if(full)root.classList.add('is-full')
  const surface=$('.plot-surface'),svg=$('.plot-svg'),cross=$('.plot-cross'),tooltip=$('.float-read')
  const disposers=new AbortController()
  const listen=(el,type,handler,extra={})=>el.addEventListener(type,handler,{signal:disposers.signal,...extra})
  let events=keyEvents(M), id='fill-'+(isOS?'os':full?'history':'home')
  const flag=options.flag??'超跌'
  function updateLayers() {
    root.querySelectorAll('[data-layer]').forEach(box=>box.checked=layer[box.dataset.mode].has(box.dataset.layer))
    $('[data-log]').checked=logarithm
    $('[data-heat]').checked=emotions
    $('[data-score]').checked=scores
  }
  function status(text) {
    $('.plot-status').hidden=!text
    $('.plot-status').textContent=text
  }
  function read(i,show=false) {
    if (!view) return
    const {X,Y,W}=view
    const spot=M.wa[i], daily=ratio(spot,M.wa[i-1]), perf=ratio(spot,M.wa[a])
    $('.quote').innerHTML=`<b>${num(spot)}</b><span class="change ${daily>0?'rise':daily<0?'fall':''}">${pct(daily,2,true)} <small>当日</small></span>`
    const label=M.c[i]?cellNames[M.c[i]]:'状态暂无覆盖'
    const comp=layer.over.has('ew')?(!positive(M.ew[a])||!positive(M.wa[a])?'等权起点缺值':!positive(M.ew[i])?'等权当日缺值':'等权 '+pct(ratio(M.ew[i],M.ew[a]),2,true)):''
    const data=`${M.date[i]}，${label}，中证全指 ${num(spot)}，趋势分 ${num(M.trend[i],3,true)}，温度分 ${num(M.temp[i],3)}，${levels[M.lv[i]]}`
    surface.setAttribute('aria-valuenow',i+1)
    surface.setAttribute('aria-valuetext',data)
    const btn=pinned?`<button class="unfix" data-action="unpin">${icon('lock',13)} 已固定 · 解除</button>`:''
    $('.plot-meta').innerHTML=`<span class="period">${M.date[a].replaceAll('-','.')} <span>—</span> ${M.date[b].replaceAll('-','.')}</span><span class="desktop">${num(b-a+1,0)} 日</span><span>区间 <b>${pct(ratio(M.wa[b],M.wa[a]),2,true)}</b></span>${btn}`
    cross.hidden=!show
    tooltip.hidden=!show
    if(!show)return
    cross.style.left=X(i)+'px'
    cross.querySelector('i').hidden=!positive(spot)
    if(positive(spot)) cross.querySelector('i').style.top=Y(spot)+'px'
    tooltip.innerHTML=`<div><b>${M.date[i]}</b><span>${M.c[i]?'第 '+M.c[i]+' 格':'—'}</span></div>
     <strong>${label}${M.ov[i]===1?' · 恐慌出清':M.ov[i]===2?' · 过热冲顶':''}</strong>
     <div>中证全指<b>${num(spot)}</b></div><div>较起点<b>${pct(perf,2,true)}</b></div>
     <div>趋势 / 温度<b>${num(M.trend[i],3,true)} / ${num(M.temp[i],3)}</b></div>
     <div>${flag}<b>${levels[M.lv[i]]||'—'}</b></div>
     ${comp?`<div>${comp}</div>`:''}
     ${layer.over.has('erp')||layer.sub.has('erp')?`<div>股债分位<b>${pct(M.erp[i])}</b></div>`:''}
     ${emotions?`<div>热 / 恐慌<b>${pct(M.heat[i])} / ${pct(M.panic[i])}</b></div>`:''}`
    tooltip.style.left=clamp(X(i)+18+tooltip.offsetWidth<=W?X(i)+18:X(i)-tooltip.offsetWidth-18,0,W-tooltip.offsetWidth)+'px'
  }
  function draw() {
    if(destroyed||!root.isConnected)return
    const W=Math.round(surface.clientWidth)
    if (W<60)return
    const small=W<550, expanded=root.classList.contains('expanded')
    const H=expanded?Math.max(250,innerHeight-380):full?small?252:342:small?clamp(Math.round(innerHeight*.196),142,188):clamp(Math.round(W*.275),226,318)
    const left=layer.over.has('erp')?small?50:65:small?4:8, right=W-(small?57:71), top=20, bottom=H-7, width=right-left
    const X=i=>left+(i-a)*width/(b-a)
    const vals=M.wa.slice(a,b+1).filter(positive)
    const ew=layer.over.has('ew') ? rebase(M.ew,a,M.wa[a]):null
    if(ew)vals.push(...ew.slice(a,b+1).filter(positive))
    const minimum=vals.length?Math.min(...vals):1, maximum=vals.length?Math.max(...vals):2
    const scale=v=>logarithm?Math.log(v):v, unscale=v=>logarithm?Math.exp(v):v
    const spread=(scale(maximum)-scale(minimum))||1
    const lo=scale(minimum)-spread*.09, hi=scale(maximum)+spread*.08
    const Y=v=>positive(v)?bottom-(scale(v)-lo)/(hi-lo)*(bottom-top):null
    const XP=v=>clamp(v,left,right)
    const dx=width/(b-a)
    let content=`<defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#41bfff" stop-opacity=".25"/><stop offset="100%" stop-color="#228ee6" stop-opacity=".012"/></linearGradient></defs>`
    function strip(series, y, h, colors,alpha=1) {
      bands(series,a,b,(value,start,stop)=>{
        if(value===null||!colors[value])return
        const x1=XP(X(start)-dx/2), x2=XP(X(stop)+dx/2)
        content+=rect(x1,y,Math.max(.68,x2-x1),h,colors[value],`opacity="${alpha}"`)
      })
    }
    if(layer.over.has('tl'))strip(M.tl,top,bottom-top,palette.tl,.15)
    if(layer.over.has('lv'))strip(M.lv,top,bottom-top,[null,...palette.lv.slice(1)],.19)
    if(highlighted)strip(M.c,top,bottom-top,{[highlighted]:'#67d7ff'},.14)
    if(layer.over.has('erp')) {
      for(let i=0;i<=4;i++)content+=label(W-4,bottom-(bottom-top)*i/4+4,(i*25)+'%','end','#c3a7ff',11)
    }
    let prev=Infinity
    for(const t of ticks(unscale(lo),unscale(hi),small?5:6)) {
      const yy=Y(t)
      if (yy===null || prev-yy<23) continue
      content+=line(left,yy,right,yy,'#22354b',.85,'3 4')
      if(!positive(M.wa[b])||Math.abs(yy-Y(M.wa[b]))>20)content+=layer.over.has('erp')?label(left-7,yy+4,num(t,0),'end'):label(W-4,yy+4,num(t,0),'end')
      prev=yy
    }
    const count=Math.max(2,Math.floor(width/(small?79:112)))
    for(let j=0;j<=count;j++) {
      const i=Math.round(a+(b-a)*j/count), x=X(i), date=M.date[i]
      const tick=b-a>235?date.slice(0,7).replace('-','/'):date.slice(5).replace('-','/')
      content+=line(x,top,x,bottom,'#1b2c40',.75,'2 5')
      content+=label(x,H+15,tick,j===0?'start':j===count?'end':'middle')
    }
    if(!vals.length) content+=label(W/2,H/2,'区间内无有效指数值','middle')
    const path=pulsePath(M.wa,a,b,X,Y)
    bands(M.wa.map(positive),a,b,(good,s,e)=>{
      if(good)content+=`<path d="${pulsePath(M.wa,s,e,X,Y)}L${X(e)} ${bottom}H${X(s)}Z" fill="url(#${id})"/>`
    })
    const unit=v=>bottom-(bottom-top)*v
    if(layer.over.has('erp'))content+=graph(pulsePath(M.erp,a,b,X,unit),'#baa4f8',1.45,'class="erp-line"')
    if(ew)content+=graph(pulsePath(ew,a,b,X,Y),'#a7afc3',1.45,'stroke-dasharray="5 4" class="compare-line"')
    if(layer.over.has('ml')){
      bands(M.ml,a,b,(v,s,e)=>{content+=graph(pulsePath(M.wa,Math.max(a,s-1),e,X,Y),['#71c6fa','#b2d6e6','#ffc88a'][v]||'#77d5ff',1.9)})
    } else content+=graph(path,'#7ad7ff',small?1.6:1.85,'class="price-line"')
    if(layer.over.has('ov'))for(const i of events) {
      if(i<a||i>b||!positive(M.wa[i]))continue
      const x=X(i), up=M.ov[i]===1, y=Y(M.wa[i])+(up?10:-10)
      content+=`<path d="M${x} ${y}l-4.6 ${up?7:-7}h9.2Z" fill="${up?'#77dac4':'#ffcf79'}" stroke="#0a1725" stroke-width=".9"/>`
    }
    if(positive(M.wa[b])) {
      const yy=Y(M.wa[b]), badge=small?52:64
      content+=line(left,yy,right,yy,'#518bb1',.85,'3 4')
      content+=`<circle cx="${right}" cy="${yy}" r="4.2" fill="#7bddff" stroke="#0e1a2a" stroke-width="2"/>`
      const bx=layer.over.has('erp')?0:W-badge
      content+=rect(bx,yy-11,badge,22,'#8edfff','rx="4"')
      content+=label(bx+badge/2,yy+4,num(M.wa[b]),'middle','#081622',small?11:12)
    }
    // Break the guide at axis labels and subplot headings.
    let guides='<i></i>'
    const guide=(y,h)=>{guides+=`<span style="top:${y}px;height:${h}px"></span>`}
    let pos=H+34
    const lower=(key,title,v,min,max,c)=>{
      const h=small?51:62, from=pos+15, to=pos+h
      guide(from,to-from)
      const f=t=>to-(t-min)/(max-min)*(to-from)
      content+=label(left,pos+8,title,'start','#a9bdd5',12)
      content+=line(left,to,right,to,'#26394c',1)+line(left,from,right,from,'#223449',1,'3 3')
      const p=pulsePath(v,a,b,X,f)
      if(p)content+=graph(p,c,1.5,'data-series="'+key+'"')
      else content+=label((left+right)/2,to-8,'区间无有效数据','middle')
      const value=key==='ne'?num(v[b],0):key==='ew'?num(v[b],1):key==='trend'||key==='temp'?num(v[b],2):pct(v[b])
      content+=label(W-2,pos+8,value,'end',c)
      if(key==='trend')content+=line(left,f(0),right,f(0),'#65768b',.8,'3 3')
      pos+=h+12
    }
    for(const [key,name] of layers) if(layer.sub.has(key)){
      if(key==='ew'){
        const ewVals=M.ew.slice(a,b+1).filter(positive)
        const v=ewVals.length?Math.min(...ewVals):0,t=ewVals.length?Math.max(...ewVals):1
        lower('ew','等权全 A',M.ew,v,t===v?t+1:t,'#b5bdcf')
      } else if(key==='erp') lower(key,'股债性价比 · 0–100%',M.erp,0,1,'#bba2ff')
      else {
        const h=8
        guide(pos,h)
        content+=rect(left,pos,width,h,'#1a2b40','rx="2"')
        strip(M[key],pos,h,palette[key])
        content+=label(W-2,pos+8,key==='ov'?'跨格':name,'end','#b5c5d7',11)
        pos+=18
        if(scores&&key==='tl')lower('trend','趋势分 · −1 至 1',M.trend,-1,1,'#65cffe')
        if(scores&&key==='ml')lower('temp','温度分 · 0 至 1',M.temp,0,1,'#b7b2f3')
        if(isOS&&key==='lv')lower('ne','极端尾部项数 · 0 至 28',M.ne,0,28,'#ffcd73')
      }
    }
    if(emotions){
      lower('heat','热度合成 · 0–100%',M.heat,0,1,'#f6c682')
      lower('panic','恐慌合成 · 0–100%',M.panic,0,1,'#92d1ed')
    }
    svg.setAttribute('viewBox',`0 0 ${W} ${pos}`)
    svg.setAttribute('height',pos)
    svg.innerHTML=content
    surface.setAttribute('aria-valuemin',a+1);surface.setAttribute('aria-valuemax',b+1)
    cross.style.height=bottom+'px'
    cross.innerHTML=guides
    view={X,Y,W,left,right,width}
    root.querySelectorAll('[data-range]').forEach(btn=>btn.setAttribute('aria-pressed',String(!custom&&btn.dataset.range===preference)))
    const erpDate=cutoff(M.date,M.erp)
    const erpOn=layer.over.has('erp')||layer.sub.has('erp')
    const legend=[
      `<span><i class="series-line"></i>中证全指${logarithm?' · 对数':''}</span>`,
      layer.over.has('ew')?'<span><i class="series-line compare"></i>等权 · 同起点</span>':'',
      layer.over.has('ov')?'<span><i class="legend-arrow"></i>过热</span><span><i class="legend-arrow panic"></i>恐慌</span>':'',
      erpOn?`<span class="erp-key"><i class="series-line erp"></i>股债${layer.over.has('erp')?'（右轴）':'（副图）'}· 截至 ${erpDate||'暂无数据'}</span>`:'',
      highlighted?`<button class="plainlink" data-action="clear-highlight">高亮第 ${highlighted} 格 ${icon('close',14)}</button>`:''
    ]
    $('.plot-legend').innerHTML=legend.join('')
    $('.plot-help').innerHTML=`<div class="band-legend">${[['tl',trends],['ml',heats],['lv',['无','一级','二级','三级']]].map(([id,names])=>`<div>${names.map((n,j)=>`<span><i style="background:${palette[id][j]}"></i>${n}</span>`).join('')}</div>`).join('')}</div>
    <p>色带由左向右按交易日排列。倒三角标记过热，正三角标记恐慌，连续跨格只标首日。等权叠加按区间首日对齐。股债性价比使用独立的 0–100% 刻度，只作对照。</p><p>悬停查看，单击或轻触固定。拖动平移，按住 Ctrl 滚轮缩放。聚焦图表后按左右箭头逐日移动，按住 Shift 每次 20 日，Home / End 跳至两端，+ / − 缩放，0 复位，Esc 解除固定。</p>`
    const d1=$('[data-date="start"]'),d2=$('[data-date="end"]')
    for(const el of [d1,d2]){el.min=M.date[0];el.max=M.date[end]}
    d1.value=M.date[a];d2.value=M.date[b]
    const s=$('[data-thumb=start]'),e=$('[data-thumb=end]')
    for(const el of [s,e])el.max=end
    s.value=a;e.value=b;s.setAttribute('aria-valuetext',M.date[a]);e.setAttribute('aria-valuetext',M.date[b])
    $('.scrub-track').style.background=`linear-gradient(90deg,#213247 ${100*a/end}%,#67bde3 ${100*a/end}% ${100*b/end}%,#213247 ${100*b/end}%)`
    if(ew&&(!positive(M.wa[a])||!positive(M.ew[a]))) status('区间起点缺值，未绘制等权对照线。')
    else if(ew&&!positive(M.ew[b]))status('等权当日缺值，曲线在缺失处断开。')
    else if(!vals.length)status('该区间没有有效点位，请调整时间范围。')
    else status('')
    read(selected,pinned)
  }
  function notify() {
    options.onPick?.(selected,pinned)
    options.onRange?.(a,b)
  }
  function setRange(next,manual=true) {
    ;[a,b]=windowFor(M.date,next)
    custom=manual
    if(selected<a || selected>b || !pinned) {selected=b;pinned=false}
    draw()
    notify()
  }
  function jump(i,lock=true) {
    selected=clamp(i,0,end);pinned=lock
    if(selected<a||selected>b) {
      const span=b-a
      const start=clamp(selected-Math.round(span*.65),0,end-span)
      a=start;b=start+span;custom=true
      draw()
      options.onRange?.(a,b)
    }
    read(selected,pinned);options.onPick?.(selected,pinned)
  }
  function reset(){preference=options.range||(full?'3y':isOS?'5y':'1y');pinned=false;setRange(preference,false)}
  function zoom(mult,center) {
    const len=clamp(Math.round((b-a)*mult),20,end)
    const start=clamp(Math.round(center-(center-a)*len/(b-a)),0,end-len)
    setRange([start,start+len])
  }
  function indexAt(e) {
    const local=e.clientX-surface.getBoundingClientRect().left
    return clamp(Math.round(a+(local-view.left)*(b-a)/view.width),a,b)
  }
  const originalLabel=root.getAttribute('aria-label')
  function expand() {
    const on=root.classList.toggle('expanded')
    document.body.classList.toggle('no-scroll',on)
    $('[data-action=full]').setAttribute('aria-label',on?'退出放大':'放大图表')
    $('[data-action=full]').title=on?'退出放大':'放大图表'
    if(on) {root.setAttribute('role','dialog');root.setAttribute('aria-label','放大行情图');root.setAttribute('aria-modal','true');surface.focus({preventScroll:true})}
    else {root.removeAttribute('role');root.removeAttribute('aria-modal');if(originalLabel)root.setAttribute('aria-label',originalLabel);else root.removeAttribute('aria-label');$('[data-action=full]').focus({preventScroll:true})}
    draw()
  }
  listen(root,'click',e=>{
    const target=e.target.closest('button')
    if(!target)return
    if(target.dataset.range){preference=target.dataset.range;setRange(preference,false);return}
    const act=target.dataset.action
    if(act==='layers'||act==='details'){
      const panel=act==='layers'?$('.layer-panel'):$('.plot-help')
      panel.hidden=!panel.hidden
      $('[data-action='+act+']').setAttribute('aria-expanded',String(!panel.hidden))
      if(panel.hidden&&act==='layers')$('[data-action=layers]').focus({preventScroll:true})
    }
    if(act==='full')expand()
    if(act==='unpin')jump(b,false)
    if(act==='clear-highlight'){highlighted=0;options.onClear?.();draw()}
    if(act==='reset-layers'){layer=baseLayer();logarithm=false;emotions=false;scores=full;updateLayers();draw()}
  })
  listen(root,'change',e=>{
    const f=e.target,{layer:key,mode,date}=f.dataset
    if(key){if(f.checked)layer[mode].add(key);else layer[mode].delete(key);draw()}
    if(f.hasAttribute('data-log')){logarithm=f.checked;draw()}
    if(f.hasAttribute('data-score')){scores=f.checked;draw()}
    if(f.hasAttribute('data-heat')){emotions=f.checked;draw()}
    if(date) {
      if(!f.value||!f.validity.valid){announce('请选择快照范围内的有效日期');draw();return}
      const i=findDay(M.date,f.value)
      if((date==='start'&&i>b)||(date==='end'&&i<a)){announce('起始日期不能晚于结束日期');draw();return}
      if((date==='start'?b-i:i-a)<20)announce('已扩展至最短区间 21 个交易日')
      else if(M.date[i]!==f.value)announce('已对齐至最近交易日 '+M.date[i])
      setRange(date==='start'?[i,b]:[a,i])
    }
  })
  listen(root,'input',e=>{
    const t=e.target.dataset.thumb
    if(t)setRange(t==='start'?[Math.min(+e.target.value,b-20),b]:[a,Math.max(+e.target.value,a+20)])
  })
  listen(surface,'pointerdown',e=>{
    if(e.button!==0||!view||!e.isPrimary||pointer)return
    surface.setPointerCapture(e.pointerId)
    pointer={id:e.pointerId,x:e.clientX,start:a,last:b,moved:false}
  })
  listen(surface,'pointermove',e=>{
    if(!view||pointer&&pointer.id!==e.pointerId)return
    if(pointer){
      const delta=pointer.x-e.clientX
      if(Math.abs(delta)>6)pointer.moved=true
      if(pointer.moved){
        const span=pointer.last-pointer.start
        const start=clamp(pointer.start+Math.round(delta*span/view.width),0,end-span)
        if(a!==start){a=start;b=start+span;custom=true;pinned=false;selected=b;draw()}
      }
    } else if(!pinned&&e.pointerType!=='touch') read(indexAt(e),true)
  })
  listen(surface,'pointerleave',()=>{if(!pointer&&!pinned)read(selected,false)})
  listen(surface,'pointercancel',()=>{if(pointer?.moved)notify();pointer=null;read(selected,pinned)})
  listen(surface,'pointerup',e=>{
    if(!pointer||pointer.id!==e.pointerId)return
    if(!pointer.moved){const next=indexAt(e);if(pinned&&next===selected)jump(b,false);else jump(next)}
    else notify()
    pointer=null
  })
  listen(surface,'wheel',e=>{if(e.ctrlKey){e.preventDefault();zoom(e.deltaY>0?1.3:.74,indexAt(e))}},{passive:false})
  listen(surface,'keydown',e=>{
    const delta=e.shiftKey?20:1
    switch(e.key) {
      case 'ArrowLeft':case 'ArrowDown':jump(Math.max(a,selected-delta));break
      case 'ArrowRight':case 'ArrowUp':jump(Math.min(b,selected+delta));break
      case 'Home':jump(a);break
      case 'End':jump(b);break
      case 'Enter':case ' ':jump(pinned?b:selected,!pinned);break
      case '+':case '=':zoom(.7,selected);break
      case '-':zoom(1.3,selected);break
      case '0':reset();break
      default:return
    }
    e.preventDefault()
  })
  listen(document,'keydown',e=>{
    if(document.querySelector('dialog[open]'))return
    if(e.key==='Escape'){
      if(root.classList.contains('expanded'))expand()
      else if(!$('.layer-panel').hidden)$('[data-action=layers]').click()
      else if(!$('.plot-help').hidden)$('[data-action=details]').click()
      else if(pinned)jump(b,false)
    }
    if(e.key==='Tab'&&root.classList.contains('expanded')){
      const focusable=[...root.querySelectorAll('button,input,[tabindex="0"]')].filter(n=>n.getClientRects().length&&!n.disabled)
      if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable.at(-1).focus()}
      if(!e.shiftKey&&document.activeElement===focusable.at(-1)){e.preventDefault();focusable[0].focus()}
    }
  })
  const watcher=new ResizeObserver(()=>{if(surface.clientWidth!==view?.W)draw()})
  watcher.observe(surface)
  listen(window,'resize',()=>{if(root.classList.contains('expanded'))draw()})
  updateLayers()
  draw()
  notify()
  return {jump,reset,zoom:m=>zoom(m,selected),select:(i,j)=>setRange([i,j]),get bounds(){return [a,b]},get selected(){return selected},
    replace(next){M=next;events=keyEvents(M);draw();notify()},
    dispose(){destroyed=true;watcher.disconnect();disposers.abort();document.body.classList.remove('no-scroll')}}
}
