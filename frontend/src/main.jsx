import ComparisonTrend from './components/ComparisonTrend'
import ServiceFilter from './components/ServiceFilter'
import {num,fmt,compact,date,summarize,axisLabel,trendMetrics} from './lib/dashboard.mjs'
import ExportButton from './components/ExportButton'
import ImportPage from './components/ImportPage'
import React,{useState,useId} from 'react'
import {createRoot} from 'react-dom/client'
import {Sun,Moon,Layers,CalendarDays,ChevronDown,Search,X,ArrowRight,ArrowUpRight,ArrowDownRight,TriangleAlert,Database,CheckCircle2,ArrowUpDown,ShieldCheck,CircleDollarSign,ChartNoAxesCombined,Globe,KeyRound,Bell,Image,FileText,BookOpen,CreditCard} from 'lucide-react'

const columns=[['Service','name'],['Region'],['Requests',0],['Error rate',1],['Avg daily p95',3],['Cost',2],['Error trend']]
const cardLabels=['Total requests','Error rate','Total cost']
const palettes = {
  light: ['#3468ee','#ec6340','#0a9982','#8353d1'],
  dark: ['#82adff','#ff926f','#4ed8bb','#c3a2ff']
}
const icons=[ChartNoAxesCombined,TriangleAlert,CircleDollarSign]
const services={search:Search,'auth-api':KeyRound,'payments-api':CreditCard,notifications:Bell,'media-resize':Image,reports:FileText,ledger:BookOpen,'web-gateway':Globe}
function Trend({values,color,big=false,days,index}){
  const id=useId()
  const [hover,setHover]=useState(null)
  const valid=values.filter(x=>x!=null)
  if(!valid.length)return big?<div className="empty">No readings</div>:null
  const max=Math.max(...valid),min=Math.min(...valid)
  const span=max-min||max*.1||1
  const low=Math.max(0,min-span*.13), high=max+span*.13
  const x=i=>values.length===1?50:i*100/(values.length-1)
  const y=v=>100*(high-v)/(high-low)
  const lines=[]
  values.forEach((v,i)=>{
    if(v==null)return
    if(values[i-1]==null)lines.push([])
    lines.at(-1).push([x(i),y(v)])
  })
  const h=hover!=null&&hover<values.length?hover:null
  function point(e){
    const box=e.currentTarget.getBoundingClientRect()
    setHover(Math.max(0,Math.min(values.length-1,Math.round((e.clientX-box.left)/box.width*(values.length-1)))))
  }
  const labels=big?[...new Set(Array.from({length:7},(_,i)=>Math.round(i*(days.length-1)/6)))]:[]
  return <div className={big?(index===3?'plot latencyPlot':'plot'):'spark'} style={{color}}>
    {big&&[0,1,2,3,4].map(i=>{
      const v=high-(high-low)*i/4
      return <div key={i} className="grid" style={{top:i*25+'%'}}><span>{axisLabel(v,index)}</span></div>
    })}
    <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={color} stopOpacity=".22"/><stop offset="100%" stopColor={color} stopOpacity=".01"/></linearGradient></defs>
      {lines.map((line,k)=>{
        const p='M'+line.join(' L')
        return <g key={k}><path d={p+' V100 H'+line[0][0]+' Z'} fill={'url(#'+id+')'}/>
          <path d={p} stroke={color} strokeWidth={big?2.6:1.8} vectorEffect="non-scaling-stroke" fill="none" strokeLinejoin="round"/></g>
      })}
    </svg>
    {values.map((v,i)=>v!=null&&(values[i-1]==null&&values[i+1]==null||big&&i===(h??values.length-1))&&<b key={i} style={{left:x(i)+'%',top:y(v)+'%'}}/>)}
    {labels.map(i=><small key={i} style={{left:x(i)+'%'}}>{date(days[i])}</small>)}
    {big&&<div className="hit" onPointerDown={point} onPointerMove={point} onPointerLeave={e=>{if(e.pointerType==="mouse")setHover(null)}}>
      {h!=null&&<><div className="cursor" style={{left:x(h)+'%'}}/><aside style={{left:"clamp(76px, "+x(h)+"%, 100% - 76px)"}}>{date(days[h])} · {fmt(values[h],index)}</aside></>}
    </div>}
  </div>
}
function Dashboard({records,issues,filename,temporary,colors,popup,show}){
  const dates=[...new Set(records.map(r=>r.date))].sort()
  const names=[...new Set(records.map(r=>r.service))].sort()
  const first=dates[0],last=dates.at(-1)
  const [range,setRange]=useState([first,last])
  const [begin,end]=range
  const [selected,choose]=useState([])
  const [query,search]=useState('')

  const [metric,select]=useState(1)
  const [sort,order]=useState([1,-1])
  const reset=()=>{choose([]);search('');setRange([first,last])}
  const summary=summarize(records,dates,begin,end,selected,query)
  const {days,rows,byName,errorTrend,list,alert,total,series,change,count,n}=summary
  const [limit,setLimit]=useState(50)
  const [key,dir]=sort
  list.sort((a,b)=>dir*(key==='name'?a.name.localeCompare(b.name):a.total[key]-b.total[key]))
  const inspect=name=>{choose([name]);search('');select(1);window.scrollTo({top:0,behavior:'smooth'})}
  return <>
    <main className="wrap">
      <div className="row title"><div className="heading"><h1>{filename?'Upload results':'Service overview'}</h1><span>{filename||'service-usage.json'}</span></div>
        <ExportButton rows={rows} begin={begin} end={end} report={{...summary,begin,end,selected,query,filename}}/>
      </div>
      {temporary&&<p role="alert">Browser storage unavailable. Results will be lost when you leave this page.</p>}
      <div className="filters row">
        <div className="control find"><Search/><input placeholder="Search services or regions" aria-label="Search services or regions" value={query} onChange={e=>search(e.target.value)}/>{query&&<button className="plain clear" aria-label="Clear search" onClick={()=>search('')}><X/></button>}</div>
        <ServiceFilter names={names} selected={selected} onChange={choose}/>
        <button onClick={()=>show('date')}><CalendarDays/><span>{date(begin)}{begin.slice(0,4)!==end.slice(0,4)?', '+begin.slice(0,4):''} – {date(end)}<span className="year">, {end.slice(0,4)}</span></span><ChevronDown/></button>
        {(selected.length>0||query||begin!==first||end!==last)&&<button className="plain" onClick={reset}>Reset</button>}
      </div>
      {selected.length>1&&<div className="selectedServices" aria-label="Selected services">
        {selected.map(name=><button key={name} aria-label={'Remove '+name} onClick={()=>choose(selected.filter(s=>s!==name))}>{name}<X/></button>)}
      </div>}
      {!rows.length?<section className="empty">No matching usage records. <button onClick={reset}>Clear filters</button></section>:<>
      <div className="cards">{cardLabels.map((label,i)=>{
        const Icon=icons[i],delta=change[i], Arrow=delta>=0?ArrowUpRight:ArrowDownRight
        return <section key={label}>
          <div className="row muted"><i style={{color:colors[i],background:colors[i]+'15'}}><Icon/></i>{label}</div>
          <strong title={fmt(total[i],i)}>{i===0?compact(total[i]):fmt(total[i],i)}</strong>
          <Trend values={series.map(r=>r[i])} color={colors[i]}/>
          <div className="row delta">{delta==null?'Comparison unavailable':<><span className={i===0?'blue':delta>0?'red':'green'}><Arrow/>{num(Math.abs(delta),1)}%</span>{count===n?'Last '+n+'d vs prior '+n+'d':count+' matched days vs prior '+n+'d'}</>}</div>
        </section>
      })}</div>
      <div className="charts">
        <section><div className="row chartHead"><h2>Daily trends</h2><div className="tabs">{trendMetrics.map((m,i)=><button aria-pressed={metric===i} className={metric===i?'active':''} key={m} onClick={()=>select(i)}>{m}</button>)}</div></div>
          {metric===3&&<p className="latencyNote">Daily P95 in milliseconds. Multiple readings for a day are averaged. Missing readings are excluded.</p>}
          {summary.comparison.length
            ?<ComparisonTrend key={JSON.stringify([begin,end,selected,query])} comparison={summary.comparison} days={days} index={metric}/>
            :<Trend key={[metric,begin,end,selected,query].join("|")} big index={metric} days={days} values={series.map(r=>r[metric])} color={colors[metric]}/>}
        </section>
        <section className="insight">
          <h2>{alert?<TriangleAlert className="orange"/>:<CheckCircle2/>} {alert?'Needs attention':'Trend check'}</h2>
          {alert?<><h3>{alert.name} <em>Degrading</em></h3>
          <p>{alert.risk.length===2?'Error rate and latency are':alert.risk[0]===1?'Error rate is':'Latency is'} up over the last {n} {n===1?'day':'days'} compared with the previous {n}.</p>
          {alert.risk.map(i=><div key={i} className="compare row">{i===1?'Error rate':'Avg daily p95'}<span className="spacer"/>{i===1?fmt(alert.before[i],1):num(alert.before[i])+' ms'}<ArrowRight/><b>{i===1?fmt(alert.after[i],1):num(alert.after[i])+' ms'}</b></div>)}
          <button className="link" onClick={()=>selected.length===1?document.getElementById('services').scrollIntoView({behavior:'smooth'}):inspect(alert.name)}>{selected.length===1?'View breakdown':'Inspect '+alert.name}<ArrowRight/></button></>:<p>{!list.some(s=>s.change[1]!=null)?'Select a longer range with complete daily coverage to compare trends.':'No sharp increases detected in comparable periods. Alerts flag a 50% rise in average daily p95 or a 50% error rate rise of at least 0.25 percentage points.'}</p>}
        </section>
      </div>
      <section id="services">
        <div className="breakdownHead">
          <h2>Service breakdown <em>{list.length}</em></h2>
          <div className="mobileSort">
            <label className="control"><ArrowUpDown/>{columns.find(c=>c[1]===key)[0]}<ChevronDown/>
              <select aria-label="Sort services by" value={key} onChange={e=>order([e.target.value==='name'?'name':Number(e.target.value),dir])}>
                {columns.filter(c=>c[1]!=null).map(([label,k])=><option key={k} value={k}>{label}</option>)}
              </select>
            </label>
            <button aria-label={dir===1?'Sort descending':'Sort ascending'} onClick={()=>order([key,-dir])}>{dir===1?'↑':'↓'}</button>
          </div>
        </div>
        <div className="scroll"><table><thead><tr>{columns.map(([label,k])=><th key={label}>{k==null?label:<button onClick={()=>order([k,key===k?-dir:-1])}>{label}{key===k?(dir===1?' ↑':' ↓'):<ArrowUpDown/>}</button>}</th>)}</tr></thead>
        <tbody>{list.slice(0,limit).map(s=>{
          const Icon=Object.hasOwn(services,s.name)?services[s.name]:Layers
          return <tr key={s.name}><td><button onClick={()=>inspect(s.name)}><i><Icon/></i>{s.name}{!!s.risk.length&&<TriangleAlert className="orange"/>}</button></td><td>{s.region}</td>
          <td><span>Requests</span>{fmt(s.total[0],0)}</td><td className={s.risk.includes(1)?'red':''}><span>Error rate</span>{fmt(s.total[1],1)}</td><td><span>Avg daily p95</span>{s.total[3]==null?'—':num(s.total[3])+' ms'}</td><td><span>Cost</span>{fmt(s.total[2],2)}</td>
          <td><span>Error trend</span><Trend values={errorTrend(byName[s.name])} color={s.risk.length?colors[1]:colors[0]}/></td></tr>
        })}</tbody></table></div>
        {list.length>limit&&<button style={{margin:"14px auto"}} onClick={()=>setLimit(limit+50)}>Show more services</button>}
      </section>
      <footer>Totals include available readings only. Error rate is total errors divided by total requests. <button className="plain" onClick={()=>show('quality')}>Review data notes</button></footer>
      </>}
    </main>
    {popup&&<dialog ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>show('')}>
      <div className="row"><h2>{popup==='date'?'Date range':'Data quality · Full dataset'}</h2><button aria-label="Close" onClick={()=>show('')}><X/></button></div>
      {popup==='quality'?<>{issues.map((t,i)=><p key={i}>{t}</p>)}<p>Service names are lowercased. Weekly changes skip incomplete days and their counterparts in the other week. Exports use the current filters.</p></>:<form onSubmit={e=>{
        e.preventDefault();const {from,to}=e.currentTarget.elements
        if(from.value>to.value)return window.alert('Choose a start date on or before the end date.')
        setRange([from.value,to.value]); show('')
      }}>
        <label>From<input required name="from" type="date" defaultValue={begin} min={first} max={last}/></label>
        <label>To<input required name="to" type="date" defaultValue={end} min={first} max={last}/></label>
        <div className="row">{[7,14,30].filter(n=>n<dates.length).map(n=><button key={n} type="button" onClick={()=>{setRange([dates.at(-n),last]);show('')}}>{n} days</button>)}<button type="button" onClick={()=>{setRange([first,last]);show('')}}>All dates</button><button className="apply">Apply</button></div>
      </form>}
    </dialog>}
  </>
}

const path=location.pathname
document.title='OpsLens · '+({'/upload':'Upload usage data','/results':'Upload results'}[path]||'Service overview')
const storageKey='opslens-latest'
function App({data,problem}){
  const [mode,setMode]=useState(document.documentElement.dataset.theme)

  const nextMode=mode==='light'?'dark':'light'
  const toggleLabel='Switch to '+nextMode+' mode'
  function toggleTheme(){
    document.documentElement.dataset.theme=nextMode
    setMode(nextMode)
    try { localStorage.setItem('opslens-theme',nextMode) } catch { /* Private browsing may block storage. */ }
  }

  const [popup,show]=useState('')
  const [result,setResult]=useState(path==='/results'?data:null)
  const page=result?'/results':path
  const source=result||data
  const last=source?.records?.reduce((d,r)=>r.date>d?r.date:d,'')
  function onReady(dataset){
    try{
      sessionStorage.setItem(storageKey,JSON.stringify(dataset))
      location.assign('/results')
    }catch{
      try{sessionStorage.removeItem(storageKey)}catch{}
      dataset.temporary=true
      history.pushState({},'', '/results')
      document.title='OpsLens · Upload results'
      window.onpopstate=()=>location.reload()
      setResult(dataset)
    }
  }
  return <>
    <header><div className="wrap row">
      <div className="brand"><img src="/opslens.svg" alt="" width="34" height="34"/>OpsLens</div>
      <nav>{[['/reference','Reference'],['/upload','Upload'],['/results','Results']].map(([url,label])=>
        <a href={url} key={url} aria-current={page===url?'page':undefined}>{label}</a>)}</nav>
      <span className="spacer"/>
      {last&&<><span className="through"><Database/>Data through {date(last)}, {last.slice(0,4)}</span>
      <button onClick={()=>show('quality')}><ShieldCheck/>Data quality <em>{source.issues.length}</em></button></>}
      <button className="theme" title={toggleLabel} aria-label={toggleLabel} onClick={toggleTheme}>
        {mode==='light'?<Moon/>:<Sun/>}
      </button>
    </div></header>

    {problem?<main className="wrap empty">{problem}</main>:
      page==='/upload'?<ImportPage schema={data} onReady={onReady}/>:
      source?<Dashboard {...source} colors={palettes[mode]} popup={popup} show={show}/>:
      <main className="wrap progress"><section><Database/><h1>No uploaded results</h1>
        <p>Upload a usage file in this tab to see its dashboard.</p><a href="/upload">Upload a file →</a>
      </section></main>}
  </>
}
async function load(){
  if(path==='/results'){
    try{return JSON.parse(sessionStorage.getItem(storageKey))}catch{return null}
  }
  const res=await fetch(path==='/upload'?'/api/schema':'/api/usage')
  if(!res.ok)throw Error()
  return res.json()
}
const root=createRoot(document.querySelector('#root'))
load().then(data=>root.render(<App data={data}/>)).catch(()=>root.render(<App problem="Could not load data. Refresh to retry."/>))

