const num=(v,d=0)=>v.toLocaleString('en-US',{maximumFractionDigits:d,minimumFractionDigits:d})
const fmt=(v,i)=> v==null?'—': i===1?num(v,2)+'%':i===2?'$'+num(v,2):i===3?num(v)+' ms':num(v)
const compact=v=>v>=1e6?+(v/1e6).toFixed(2)+'M':v>=1000?+(v/1000).toFixed(1)+'K':num(v,2)
const date=d=>new Date(d+'T00:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
function groupRows(rows,key){
  const groups=Object.create(null)
  for(const row of rows)(groups[row[key]]??=[]).push(row)
  return groups
}
function aggregate(rows){
  const sum=k=>rows.reduce((s,r)=>s+r[k],0)
  const latency=rows.filter(r=>r.p95_ms!=null)
  const requests=sum('requests')
  return [rows.length?requests:null,requests?100*sum('errors')/requests:null,
    rows.some(r=>r.cost_usd!=null)?sum('cost_usd'):null,
    latency.length?latency.reduce((s,r)=>s+r.p95_ms,0)/latency.length:null]
}

export {num,fmt,compact,date}
export const trendMetrics=['Requests','Error rate','Cost','P95 latency']
export const axisLabel=(v,index)=>index===0?compact(v):index===2?'$'+num(v):fmt(v,index)

export function summarize(records,dates,begin,end,selected=[],query=""){
  const active=new Set(selected)
  const days=dates.filter(d=>d>=begin&&d<=end)
  const rows=records.filter(r=>r.date>=begin&&r.date<=end&&(!active.size||active.has(r.service))&&
    (r.service+' '+r.region).includes(query.trim().toLowerCase()))
  const regionCount=a=>new Set(a.map(r=>JSON.stringify([r.service,r.region]))).size
  const daily=a=>{
    const groups=groupRows(a,'date')
    return days.map(d=>aggregate(groups[d]||[]))
  }
  // Only compare consecutive calendar dates, even for irregular imports.
  let n=Math.min(7,Math.floor(days.length/2))
  while(n && Date.parse(days.at(-1))-Date.parse(days.at(-2*n))!==(2*n-1)*86400000)n--
  const dayIndex=new Map(days.map((day,i)=>[day,i]))
  function errorTrend(data){
    const values=new Array(days.length)
    for(const [day,group] of Object.entries(groupRows(data,'date'))){
      values[dayIndex.get(day)]=aggregate(group)[1]
    }
    return values
  }
  function compare(a,expected=n){
    const start=days[days.length-2*n],split=days[days.length-n]
    const prev=a.filter(r=>r.date>=start&&r.date<split),recent=a.filter(r=>r.date>=split)
    const before=aggregate(prev),after=aggregate(recent)
    const complete=expected>0&&prev.length===recent.length&&prev.length===expected*regionCount(a)
    const change=after.map((v,i)=>complete&&before[i]&&v!=null&&
      !(i===2&&[...prev,...recent].some(r=>r.cost_usd==null))&&
      !(i===3&&[...prev,...recent].some(r=>r.p95_ms==null))?100*(v/before[i]-1):null)
    return {before,after,change}
  }
  const byName=groupRows(rows,'service')
  const list=Object.keys(byName).sort().map(name=>{
    const data=byName[name]
    if(!data?.length)return null
    const stats=compare(data)
    const risk=[1,3].filter(i=>stats.change[i]>=50&&(i===3||stats.after[1]-stats.before[1]>=.25))
    return {name,region:[...new Set(data.map(r=>r.region))].join(', '),total:aggregate(data),risk,...stats}
  }).filter(Boolean)
  const alert=list.filter(s=>s.risk.length).sort((a,b)=>b.after[1]-a.after[1])[0]
  const total=aggregate(rows),series=daily(rows)
  // Exclude the corresponding day in both windows when coverage differs.
  const matched=[],required=regionCount(rows)
  for(let i=0;i<n;i++){
    const pair=[days.at(i-2*n),days.at(i-n)]
    if(pair.every(d=>rows.filter(r=>r.date===d).length===required)) matched.push(...pair)
  }
  const count=matched.length/2
  const {change}=compare(rows.filter(r=>matched.includes(r.date)),count)
  const comparison=[]
  if(active.size>1){
    const names=[...new Set(records.map(r=>r.service))].sort()
    names.forEach((name,i)=>{
      if(!byName[name])return
      const points=Object.entries(groupRows(byName[name],'date'))
        .map(([day,group])=>[dayIndex.get(day),aggregate(group)])
        .sort((a,b)=>a[0]-b[0])
      comparison.push({name,color:serviceColor(i),points})
    })
  }
  return {comparison,days,rows,byName,errorTrend,list,alert,total,series,change,count,n}
}


// Keep the series identity independent of the active filters and table sort.
const palette=['#3974eb','#d75d25','#079780','#9158df','#cf4382','#159ac1','#b78912','#729632']
function serviceColor(index){
  if(index<palette.length)return palette[index]
  const hue=(index*137.508)%360
  const channel=n=>{
    const k=(n+hue/30)%12
    const v=.47-.32*Math.max(-1,Math.min(k-3,9-k,1))
    return Math.round(v*255).toString(16).padStart(2,'0')
  }
  return '#'+[0,8,4].map(channel).join('')
}

// Both renderers use the same scale, including the space above and below the data.
// A missing value starts a new segment rather than drawing a line through the gap.
export function comparisonChart(comparison,index,days){
  const readings=[]
  const lines=comparison.map(({name,color,points})=>{
    const segments=[],values=new Map()
    let previous=-2
    for(const [i,metrics] of points){
      const v=metrics[index]
      if(v==null)continue
      if(i!==previous+1)segments.push([])
      segments.at(-1).push([i,v])
      readings.push(v)
      values.set(i,v)
      previous=i
    }
    return {name,color,segments,values}
  })
  if(!readings.length)return {lines,empty:true}
  const min=Math.min(...readings),max=Math.max(...readings)
  const padding=(max-min||max*.1||1)*.13
  const low=Math.max(0,min-padding),high=max+padding
  const x=i=>days.length===1?.5:i/(days.length-1)
  const y=v=>(high-v)/(high-low)
  return {lines,low,high,x,y}
}