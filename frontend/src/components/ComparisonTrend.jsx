import React,{useMemo,useState} from 'react'
import {comparisonChart,date,fmt,axisLabel} from '../lib/dashboard.mjs'

export default function ComparisonTrend({comparison,days,index}){
  const [hover,setHover]=useState(null)
  const {lines,low,high,x,y,empty}=useMemo(()=>comparisonChart(comparison,index,days),[comparison,index,days])
  const current=hover??days.length-1
  function point(event){
    const box=event.currentTarget.getBoundingClientRect()
    const pos=Math.round((event.clientX-box.left)/box.width*(days.length-1))
    setHover(Math.max(0,Math.min(days.length-1,pos)))
  }
  const ticks=[...new Set(Array.from({length:7},(_,i)=>Math.round(i*(days.length-1)/6)))]
  return <>
    {empty?<div className="empty">No readings for this metric</div>:
    <div className={'plot comparisonPlot'+(index===3?' latencyPlot':'')}>
      {[0,1,2,3,4].map(i=>{
        const v=high-(high-low)*i/4
        return <div key={i} className="grid" style={{top:i*25+'%'}}>
          <span>{axisLabel(v,index)}</span>
        </div>
      })}
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="Daily values by service">
        {lines.map(line=><g key={line.name} stroke={line.color} fill="none">
          <title>{line.name}</title>
          {line.segments.map((segment,k)=><polyline key={k}
            points={segment.map(([i,v])=>[100*x(i),100*y(v)].join(',')).join(' ')}
            strokeWidth="2.3" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/>)}
        </g>)}
      </svg>
      {lines.map(line=>{
        const markers=line.segments.filter(segment=>segment.length===1).map(segment=>segment[0][0])
        if(line.values.has(current)&&!markers.includes(current))markers.push(current)
        return markers.map(i=><b key={JSON.stringify([line.name,i])} style={{left:100*x(i)+'%',top:100*y(line.values.get(i))+'%',color:line.color}}/>)
      })}
      {ticks.map(i=><small key={i} style={{left:100*x(i)+'%'}}>{date(days[i])}</small>)}
      <div className="hit" onPointerDown={point} onPointerMove={point}
        onPointerLeave={e=>{if(e.pointerType==='mouse')setHover(null)}}
        role="slider" tabIndex={0} aria-label="Comparison date" aria-valuemin={1}
        aria-valuemax={days.length} aria-valuenow={current+1} aria-valuetext={days[current]}
        onKeyDown={e=>{
          if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
          e.preventDefault()
          setHover(e.key==='Home'?0:e.key==='End'?days.length-1:Math.max(0,Math.min(days.length-1,current+(e.key==='ArrowLeft'?-1:1))))
        }}>
        {hover!=null&&<div className="cursor" style={{left:x(current)*100+'%'}}/>}
      </div>
    </div>}
    <div className="comparisonLegend" aria-label="Service legend">
      <strong>{date(days[current])}</strong>
      {lines.map(line=><span key={line.name}>
        <i style={{background:line.color}}/>{line.name}
        <b>{fmt(line.values.get(current),index)}</b>
      </span>)}
    </div>
  </>
}
