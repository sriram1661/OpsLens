import writeExcelFile from 'write-excel-file/universal-single-thread'

const fields=['date','service','region','requests','errors','p95_ms','cost_usd']

function csvCell(value){
  if(value==null)return ''
  if(typeof value!=='string')return String(value)
  // Preserve CSV quoting and keep untrusted service names from becoming formulas.
  const safe=/^[=+@-]/.test(value)?"'"+value:value
  return '"'+safe.replaceAll('"','""')+'"'
}

export async function exportBlob(rows,extension,report){
  if(extension==='pdf'){
    const {createReport}=await import('./report.mjs')
    return createReport(report)
  }
  if(extension==='json'){
    return new Blob([JSON.stringify(rows,null,2)],{type:'application/json;charset=utf-8'})
  }
  const values=rows.map(row=>fields.map(key=>row[key]))
  if(extension==='csv'){
    const lines=values.map(row=>row.map(csvCell).join(','))
    return new Blob([[fields.join(','),...lines].join('\r\n')],{type:'text/csv;charset=utf-8'})
  }
  if(extension!=='xlsx')throw new Error('Unsupported export format')
  const heading=fields.map(value=>({value,fontWeight:'bold',color:'#FFFFFF',backgroundColor:'#265CE4'}))
  return writeExcelFile([heading,...values],{
    sheet:'Service usage',
    columns:[16,26,24,18,14,14,16].map(width=>({width}))
  }).toBlob()
}
