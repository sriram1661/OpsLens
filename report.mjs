import {jsPDF} from 'jspdf'
import {autoTable} from 'jspdf-autotable'
import {num,fmt,date,comparisonChart,trendMetrics} from './dashboard.mjs'

const ink='#17253e', muted='#526781', border='#dce4ef'
const colors=['#295ede','#cd4926','#00846e','#8353d1']
const labels=trendMetrics.map(label=>label==='Cost'?'Cost (USD)':label)
const value=(v,i)=>v==null?'N/A':fmt(v,i)
const sign=v=>(v>0?'+':'')+num(v,1)+'%'

export function createReport(report){
  const {begin,end,filename,selected,query,days,rows,list,total,change,count,n,series,alert}=report
  const doc=new jsPDF({unit:'pt',format:'a4',compress:true,putOnlyUsedFonts:true})
  doc.setProperties({title:'OpsLens service usage report',author:'OpsLens',creator:'OpsLens'})
  const left=32,right=563,width=right-left
  function text(s,x,y,size=9,color=ink,bold=false,align='left',max=width){
    doc.setFont('helvetica',bold?'bold':'normal').setFontSize(size).setTextColor(color)
    let str=String(s)
    if(doc.getTextWidth(str)>max){
      let a=0,b=str.length
      while(b-a>1){
        const mid=Math.floor((a+b)/2)
        if(doc.getTextWidth(str.slice(0,mid)+'...')<=max)a=mid
        else b=mid
      }
      str=str.slice(0,a)+'...'
    }
    doc.text(str,x,y,{align})
  }
  function rule(y,x=left,to=right){
    doc.setLineWidth(.55).setDrawColor(border).line(x,y,to,y)
  }
  function chart(values,x,y,w,h,c,stroke){
    const valid=values.filter(v=>v!=null)
    if(!valid.length)return
    const min=Math.min(...valid), max=Math.max(...valid)
    let last
    doc.setLineWidth(stroke).setDrawColor(c).setFillColor(c)
    for(let i=0;i<values.length;i++){
      if(values[i]==null){last=null;continue}
      const px=x+w*(values.length===1?.5:i/(values.length-1))
      const py=y+h*(min===max?.5:(max-values[i])/(max-min))
      if(last)doc.line(last[0],last[1],px,py)
      if(values[i+1]==null)doc.circle(px,py,stroke*1.35,'F')
      last=[px,py]
    }
  }

  text('Service usage',left,74,22,ink,true)
  text(begin+'   to   '+end,right,72,11,ink,true,'right')
  text((filename?'Upload   /   '+filename:'Reference   /   service-usage.json'),left,93,9,muted,false,'left',340)
  text(num(rows.length)+(rows.length===1?' record':' records')+'   /   '+num(list.length)+(list.length===1?' service':' services'),right,93,9,muted,false,'right')
  text('Services   '+(selected.length?selected.join(', '):'All services'),left,110,9,muted,false,'left',query?325:width)
  if(query)text('Search   '+query,right,110,9,muted,false,'right',190)

  labels.slice(0,3).forEach((label,i)=>{
    const x=left+i*180
    doc.setFillColor('#f2f6fc').roundedRect(x,125,171,68,6,6,'F')
    text(label,x+11,141,9,colors[i],true)
    const amount=value(total[i],i)
    text(amount,x+11,163,Math.min(17,244/amount.length),ink,true,'left',150)
    text(change[i]==null?'Comparison unavailable':sign(change[i])+' vs prior period',x+11,181,8.5,muted)
  })
  const note=count===n?'Last '+n+' days compared with the previous '+n+' days.':count+' matched days in each '+n+'-day period. Incomplete days and their counterparts are excluded.'
  text(n?note:'Insufficient consecutive dates for a comparison.',left,208,8.5,muted)

  const comparison=report.comparison||[]
  const comparisonPages=new Set()
  let offset=0
  if(comparison.length){
    const charts=labels.map((_,i)=>comparisonChart(comparison,i,days))
    // One common scale per metric, even when the legend spans several pages.
    for(let from=0;from<comparison.length;from+=8){
      if(from)doc.addPage()
      comparisonPages.add(doc.getNumberOfPages())
      const top=from?74:233
      const group=comparison.slice(from,from+8)
      text('Daily trends',left,top,13,ink,true)
      text('Service comparison',right,top,9,muted,true,'right')
      group.forEach(({name,color},i)=>{
        const x=left+(i%4)*133,y=top+18+Math.floor(i/4)*15
        doc.setDrawColor(color).setLineWidth(2.6).line(x,y-3,x+13,y-3)
        text(name,x+18,y,8.5,ink,true,'left',110)
      })
      const origin=top+(group.length>4?53:38)
      const height=from?119:list.length<=2?58:78
      const x0=107, w=right-x0
      charts.forEach(({lines,empty,low,high,x,y},i)=>{
        const y0=origin+i*(height+27)
        text(labels[i],left,y0-8,9.5,ink,true)
        if(empty){text('No readings',x0,y0+height/2,9,muted);return}
        for(let k=0;k<=4;k++){
          const py=y0+height*k/4
          rule(py,x0)
          if(k%2===0)text(value(high-(high-low)*k/4,i),x0-7,py+3,8,muted,false,'right',65)
        }
        for(const line of lines.slice(from,from+8)){
          doc.setLineWidth(1.5).setDrawColor(line.color).setFillColor(line.color)
          for(const segment of line.segments){
            let last
            for(const [day,v] of segment){
              const px=x0+x(day)*w,py=y0+y(v)*height
              if(last)doc.line(last[0],last[1],px,py)
              last=[px,py]
            }
            doc.circle(last[0],last[1],1.8,'F')
          }
        }
        const ticks=Math.min(7,days.length)
        for(let k=0;k<ticks;k++){
          const day=ticks===1?0:Math.round(k*(days.length-1)/(ticks-1))
          const fraction=x(day)
          text(date(days[day]),x0+fraction*w,y0+height+12,8,muted,false,
            fraction===1?'right':fraction===0?'left':'center')
        }
      })
      offset=origin+charts.length*(height+27)-435
    }
  }else{
    text('Daily trends',left,233,13,ink,true)
    const pitch=51
    offset=labels.length*pitch-171
    labels.forEach((label,i)=>{
      const y=249+i*pitch
      const vals=series.map(row=>row[i])
      const readings=vals.filter(v=>v!=null)
      const x=167
      text(label,left,y+23,9.5,colors[i],true)
      if(!readings.length){text('No readings',x,y+23,9,muted);return}
      const max=Math.max(...readings),min=Math.min(...readings)
      rule(y,x);rule(y+38,x)
      text(value(max,i),x-9,y+(max===min?22:3),8,muted,false,'right',72)
      if(min!==max)text(value(min,i),x-9,y+41,8,muted,false,'right',72)
      chart(vals,x,y,right-x,38,colors[i],1.45)
    })
    const ticks=Math.min(6,days.length)
    for(let t=0;t<ticks;t++){
      const i=ticks===1?0:Math.round(t*(days.length-1)/(ticks-1))
      const fraction=days.length===1?.5:i/(days.length-1)
      text(date(days[i]),167+fraction*(right-167),419+offset,8,muted,false,fraction===1?'right':fraction===0?'left':'center')
    }
  }

  doc.setFillColor(alert?'#fff2e9':'#edf5ff').roundedRect(left,435+offset,width,55,6,6,'F')
  const comparable=list.some(s=>s.change[1]!=null)
  text(alert?'Needs attention   /   '+alert.name:'Trend check',left+12,455+offset,11,alert?colors[1]:ink,true,'left',width-24)
  const findings=alert?alert.risk.map(i=>(i===1?'Error rate':'Avg daily p95')+' rose from '+value(alert.before[i],i)+' to '+value(alert.after[i],i)).join('. ')+'.':
    comparable?'No sharp increases detected in comparable periods.':'Insufficient data for a trend comparison. Select a longer range with complete daily coverage.'
  text(findings,left+12,476+offset,9,ink,false,'left',width-24)
  if(alert)text('Last '+n+' days vs previous '+n,right-12,455+offset,8,muted,false,'right')
  let tableTop=516+offset
  if(tableTop+36+Math.min(3,list.length)*24>780){
    doc.addPage()
    tableTop=72
  }
  text('Service breakdown',left,tableTop,13,ink,true)
  if(list.some(s=>s.risk.length))text('Orange marks a service with a sharp increase.',right,tableTop,8,muted,false,'right')
  autoTable(doc,{
    startY:tableTop+12,tableWidth:width,margin:{left,right:32,top:58,bottom:60},
    theme:'plain',rowPageBreak:'avoid',showHead:'everyPage',
    head:[['Service','Region','Requests','Error rate','Avg daily p95','Cost (USD)','Error trend']],
    body:list.map(s=>[s.name,s.region,...[0,1,3,2].map(i=>value(s.total[i],i)),'']),
    styles:{font:'helvetica',fontSize:8.4,cellPadding:{top:7,bottom:7,left:5,right:5},halign:'right',valign:'middle',textColor:ink},
    headStyles:{fillColor:ink,textColor:'#ffffff',fontSize:8,fontStyle:'bold'},
    alternateRowStyles:{fillColor:'#f3f6fb'},
    columnStyles:{0:{cellWidth:96,halign:'left',fontStyle:'bold'},1:{cellWidth:91,halign:'left'},2:{cellWidth:74},3:{cellWidth:57},4:{cellWidth:72},5:{cellWidth:72},6:{cellWidth:69}},
    didParseCell({cell,column,row,section}){
      if(column.index<2)cell.styles.halign='left'
      if(section==='body'&&column.index===0&&list[row.index]?.risk.length)cell.styles.textColor=colors[1]
    },
    didDrawCell({cell,column,row,section}){
      if(section!=='body'||column.index!==6)return
      const service=list[row.index]
      if(!service)return
      chart(report.errorTrend(report.byName[service.name]),cell.x+7,cell.y+cell.height/2-5,56,10,service.risk.length?colors[1]:colors[0],.85)
    }
  })
  const pages=doc.getNumberOfPages()
  for(let page=1;page<=pages;page++){
    doc.setPage(page)
    // Vector version of the navbar mark for sharp printed headers.
    doc.setFillColor('#265CE4').roundedRect(left,15,20,20,5.5,5.5,'F')
    doc.setDrawColor('#ffffff').setLineCap('round').setLineWidth(1.5)
    doc.circle(left+8.75,23.75,5.5,'S')
    doc.setLineWidth(2).line(left+12.75,27.75,left+16.5,31.5)
    doc.setLineWidth(1.3)
    for(const [x,h] of [[6.5,1.5],[8.75,3.75],[11,2.5]])doc.line(left+x,25.5,left+x,25.5-h)
    doc.setLineCap('butt')
    text('OpsLens',left+26,29,13,ink,true)
    text(page===1?'USAGE REPORT':(comparisonPages.has(page)?'SERVICE COMPARISON':'SERVICE BREAKDOWN')+'    /    '+begin+'   to   '+end,right,30,8,muted,true,'right')
    rule(41);rule(795)
    text('Error rate = errors / requests. Latency averages available P95 readings in milliseconds.',left,810,8,muted)
    text('Totals include available readings only. N/A indicates missing data.',left,823,8,muted)
    text(page+' / '+pages,right,815,9,ink,true,'right')
  }
  return doc.output('blob')
}

