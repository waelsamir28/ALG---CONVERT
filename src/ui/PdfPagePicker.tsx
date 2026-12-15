import { useEffect, useMemo, useState } from 'react'
import { Check, FileText, ImageOff, LoaderCircle, Square, SquareCheckBig } from 'lucide-react'
import type { SourceFile } from '../lib/model'
import { message } from '../lib/model'
import { openPDF, pages as parsePages, rasterPage } from '../lib/pdf'
import { canvasBlob } from '../lib/processing'
import { readNative } from '../lib/native'
import { pdfSourceKey } from '../lib/pdf'

type Thumbnail={number:number;url:string}
const MAX_THUMBNAILS=64

export function PdfPagePicker({file,value,onChange}:{file:SourceFile;value:string;onChange:(value:string)=>void}) {
  const [pageCount,setPageCount]=useState(0)
  const [thumbnails,setThumbnails]=useState<Thumbnail[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const signature=useMemo(()=>pdfSourceKey(file),[file])

  useEffect(()=>{
    const controller=new AbortController()
    let active=true
    const urls:string[]=[]
    setPageCount(0);setThumbnails([]);setLoading(true);setError('')
    void (async()=>{
      let document:Awaited<ReturnType<typeof openPDF>>|undefined
      try{
        document=await openPDF(await readNative(file))
        if(!active)return
        setPageCount(document.numPages)
        const limit=Math.min(MAX_THUMBNAILS,document.numPages)
        const preview:Thumbnail[]=[]
        for(let pageNumber=1;pageNumber<=limit;pageNumber++){
          if(controller.signal.aborted)return
          const canvas=await rasterPage(document,pageNumber,.42)
          const blob=await canvasBlob(canvas)
          canvas.width=0;canvas.height=0
          const url=URL.createObjectURL(blob);urls.push(url)
          preview.push({number:pageNumber,url})
          if(active)setThumbnails([...preview])
        }
      }catch(reason){
        if(active&&!controller.signal.aborted)setError(message(reason,'تعذّر إنشاء معاينة صفحات PDF.'))
      }finally{
        await document?.destroy().catch(()=>{})
        if(active)setLoading(false)
      }
    })()
    return()=>{active=false;controller.abort();urls.forEach(url=>URL.revokeObjectURL(url))}
  },[signature,file])

  const selected=useMemo(()=>{
    if(!pageCount)return new Set<number>()
    try{return new Set(parsePages(value,pageCount))}catch{return new Set<number>()}
  },[value,pageCount])
  const allSelected=pageCount>0&&selected.size===pageCount
  function selectPage(number:number){
    const next=new Set(selected)
    if(next.has(number))next.delete(number);else next.add(number)
    if(!next.size)next.add(number)
    onChange([...next].sort((a,b)=>a-b).join(','))
  }
  function toggleAll(){
    if(allSelected)onChange('1')
    else onChange('')
  }
  return <section className="pdf-page-picker" aria-label="تحديد صفحات PDF">
    <header className="pdf-page-picker-head">
      <div><span className="pdf-page-picker-icon"><FileText size={18}/></span><div><h3>معاينة صفحات الملف</h3><p>{pageCount?`${pageCount} صفحة · حدّد الصفحات المطلوب استخراجها`: 'اختيار الصفحات من المعاينة'}</p></div></div>
      {!!pageCount&&<button className="text-link" onClick={toggleAll}>{allSelected?<Square size={15}/>:<SquareCheckBig size={15}/>} {allSelected?'تحديد صفحة واحدة':'تحديد الكل'}</button>}
    </header>
    {loading&&<div className="pdf-page-picker-state"><LoaderCircle className="animate-spin" size={18}/>جارٍ إعداد معاينة الصفحات محليًا…</div>}
    {error&&<div className="pdf-page-picker-state error"><ImageOff size={18}/>{error}</div>}
    {!loading&&!error&&thumbnails.length>0&&<div className="pdf-page-grid">
      {thumbnails.map(({number,url})=>{
        const checked=selected.has(number)
        return <button type="button" key={number} className={'pdf-page-card'+(checked?' is-selected':'')} aria-pressed={checked}
          aria-label={`صفحة ${number}${checked?' محددة':' غير محددة'}`} onClick={()=>selectPage(number)}>
          <span className="pdf-page-thumb"><img src={url} alt="" loading="lazy"/>{checked&&<i><Check size={12}/></i>}</span>
          <span className="pdf-page-number">صفحة <bdi dir="ltr">{number}</bdi></span>
        </button>
      })}
    </div>}
    {pageCount>MAX_THUMBNAILS&&<p className="pdf-page-picker-note">تظهر أول {MAX_THUMBNAILS} صفحة للمعاينة. استخدم حقل النطاق لإضافة صفحات أبعد من ذلك.</p>}
    {!!pageCount&&<footer className="pdf-page-picker-footer"><b>{selected.size}</b> من <b>{pageCount}</b> صفحة محددة. يبقى حقل النطاق متاحًا للترتيب والصفحات غير المعروضة.</footer>}
  </section>
}
