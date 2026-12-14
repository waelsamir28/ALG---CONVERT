import { useEffect, useState, type CSSProperties } from 'react'
import { ChevronLeft, ChevronRight, Images } from 'lucide-react'
import type { Options, SourceFile } from '../lib/model'
import { sizeLabel } from '../lib/model'
import { readNative } from '../lib/native'

 type PreviewImage={file:SourceFile;url:string}

export function ImageMergePreview({files,options,target}:{files:SourceFile[];options:Options;target:string}) {
  const [images,setImages]=useState<PreviewImage[]>([])
  const [error,setError]=useState('')
  const [page,setPage]=useState(0)
  const signature=files.map(file=>`${file.name}:${file.size}:${'lastModified'in file?file.lastModified:0}:${'token'in file?file.token:''}`).join('|')

  useEffect(()=>{
    let active=true
    const urls:string[]=[]
    setImages([]);setError('')
    Promise.all(files.map(async file=>{
      const blob=await readNative(file)
      const url=URL.createObjectURL(blob)
      urls.push(url)
      return {file,url}
    })).then(next=>{if(active)setImages(next);else urls.forEach(url=>URL.revokeObjectURL(url))})
      .catch(()=>{if(active)setError('تعذّر تحميل معاينة بعض الصور. سيظل بإمكانك متابعة الدمج.')})
    return()=>{active=false;urls.forEach(url=>URL.revokeObjectURL(url))}
  // Use the ordered source signature so a drag reorder updates the sheet preview.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[signature])

  useEffect(()=>setPage(0),[signature,options.mergeCount,options.mergeLayout,options.pageLayout,target])
  const perPage=options.mergeLayout==='a4'?options.mergeCount:1
  const pageCount=options.mergeLayout==='a4'?Math.max(1,Math.ceil(images.length/perPage)):
    options.mergeLayout==='individual'&&target==='pdf'?Math.max(1,images.length):1
  const activePage=Math.min(page,pageCount-1)
  let visible=images
  if(options.mergeLayout==='a4')visible=images.slice(activePage*perPage,(activePage+1)*perPage)
  else if(options.mergeLayout==='individual'&&target==='pdf')visible=images.slice(activePage,activePage+1)

  const orientation=options.pageLayout==='a4-landscape'?'landscape':'portrait'
  const columns=options.mergeLayout==='a4'
    ? orientation==='portrait'?(options.mergeCount===2?1:2):(options.mergeCount===2?2:options.mergeCount===4?2:options.mergeCount===6?3:4)
    : 1
  const count=options.mergeLayout==='a4'?options.mergeCount:Math.max(1,visible.length)
  const outputLabel=target.toUpperCase()
  const layoutName=options.mergeLayout==='a4'?`A4 · ${orientation==='portrait'?'طولي':'عرضي'} · ${options.mergeCount} صور`:
    options.mergeLayout==='horizontal'?'دمج أفقي':options.mergeLayout==='vertical'?'دمج رأسي':target==='pdf'?'صفحة مستقلة لكل صورة':'صورة طويلة للطباعة'
  const margin=Math.min(12,options.mergeMargin/297*100)

  return <section className="image-merge-preview" aria-label="معاينة دمج الصور">
    <header className="image-merge-preview-head">
      <div><span className="image-merge-preview-icon"><Images size={17}/></span><div><b>معاينة مباشرة</b><small>{layoutName}</small></div></div>
      <div className="image-merge-page-controls">
        <span className="latin" dir="ltr">{outputLabel}</span>
        {pageCount>1&&<><button aria-label="المعاينة السابقة" disabled={activePage===0} onClick={()=>setPage(activePage-1)}><ChevronRight size={16}/></button>
          <small dir="ltr">{activePage+1} / {pageCount}</small>
          <button aria-label="المعاينة التالية" disabled={activePage>=pageCount-1} onClick={()=>setPage(activePage+1)}><ChevronLeft size={16}/></button></>}
      </div>
    </header>
    {error&&<p className="image-merge-preview-error">{error}</p>}
    <div className={'image-merge-stage '+(options.mergeLayout==='horizontal'?'is-horizontal':options.mergeLayout==='vertical'?'is-vertical':'')}>
      {options.mergeLayout==='a4'?<div className={`merge-sheet a4-sheet ${orientation}`} style={{'--merge-cols':columns,'--merge-rows':Math.ceil(count/columns),'--merge-margin':`${margin}%`} as CSSProperties}>
        {Array.from({length:count},(_,index)=>{
          const item=visible[index]
          return <div className="merge-sheet-cell" key={item?`${item.file.name}-${index}`:`empty-${index}`}>
            {item?<img src={item.url} alt={`معاينة ${item.file.name}`} loading="lazy"/>:<span>{index+1}</span>}
          </div>
        })}
      </div>:options.mergeLayout==='horizontal'?<div className="merge-strip horizontal">
        {visible.map((item,index)=><figure key={`${item.file.name}-${index}`}><img src={item.url} alt={`معاينة ${item.file.name}`} loading="lazy"/><figcaption>{index+1} · {sizeLabel(item.file.size)}</figcaption></figure>)}
      </div>:<div className="merge-strip vertical">
        {visible.map((item,index)=><figure key={`${item.file.name}-${index}`}><img src={item.url} alt={`معاينة ${item.file.name}`} loading="lazy"/><figcaption>{index+1} · {sizeLabel(item.file.size)}</figcaption></figure>)}
      </div>}
    </div>
    <footer className="image-merge-preview-foot">{images.length} صور · هامش {options.mergeMargin} مم · اسحب الملفات لإعادة ترتيبها</footer>
  </section>
}
