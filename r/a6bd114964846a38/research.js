import { data, num, pct, icon, link, spark, esc } from './ui.js'
import { rules } from './overview.js'

function proof(name,score,description,series,formula,ids,extra='',temperature=false) {
  return `<details class="proof">
  <summary><span>${name}</span><span class="raw">${description}</span>${spark(series,{min:temperature?0:-1,max:1,rule:temperature?.66:0})}<b>${temperature?pct(score):num(score,2,true)}</b>${icon('down',16)}</summary>
  <div class="proof-body"><p>${formula}</p>${extra?`<p>${extra}</p>`:''}
  <div class="source-links">${ids.map(id=>link('lib?id='+id,id)).join('')}</div></div></details>`
}
function condition(title,note,rows,rule='全部满足',kind='') {
  return `<article class="shell gate"><div class="section-line"><h3>${title}</h3><span class="gate-state">${kind||'未触发'}</span></div><p>${note}</p><div class="gate-name">${rule}</div>
  ${rows.map(([name,value,threshold,ok,id])=>`<div class="gate-row"><div>${id?link('lib?id='+id,name):name}</div><b>${value}</b><span>${threshold}</span><em class="${ok?'pass':''}">${ok?'满足':'不足'}</em></div>`).join('')}</article>`
}
function method() {
  const rows=[
   ['中证全指','2004-12-31','2026-12-11','000985 · 中证指数公司日线。2015 年前采用 Tushare 指数日线。'],
   ['等权全 A 与广度','2002-01-04','2026-12-11','Tushare 个股日线，2014-04-16 起使用腾讯行情和除权资料。'],
   ['破净率与 ST 标记','历史名录','2026-12-11','2013-11-01 起使用 baostock。更早日期按个股市净率和更名记录还原。'],
   ['30 日平值 IV','分品种起算','2026-12-11','截至 12 月 7 日用 iFinD 合约隐含波动率。之后用 Tushare 期权收盘价反推，属于替代口径。'],
   ['股债性价比','2015-01-06','2026-11-20','兴证金工改进股债性价比 3.0 分位。只作参照，尾部缺失不向前填充。'],
   ['市场状态','2007-03-07','2026-12-11','4,807 个交易日。保留公开档位，按明确跨格标记判定特殊状态。'],
   ['超跌分级','2004-03-16','2026-12-11','5,528 个交易日。独立的四类累计分位计数，早期指标覆盖不完整。'],
   ['低频研究','冻结样本','2026-12-03','以研究包日期为准。单项读数可能更早，参见每条记录的日期。']
  ]
  return `<section class="shell methods"><div class="section-line"><h2>数据时点</h2><span>收盘后快照 · 不自动更新</span></div>
  <p>各项使用自身可得日期。日历以市场交易日为准，空值显示为横线。所有日期采用中国标准时间。</p>
  <div class="scroll-table" role="region" aria-label="数据覆盖范围" tabindex="0"><table class="table source-table"><thead><tr><th>序列</th><th>开始</th><th>截至</th><th>来源与处理</th></tr></thead><tbody>
  ${rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div></section>
  <div class="methods-grid">
  <section class="shell methods"><h2>如何读状态</h2>
  <h3>分数和档位</h3><p>趋势是五项截断到 [−1, 1] 的子分等权平均。温度是波动率、期权隐含波动率、相关性、情绪极端度的有效分位等权平均。高温表示市场活动趋于极端，三个趋势档中都可能出现。</p>
  <p>趋势进入线为 ±0.33。上行退出需低于 +0.25，下行退出需高于 −0.25。温度低于 0.33 为低温候选，高于 0.66 为高温候选。低温退出需高于 0.40，高温退出需低于 0.60。趋势连续 5 日、温度连续 3 日才能换档，返回当前档即清零。</p>
  <h3>边界和确认</h3><p>两维到最近档界的最短距离除以 0.33，限于 0 至 1，即边界置信度。距离不超过 0.10 时标为过渡态。方向针对最近档界，可能与换档候选不同。</p>
  <p>只有明确的过热、恐慌跨格条件能确认冲顶或出清。旧版额外的 53 个普通顶部日和 18 个普通底部日只作观察。历史格位不变。候选进度根据公开分数计算，分数保留三位小数，临界日可能受舍入影响。</p>
  ${link('subitems','逐项查看阈值及读数')}</section>
  <section class="shell methods"><h2>如何读样本</h2>
  <h3>样本池与分位</h3><p>等权股票池剔除停牌和上市不足 60 个交易日的股票，涨跌停统计再剔除 ST 和退市整理期。分位按窗口内不高于当日读数的有效比例计算。窗口默认 1,260 日，换手率 756 日，PE 2,520 日。有效覆盖低于 40% 时不计算。</p>
  <h3>不同的统计分母</h3><p>指标库保留 153 条映射，按指标来源去重为 138 项。极端档取最低或最高 5% 且历史事件至少 3 次，另计取值触发项。默认标的是中证全指，观察期 20 日。超跌仅使用 28 个同向化指标，两者不能相加。</p>
  <p>九格按起始日分段，部分前段收益跨入后段。验证页另列剔除跨期样本的均值。超跌按触发段首、次日收盘和满期结果分别统计。低频信号属于独立研究。部分历史样本重叠，参数在样本内选择，历史表现不代表未来。</p>
  ${link('eval','查看分段结果和限制')}</section></div>
  <section class="shell methods"><h2>版本与复核</h2><p>本版仅展示既有公开快照及其研究统计，未独立复核全部底层行情的历史可得性。第三方指数、数据与商标归相应权利人。本站不授予数据下载再分发、商用行情转售或其他第三方数据权利。商业使用需另行核实授权。研究读数不构成投资建议。</p>
  <div class="source-links"><a class="plainlink" href="https://github.com/8scolding8/a-share-market-state/tree/57d3b08d2a60e0d3f1f358eaad9da61c1309f25f/docs" rel="noopener noreferrer">原始公开快照 · 57d3b08 ${icon('out',15)}</a><a class="plainlink" href="${new URL('./data/manifest.json',import.meta.url).href}">数据摘要 · SHA-256 ${icon('out',15)}</a></div></section>`
}
export async function study(root,name,params,M) {
  if(name==='method'){root.innerHTML=method();return}
  const L=await data('library'), z=L.meta
  const ivIds=['MS-15-01','MS-15-02','MS-15-04']
  const iv=Array.from({length:60},(_,j)=>{
    const a=ivIds.map(k=>z[k].pTrail[j]).filter(Number.isFinite)
    return a.length?a.reduce((s,v)=>s+v,0)/a.length:null
  })
  const latest=M.date.length-1
  const sentiment=M.heat.slice(-60).map((v,i)=>Math.max(v,M.panic.at(i-60)))
  const t=rules.map(([n,k,id,label,raw,formula])=>proof(n,M.sub[k][latest],label+' '+raw,M.sub[k].slice(-60),'子分 = '+formula+'，上限 +1，下限 −1。',k==='t_mom'?[id,'OS-01-06']:id?[id]:[],k==='t_slope'?'TS-WA-20-5 与 TS-EW-20-5，分别为 −0.85% 和 −1.75%。此处使用 20 日线，底部修复仍看 60 日线。':'')).join('')
  const heat=proof('已实现波动率',M.rv[latest],'RV20 '+pct(z['MS-10-01'].lastV),M.rv.slice(-60),'中证全指 20 日已实现波动率的 1,260 日分位。',['MS-10-01'],'',true)
   +proof('期权隐含波动率',iv.at(-1),'3 / 3 品种 · 替代口径',iv,'300ETF、50ETF、500ETF 的 30 日平值 IV 分位按有效品种等权。',ivIds,ivIds.map((id,i)=>['300ETF','50ETF','500ETF'][i]+' '+pct(z[id].lastV)+'，分位 '+pct(z[id].lastP)).join(' · ')+'。12 月 8 日起以期权收盘价反推。',true)
   +proof('平均相关性',M.corr[latest],'相关系数 '+num(z['MS-11-01'].lastV,3),M.corr.slice(-60),'所有有效股票对的 20 日收益相关系数等权平均，再取 1,260 日分位。',['MS-11-01'],'',true)
   +proof('情绪极端度',sentiment.at(-1),'热 53.5% / 恐慌 50.6%',sentiment,'取两个合成值中的较大值。热度取涨停分位、换手分位、1 减跌停分位的均值。恐慌将涨停和跌停互换。',['OS-13-02','OS-04-02','MS-18-01'],'涨停占比 1.14%，跌停占比 0.12%，换手率 1.96%。',true)
  const gates=condition('恐慌跨格','同时满足时直接进入第 9 格，确认恐慌出清。',[
    ['跌停占比分位','47.8%','> 95%',false,'OS-04-02'],['平均相关性分位','94.5%','> 95%',false,'MS-11-01']])
   +condition('过热跨格','条件成立时直接进入第 3 格。同日两侧满足时，过热优先。',[
    ['全 A PE 分位','64.8%','> 85%',false,'MS-27-01'],['热合成','53.5%','> 90%',false],['趋势档','下行','上行',false],['加权与等权收益差分位','84.8%','> 90%',false,'MS-04-01'],['A/D 线背离','0','等于 −1',false,'MS-08-03']],'前两项全部满足，且后三项任一满足')
   +condition('普通底部条件','只作观察。两项同时满足也不列入正式确认。',[
    ['破净率分位','91.4%','> 90%',true,'OS-04-03'],['破净率 5 日变化','−1.29 个百分点','> 2 个百分点',false]],'旧版要求全部满足','观察 1 / 2')
   +condition('普通顶部条件','只作观察。本日处于第 9 格，不套用第 3 格的辅助判断。',[
    ['距 250 日高点','−25.6%','> −5%',false,'OS-01-09'],['全 A PE 分位','64.8%','> 85%',false,'MS-27-01']],'旧版要求全部满足','观察 0 / 2')
  const repair=condition('底部修复观察','20 日回看沿用原版做对照。全样本中没有满足所有条件的日期。',[
    ['趋势档','下行','下行',true],['20 日内曾在第 9 格','12 月 11 日','近 20 日',true],['站上 20 日线占比','68.7%','> 30%',true,'MS-05-01'],
    ['5 日内 RV 分位回落','93.2% → 92.4%','从 > 90% 降至 < 70%',false,'MS-10-01'],['等权 5 日最低值','13,079.4 → 12,894.0','高于 5 日前',false],
    ['两条 60 日线斜率','−5.93% / −5.37%','均 < 0',true],['IV 分位连续 3 日下降','64.9% → 65.0% → 61.1% → 59.2%','连续 3 日',false]],'全部满足','4 / 7 项满足')
  root.innerHTML=`<div class="study-nav"><button data-go="trend">趋势分</button><button data-go="temp">温度分</button><button data-go="rules">确认规则</button><button data-go="repair">底部修复</button>${link('method','方法与数据')}</div>
  <section class="shell proofs" id="trend"><div class="section-line"><h2>趋势分 <b>${num(M.trend[latest],3,true)}</b></h2><span>5 项等权 · 近 60 日走势</span></div>
  <p>每个分项限制在 −1 到 +1 之间。表中分项经舍入，合计使用原始精度。走平候选已连续 2 天，换档需要连续 5 天。</p>${t}</section>
  <section class="shell proofs" id="temp"><div class="section-line"><h2>温度分 <b>${num(M.temp[latest],3)}</b></h2><span>4 / 4 项有效 · 近 60 日分位</span></div>
  <p>有效项等权平均，缺值不补零。温度高于 0.66 为高温候选，低于 0.60 连续 3 天才退出高温。</p>${heat}</section>
  <div id="rules" class="gates">${gates}</div><div id="repair">${repair}</div>`
  function go(id){root.querySelector('#'+id)?.scrollIntoView({block:'start'})}
  root.querySelectorAll('[data-go]').forEach(btn=>btn.onclick=()=>go(btn.dataset.go))
  const target=params.get('section')
  if(['trend','temp','rules','repair'].includes(target))go(target)
}
