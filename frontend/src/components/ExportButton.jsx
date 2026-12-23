import React,{useState,useRef,useEffect,useId} from 'react'
import {Download,ChevronDown,FileJson,FileSpreadsheet,FileText,FileChartColumn} from 'lucide-react'
import {exportBlob} from '../lib/exports.mjs'

const options=[['json','JSON',FileJson],['csv','CSV',FileText],['xlsx','Excel',FileSpreadsheet],['pdf','PDF',FileChartColumn]]

export default function ExportButton({rows,begin,end,report}){
  const [open,setOpen]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState(false)
  const container=useRef(null)
  const trigger=useRef(null)
  const id=useId()
  useEffect(()=>{
    if(!open&&!error)return
    function dismiss(event){
      if(!container.current.contains(event.target)){
        setOpen(false)
        setError(false)
      }
    }
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('focusin',dismiss)
    return ()=>{
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('focusin',dismiss)
    }
  },[open,error])

  async function download(extension){
    trigger.current.focus()
    setOpen(false)
    setBusy(true)
    try{
      const blob=await exportBlob(rows,extension,report)
      const link=document.createElement('a')
      link.download='usage-'+begin+'-'+end+'.'+extension
      link.href=URL.createObjectURL(blob)
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }catch{
      setError(true)
    }finally{
      setBusy(false)
    }
  }

  return <div className="export" ref={container} onKeyDown={event=>{
    if(event.key==='Escape'){
      setOpen(false)
      setError(false)
      trigger.current.focus()
    }
  }}>
    <button className="exportTrigger" ref={trigger} disabled={!rows.length||busy}
      aria-label="Export" aria-expanded={open} aria-controls={id}
      onClick={()=>{setError(false);setOpen(!open)}}>
      <Download/><span>{busy?'Exporting…':'Export'}</span><ChevronDown/>
    </button>
    {open&&<div id={id} className="exportOptions" role="group" aria-label="Download filtered data">
      <small>{rows.length.toLocaleString('en-US')} {rows.length===1?'record':'records'}</small>
      {options.map(([extension,label,Icon])=><button key={extension} onClick={()=>download(extension)}>
        <Icon/>{label}<span>.{extension}</span>
      </button>)}
    </div>}
    {error&&<div role="alert" className="exportOptions">Export failed. Please try again.</div>}
  </div>
}
