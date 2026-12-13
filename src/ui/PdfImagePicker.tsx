import { useEffect, useRef, useState } from 'react'
import { Check, LoaderCircle, ImageOff, SquareCheckBig, Square } from 'lucide-react'
import { message, type SourceFile } from '../lib/model'
import { pdfImageChoice, pdfSourceKey, scanPdfImages, type PdfImage } from '../lib/pdf'
import { readNative } from '../lib/native'

export type PdfImageScanStatus = {loading:boolean; available:number; selected:number; failed:boolean}
type PdfImageEntry = {file:SourceFile; images:PdfImage[]}

export function PdfImagePicker({files,selected,onChange,onStatus}:{
  files:SourceFile[]; selected:string[]; onChange:(ids:string[])=>void; onStatus:(status:PdfImageScanStatus)=>void
}){
  const [entries,setEntries]=useState<PdfImageEntry[]>([])
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [imageUrls,setImageUrls]=useState<Record<string,string>>({})
  const knownIds=useRef(new Set<string>())
  const fileSignature=files.map(pdfSourceKey).join('|')

  useEffect(()=>{
    const controller=new AbortController()
    let active=true
    setLoading(true);setError('')
    onStatus({loading:true,available:0,selected:0,failed:false})
    Promise.all(files.map(async file=>({file,images:await scanPdfImages(await readNative(file),()=>{},controller.signal)})))
      .then(next=>{
        if(!active)return
        setEntries(next)
        const all=next.flatMap(({file,images})=>images.map(image=>pdfImageChoice(file,image.id)))
        const available=new Set(all),previousKnown=knownIds.current
        const kept=selected.filter(id=>available.has(id))
        const newlyFound=all.filter(id=>!previousKnown.has(id)&&!selected.includes(id))
        onChange([...kept,...newlyFound])
        knownIds.current=new Set(all)
        onStatus({loading:false,available:all.length,selected:kept.length+newlyFound.length,failed:false})
      })
      .catch(reason=>{
        if(!active||controller.signal.aborted)return
        setEntries([])
        setError(message(reason,'تعذّر قراءة الصور من ملف PDF.'))
        onStatus({loading:false,available:0,selected:0,failed:true})
      })
      .finally(()=>{if(active)setLoading(false)})
    return()=>{active=false;controller.abort()}
  // The file signature makes a scan run only when files are added or removed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[fileSignature])

  useEffect(()=>{
    const next:Record<string,string>={},created:string[]=[]
    for(const {file,images} of entries)for(const image of images){
      const url=URL.createObjectURL(image.blob),id=pdfImageChoice(file,image.id)
      next[id]=url;created.push(url)
    }
    setImageUrls(next)
    return()=>created.forEach(url=>URL.revokeObjectURL(url))
  },[entries])

  useEffect(()=>{
    const available=entries.reduce((count,entry)=>count+entry.images.length,0)
    const count=entries.reduce((sum,{file,images})=>sum+images.filter(image=>selected.includes(pdfImageChoice(file,image.id))).length,0)
    onStatus({loading,available,selected:count,failed:!!error})
  },[entries,error,loading,selected,onStatus])

  function toggleAll(file:SourceFile,images:PdfImage[],enabled:boolean){
    const ids=images.map(image=>pdfImageChoice(file,image.id)),set=new Set(ids)
    onChange(enabled?[...new Set([...selected,...ids])]:selected.filter(id=>!set.has(id)))
  }
  return <section className="pdf-image-picker" aria-label="اختيار الصور المضمنة في PDF">
    <header className="pdf-image-picker-head">
      <div><h3>الصور المضمّنة في PDF</h3><p className="muted">اختر الصور التي تريد حفظها كملفات PNG.</p></div>
      {!loading&&entries.some(entry=>entry.images.length>0)&&<span className="pdf-image-total">{entries.reduce((count,entry)=>count+entry.images.length,0)} صورة</span>}
    </header>
    {loading&&<div className="pdf-image-state"><LoaderCircle size={19} className="animate-spin"/><span>جارٍ قراءة الصور ومعاينتها محليًا…</span></div>}
    {!!error&&<div className="pdf-image-state error"><ImageOff size={19}/><span>{error}</span></div>}
    {!loading&&!error&&!entries.some(entry=>entry.images.length>0)&&<div className="pdf-image-state"><ImageOff size={19}/><span>لم نعثر على صور نقطية مضمّنة في الملف المحدد.</span></div>}
    {entries.map(({file,images})=>{
      const checked=images.filter(image=>selected.includes(pdfImageChoice(file,image.id))).length
      const allSelected=images.length>0&&checked===images.length
      return <div className="pdf-image-file" key={pdfSourceKey(file)}>
        <div className="pdf-image-file-head">
          <strong className="pdf-image-filename" title={file.name}>{file.name}</strong>
          {!!images.length&&<div className="pdf-image-selection-actions">
            <span>{checked} / {images.length}</span>
            <button className="text-link" onClick={()=>toggleAll(file,images,!allSelected)}>
              {allSelected?<Square size={15}/>:<SquareCheckBig size={15}/>} {allSelected?'إلغاء التحديد':'تحديد الكل'}
            </button>
          </div>}
        </div>
        {!!images.length&&<div className="pdf-image-grid">
          {images.map((image,index)=>{
            const id=pdfImageChoice(file,image.id),isSelected=selected.includes(id)
            return <label className={'pdf-image-option'+(isSelected?' is-selected':'')} key={image.id}>
              <input type="checkbox" checked={isSelected} aria-label={`تحديد الصورة ${index+1} من صفحة ${image.page} في ${file.name}`}
                onChange={event=>onChange(event.target.checked?[...selected,id]:selected.filter(item=>item!==id))}/>
              <span className="pdf-image-thumb">{imageUrls[id]?<img src={imageUrls[id]} alt={`صورة من صفحة ${image.page}`} loading="lazy"/>:<LoaderCircle size={18}/>}</span>
              <span className="pdf-image-meta"><span><b>صفحة {image.page}</b><small>صورة {index+1}</small></span>
                <small className="latin" dir="ltr">{image.width} × {image.height}</small>{isSelected&&<Check size={16}/>}</span>
            </label>
          })}
        </div>}
      </div>
    })}
    {entries.some(entry=>entry.images.length>=300)&&<p className="queue-tip">نعرض أول 300 صورة لتقليل استهلاك الذاكرة. قسّم ملف PDF الكبير ثم أعد الفحص.</p>}
  </section>
}
