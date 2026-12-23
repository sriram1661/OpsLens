import React,{useState} from 'react'
import {CloudUpload,FileCheck2,ArrowRight,ArrowUpRight,TriangleAlert,LoaderCircle} from 'lucide-react'

const stages=['Reading your file','Validating and cleaning records','Preparing your dashboard']
const pause=()=>new Promise(resolve=>setTimeout(resolve,650))

export default function ImportPage({schema,onReady}){
  const [file,pick]=useState(null)
  const [error,fail]=useState('')
  const [stage,advance]=useState(-1)
  const [drag,highlight]=useState(false)
  const [format,select]=useState('JSON')
  const {fields,example,maxBytes}=schema
  const limitLabel=(maxBytes/1_000_000)+' MB'
  const headers=Object.keys(fields)
  const csv=[headers.join(','),Object.values(example).join(',')].join('\n')
  const excel=format==='Excel'
  const sample=format==='JSON'?JSON.stringify([example],null,2):csv
  const filename='usage-sample.'+(excel?'xlsx':format.toLowerCase())
  const mime=format==='JSON'?'application/json':'text/csv'
  const href=excel?'/'+filename:'data:'+mime+';charset=utf-8,'+encodeURIComponent(sample)
  async function useSample(){
    try{
      const response=await fetch(href)
      if(!response.ok)throw Error()
      const blob=await response.blob()
      choose([new File([blob],filename,{type:blob.type})])
    }catch{
      fail('Could not load the sample file. Please try again.')
    }
  }
  function choose(files){
    highlight(false)
    fail('')
    pick(null)
    if(files.length!==1)return fail('Choose one file at a time.')
    const f=files[0]
    if(!/\.(json|csv|xlsx?)$/i.test(f.name))return fail('Unsupported file type. Choose JSON, CSV, XLSX or XLS.')
    if(!f.size)return fail('The selected file is empty.')
    if(f.size>maxBytes)return fail('Choose a file up to '+limitLabel+'.')
    pick(f)
  }
  async function processFile(){
    fail('')
    try{
      window.scrollTo(0,0)
      advance(0)
      const form=new FormData()
      const [bytes]=await Promise.all([file.arrayBuffer(),pause()])
      form.append('file',new Blob([bytes]),file.name)
      advance(1)
      const [response]=await Promise.all([fetch('/api/upload',{method:'POST',body:form}),pause()])
      if(response.status===413 && !response.headers.get('content-type')?.includes('application/json'))
        throw Error('Upload too large. Split the file into smaller parts and try again.')
      const data=await response.json()
      if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Check the file and try again.')
      advance(2)
      await pause()
      onReady({...data,filename:file.name})
    }catch(e){
      advance(-1)
      fail(e instanceof TypeError?'Could not reach the upload API. Try again.':e.message)
    }
  }
  if(stage>=0)return <main className="wrap progress" aria-live="polite">
    <section role="status">
      <LoaderCircle className="spinner"/>
      <h1>{stages[stage]}</h1>
      <p>{file.name}</p>
      <div className="steps">{stages.map((s,i)=><span key={s} className={i<=stage?'done':''}/>)}</div>
      <p>Step {stage+1} of 3</p>
    </section>
  </main>
  return <main className="wrap importPage">
    <h1>Upload usage data</h1>
    <p>Analyze a file in its own dashboard. The reference data stays unchanged.</p>
    <div className="importGrid">
      <section>
        <div className="row chooseHead"><h2>Choose a file</h2>
          <button className="plain" onClick={useSample}>Use sample {format}</button>
        </div>
        <label className={'drop '+(drag?'dragging':'')} onDragOver={e=>{e.preventDefault();highlight(true)}}
          onDragLeave={()=>highlight(false)} onDrop={e=>{e.preventDefault();choose(e.dataTransfer.files)}}>
          {file?<FileCheck2/>:<CloudUpload/>}
          <strong>{file?file.name:'Drop your file here'}</strong>
          <span>{file?Math.ceil(file.size/1024)+' KB':'JSON, CSV or Excel (.xlsx, .xls)'}</span>
          <b>{file?'Change file':'Browse files'}</b>
          <input type="file" aria-label="Choose usage file" accept=".csv,.json,.xlsx,.xls" onChange={e=>{if(e.target.files.length)choose(e.target.files);e.target.value=''}}/>
        </label>
        {error&&<p role="alert" className="red"><TriangleAlert/>{error}</p>}
        <p>Up to {limitLabel} and 10,000 records. Use UTF-8 for text files. For Excel, put the headers and data on the first sheet.</p>
        <button className="analyze" disabled={!file} onClick={processFile}>Process file <ArrowRight/></button>
        <p className="privacy">Results are kept in this tab. A successful upload replaces your previous results.</p>
      </section>
      <section className="schema">
        <div className="row"><h2>Sample schema</h2><a href="/docs#/default/upload_api_upload_post" target="_blank" rel="noreferrer">API docs <ArrowUpRight/></a></div>
        <p>Include all seven fields. Use the field names as column headers for CSV and Excel.</p>
        <dl>{Object.entries(fields).map(([name,rule])=><div key={name}><dt>{name}</dt><dd>{rule}</dd></div>)}</dl>
        <div className="row sampleHead"><div className="tabs">{['JSON','CSV','Excel'].map(f=><button className={f===format?'active':''} key={f} onClick={()=>select(f)}>{f}</button>)}</div>
        <a download={filename} href={href}>Download {format}</a></div>
        {format==='Excel'?<div className="sampleSheet"><div>{headers.map(k=><b key={k}>{k}</b>)}{headers.map(k=><span key={k}>{example[k]}</span>)}</div></div>:<pre>{sample}</pre>}
      </section>
    </div>
  </main>
}

