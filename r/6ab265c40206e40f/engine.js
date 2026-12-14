export const trends = ['下行','走平','上行']
export const heats = ['低温','常温','高温']
export const levels = ['未触发','一级预警','二级共振','三级极端']
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi))
export const valid = Number.isFinite
export const positive = v => valid(v) && v > 0
export const ratio = (v, base) => positive(base) && positive(v) ? v / base - 1 : null
export const cutoff = (dates, series) => dates[series.findLastIndex(valid)] || null

export function rebase(series, first, target) {
  const from = series[first]
  if (!positive(from) || !positive(target)) return series.map(() => null)
  return series.map(v => positive(v) ? v / from * target : null)
}

export function pulsePath(series, start, end, x, y) {
  let d = '', pen = false
  for (let i=start; i<=end; i++) {
    const value = series[i]
    if (!valid(value)) { pen = false; continue }
    const py = y(value)
    if (!valid(py)) { pen = false; continue }
    d += (pen ? 'L' : 'M') + x(i).toFixed(2) + ' ' + py.toFixed(2)
    pen = true
  }
  return d
}

export function findDay(dates, date, mode='nearest') {
  let l = 0, r = dates.length-1
  while (l<r) {
    const i = (l+r) >> 1
    if (dates[i] < date) l = i+1
    else r = i
  }
  if (!l || mode==='next' || dates[l]===date) return l
  const target = Date.parse(date)
  return target-Date.parse(dates[l-1]) <= Date.parse(dates[l])-target ? l-1 : l
}

export function windowFor(dates, range, last=dates.length-1) {
  const n = dates.length
  let start=0, end=clamp(last,0,n-1)
  if (Array.isArray(range)) {
    start = clamp(Math.round(range[0]),0,n-1)
    end = clamp(Math.round(range[1]),0,n-1)
    if (start>end) [start,end]=[end,start]
  } else if (range!=='all') {
    const date = dates[end]
    const d = new Date(date+'T00:00:00Z')
    if (range==='ytd') start=findDay(dates,date.slice(0,4)+'-01-01','next')
    else if (/^\d+[ym]$/.test(range)) {
      if (range.endsWith('y')) d.setUTCFullYear(d.getUTCFullYear()-parseInt(range))
      else {
        const day=d.getUTCDate()
        d.setUTCDate(1)
        d.setUTCMonth(d.getUTCMonth()-parseInt(range))
        d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()))
      }
      const cut=d.toISOString().slice(0,10)
      start = findDay(dates,cut,'next')
      if (dates[start]===cut) start++
    }
  }
  if (end-start<20) {
    start = Math.max(0,end-20)
    end = Math.min(n-1,start+20)
  }
  return [start,end]
}

export const keyEvents = M => M.ov.flatMap((x,i)=>x && M.ov[i-1]!==x ? [i] : [])

// Tally a candidate from the published rounded readings. Never use it to set a regime.
function pending(M, i, isTrend) {
  const band = isTrend ? M.tl : M.ml, series = isTrend ? M.trend : M.temp
  const need = isTrend ? 5 : 3
  const rules = isTrend ? M.rules.trend : M.rules.temp
  const high = isTrend ? 'up' : 'high', low = isTrend ? 'down' : 'low'
  const candidate = j => {
    const v = series[j]
    if (!valid(v)) return null
    if (band[j]===0 && v<=rules.exit[low]) return 0
    if (band[j]===2 && v>=rules.exit[high]) return 2
    return v>rules.enter[high] ? 2 : v<rules.enter[low] ? 0 : 1
  }
  const next = candidate(i)
  if (next===null || next===band[i]) return null
  let days = 0
  for (let j=i; j>=0 && band[j]===band[i] && candidate(j)===next && days<need; j--) days++
  return days>=need ? null : {name:(isTrend?trends:heats)[next],days,need}
}

export function point(M,i) {
  const cell=M.c[i], cross=M.ov[i], level=M.lv[i]
  const trend=trends[2-Math.floor((cell-1)/3)], heat=heats[(cell-1)%3]
  let since=i
  while (since>0 && M.c[since-1]===cell) since--
  const caption = cross===1?'恐慌出清':cross===2?'过热冲顶':trend+' · '+heat
  const confirm = cross?'跨格确认':[3,9].includes(cell)?'未确认':'常规格'
  return {i,cell,level,trend,heat,caption,confirm,cross,since,count:i-since+1,
    observation:M.cf[i]===1&&!cross,
    candidate:pending(M,i,true), thermal:pending(M,i,false),
    legacyDays:M.cf.slice(Math.max(0,i-19),i+1).filter(v=>v===1).length,
    crossDays:M.ov.slice(Math.max(0,i-19),i+1).filter(Boolean).length}
}

export function chartData(D, L, M) {
  const offset=D.dates.indexOf(M.date[0])
  if (offset<0 || M.date.some((day,i)=>D.dates[offset+i]!==day)) throw Error('市场状态与超跌交易日历不一致')
  const out={date:D.dates,wa:D.close.WA,ew:D.close.EW,lv:L.lv,ne:L.ne,erp:D.ov.v}
  for (const key of ['c','ov','cf','tl','ml','trend','temp','heat','panic','rp']) {
    out[key]=Array(offset).fill(null).concat(M[key])
  }
  return out
}

export function scoreTrail(M,end) {
 const first=Math.max(0,end-19)
 return M.date.slice(first,end+1).map((date,k)=>{
   const i=first+k,trend=M.trend[i],temp=M.temp[i]
   return {i,date,trend,temp,usable:valid(trend)&&valid(temp)}
 })
}
