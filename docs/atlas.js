import { icon, action, esc, announce, data, link, pct } from './ui.js'
import { overview } from './overview.js'

const main=document.querySelector('#main')
const finder=document.querySelector('#finder'), guide=document.querySelector('#guide')
const menu={
 today:['市场总览','today','grid'],timeline:['历史复盘','timeline','chart'],
 oversold:['超跌分级','oversold','pulse'],lib:['指标库','lib','library'],
 lowfreq:['低频研究','lowfreq','events'],grid:['状态矩阵','timeline'],
 eval:['验证与限制','timeline'],method:['方法与数据','method'],subitems:['指标拆解','today']
}
function setup(){
  document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.closest('footer')?14:19))
  document.querySelectorAll('#nav a').forEach(el=>{
    const [name,,glyph]=menu[el.dataset.view]
    el.innerHTML=icon(glyph,19)+'<span>'+name+'</span>'
  })
  document.querySelector('.skip').onclick=e=>{e.preventDefault();main.focus({preventScroll:true});main.scrollIntoView({block:'start'})}
  document.querySelector('[data-action=help]').onclick=help
  document.querySelector('[data-action=search]').onclick=search
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.ctrlKey||e.altKey||e.target.matches('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]')||document.querySelector('.expanded'))return
    if(e.key==='/'){e.preventDefault();search()}
    if(e.key==='?'){e.preventDefault();help()}
  })
  for(const dialog of [finder,guide]) {
    dialog.addEventListener('click',e=>{
      if(e.target.closest('[data-action=close],a'))dialog.close()
      if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}
    })
  }
}
function help(){
  guide.innerHTML=`<div class="dialog-head"><h2 id="guide-title">读懂市场图谱</h2>${action('close','关闭帮助','close')}</div>
  <div class="guide-body">
  <h3>先看格位，再看证据</h3><p>趋势分描述方向，温度分衡量波动及情绪的极端程度。高温也会出现在下行市场。连续越线达到规定天数后才会换档。</p>
  <p>只有明确跨格规则能确认冲顶或出清。普通辅助条件只供观察。超跌分级、低频研究和股债性价比不参与格位判定。</p>
  <h3>从图上选择交易日</h3><p>移动查看读数，点击或轻触固定日期。用日期两侧的箭头逐日回放，点击“回到截止日”复位。图层支持叠加和副图。</p>
  <dl class="shortcuts"><dt>搜索指标</dt><dd><kbd>/</kbd></dd><dt>图表逐日定位</dt><dd><kbd>←</kbd> <kbd>→</kbd></dd><dt>图表缩放</dt><dd><kbd>+</kbd> <kbd>−</kbd></dd><dt>解除固定或关闭窗口</dt><dd><kbd>Esc</kbd></dd></dl>
  ${link('method','查看数据日期和判定口径')}</div>`
  guide.showModal()
}
async function search(){
  finder.innerHTML=`<div class="dialog-head"><h2 id="find-title">搜索指标</h2>${action('close','关闭搜索','close')}</div><label class="find-input">${icon('search')}<input aria-label="输入指标名称或编号" placeholder="输入名称或编号，如 破净率、MS-10" type="search" autocomplete="off"></label><div class="matches"><p>正在读取指标库…</p></div>`
  finder.showModal()
  const input=finder.querySelector('input'), list=finder.querySelector('.matches')
  input.focus()
  try{
    const lib=await data('library')
    const rows=Object.entries(lib.meta)
    const render=()=>{
      const q=input.value.toLowerCase().replaceAll(' ','')
      const hits=q?rows.filter(([id,m])=>(id+m.name+m.l2).toLowerCase().replaceAll(' ','').includes(q)):rows.filter(([id])=>['MS-05-01','MS-10-01','MS-11-01','MS-30-01','OS-04-03','MS-27-01'].includes(id))
      list.innerHTML=`<p aria-live="polite">${q?'匹配 '+hits.length+' 项':'常用指标'}</p>`+hits.map(([id,m])=>`<a href="#lib?id=${esc(id)}"><span>${esc(m.name)}<small>${id}</small></span><b>${pct(m.lastP)}</b>${icon('right',14)}</a>`).join('')+(!hits.length?'<p>试试更短的关键词，或<a href="#lib">查看全部指标</a></p>':'')
    }
    input.oninput=render
    input.onkeydown=e=>{
      if(e.key==='Enter')list.querySelector('a')?.click()
      if(e.key==='ArrowDown'){e.preventDefault();list.querySelector('a')?.focus()}
    }
    list.onkeydown=e=>{
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){
        e.preventDefault()
        const rows=[...list.querySelectorAll('a')],i=rows.indexOf(e.target)
        ;(rows[i+(e.key==='ArrowDown'?1:-1)]||input).focus()
      }
    }
    render()
  }catch{ list.innerHTML='<p role="alert">指标索引读取失败，请关闭后重试。</p>'}
}
function top(name) {
  const history=['timeline','grid','eval'].includes(name)
  if(history)return `<div class="tabs" role="navigation" aria-label="历史复盘视图">${['timeline','grid','eval'].map((k,i)=>`<a href="#${k}" ${k===name?'aria-current="page"':''}>${['历史时间线','状态矩阵','模型验证'][i]}</a>`).join('')}</div>`
  if(name==='today')return ''
  const labels={oversold:'28 项独立指标 · 四类条件',lowfreq:'32 个单项 · 13 个组合',lib:'138 项独立指标 · 153 个条目',method:'模型口径与数据覆盖',subitems:'五项趋势 · 四项温度'}
  return `<div class="page-head"><h1>${menu[name][0]}</h1><span>${labels[name]}</span><span class="asof">${icon('calendar',15)} ${name==='lowfreq'?'2026-12-03':'2026-12-11'}</span></div>`
}
let cleanup, ticket=0
async function route(){
  const [hash,searchString='']=location.hash.slice(1).split('?')
  if(hash==='main'){main.focus();return}
  const params=new URLSearchParams(searchString)
  const name=Object.hasOwn(menu,hash)?hash:hash.startsWith('si-')||hash.startsWith('subitems-')?'subitems':'today'
  if(hash==='subitems-confirm')params.set('section','rules')
  if(hash==='grid'&&params.get('tab')==='eval'){location.replace('#eval');return}
  const turn=++ticket
  const [title,active]=menu[name]
  document.title='A股市场图谱 · '+title
  for(const el of document.querySelectorAll('#nav a,.mast-tools a')){
    if(el.hash==='#'+active)el.setAttribute('aria-current','page')
    else el.removeAttribute('aria-current')
  }
  guide.close();finder.close()
  cleanup?.();cleanup=null
  const next=document.createElement('div')
  next.className='dashboard page-'+name
  const content=document.createElement('div')
  content.className='content'
  next.innerHTML=top(name)
  next.append(content)
  const fallback=main.querySelector('.fallback')
  delete main.dataset.ready
  if(!fallback){content.innerHTML='<p class="pending" role="status">正在读取快照…</p>';main.replaceChildren(next)}
  const hot=()=>ticket===turn
  try {
    const needsMarket=['today','timeline','subitems','grid','eval','oversold'].includes(name)
    const M=needsMarket?await data('market'):null
    if(!hot())return
    if(fallback)main.replaceChildren(next)
    window.scrollTo(0,0)
    if(turn>1)main.focus({preventScroll:true})
    let destroy
    if(name==='today'||name==='timeline')destroy=overview(content,M,params,name==='timeline')
    if(name==='lib')destroy=await (await import('./library.js')).mountLibrary(content,params)
    if(name==='lowfreq')destroy=await (await import('./events.js')).mountEvents(content,params)
    if(name==='grid'||name==='eval'){
      if(name==='eval')params.set('tab','eval')
      destroy=await (await import('./matrix.js')).mountMatrix(content,params,M)
    }
    if(name==='method'||name==='subitems')destroy=await (await import('./research.js')).study(content,name,params,M)
    if(name==='oversold')destroy=await (await import('./oversold.js')).mountOversold(content,params,M)
    if(!hot()){if(typeof destroy==='function')destroy();return}
    if(typeof destroy==='function')cleanup=destroy
    main.dataset.ready=name
    if (turn===1 && !params.get('id') && !params.get('section') && !params.get('signal')) window.scrollTo(0,0)
    if (hash==='help')help()
  } catch(error){
    if(!hot())return
    const warning=document.createElement('div')
    warning.className='problem'
    warning.innerHTML=`<p role="alert">未能载入${title}。${fallback?'下方保留原快照摘要。':'请检查网络后重试。'}</p><button type="button">重新读取</button>`
    warning.querySelector('button').onclick=()=>location.reload()
    if(fallback)main.replaceChildren(warning,fallback)
    else content.replaceChildren(warning)
    console.error(error)
  }
}
if(new URLSearchParams(location.search).get('static')!=='1') {
  setup()
  window.addEventListener('hashchange',route)
  route()
} else {
  document.body.classList.add('static')
  announce('已切换到静态摘要')
}
