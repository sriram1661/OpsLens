import React,{useEffect,useId,useRef,useState} from 'react'
import {Layers,ChevronDown} from 'lucide-react'

export default function ServiceFilter({names,selected,onChange}){
  const [open,setOpen]=useState(false)
  const container=useRef(null)
  const trigger=useRef(null)
  const id=useId()
  const active=new Set(selected)
  const label=selected.length===0?'All services':selected.length===1?selected[0]:selected.length+' services'
  function close(){
    setOpen(false)
    trigger.current.focus()
  }
  useEffect(()=>{
    if(!open)return
    const dismiss=e=>{if(!container.current.contains(e.target))setOpen(false)}
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('focusin',dismiss)
    return ()=>{
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('focusin',dismiss)
    }
  },[open])
  return <div className="serviceFilter" ref={container} onKeyDown={e=>{if(e.key==='Escape')close()}}>
    <button ref={trigger} className="control" aria-expanded={open} aria-controls={id}
      aria-label={'Services, '+label} onClick={()=>setOpen(!open)}>
      <Layers/><span>{label}</span><ChevronDown/>
    </button>
    {open&&<div id={id} role="group" aria-label="Compare services" className="serviceMenu">
      <div className="row"><b>Compare services</b><button className="plain" onClick={()=>onChange([])}>All services</button></div>
      <div className="choices">
        {names.map(name=><label key={name}>
          <input type="checkbox" checked={active.has(name)} onChange={()=>onChange(active.has(name)?selected.filter(s=>s!==name):[...selected,name])}/>
          {name}
        </label>)}
      </div>
      <div className="row"><span>{selected.length?selected.length+' selected':'All services shown'}</span><button onClick={close}>Done</button></div>
    </div>}
  </div>
}
