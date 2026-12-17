import { useCallback, useEffect, useRef, useState } from 'react'
import { Columns2, ArrowDown, ArrowLeft, ArrowUp, Check, Download, FilePlus2, FolderOpen, GripVertical, Images, Loader2, Pause, Play, Plus, RefreshCw, X } from 'lucide-react'
import { Modal, IconButton, Select } from './Common'
import { FileGlyph, ToolIcon } from './Icons'
import { WheelFace } from './WheelFace'
import { Comparison } from './Comparison'
import { OptionsForm } from './Options'
import { PdfImagePicker, type PdfImageScanStatus } from './PdfImagePicker'
import { PdfPagePicker } from './PdfPagePicker'
import { ImageMergePreview } from './ImageMergePreview'
import { extension, group, newJob, targets, common } from '../lib/formats'
import { message, sizeLabel, toolDefaults, tools, uid, type Options, type SourceFile, type Job, type Preset, type RecordItem, type Settings, type Tool } from '../lib/model'
import { runBatch } from '../lib/batch'
import { createBatchControl, resultsZip } from '../lib/convert'
import { clearRecovery, download, saveRecovery } from '../lib/storage'
import { desktop, send } from '../lib/native'
import type { ProgressNotice } from './ProgressToast'

export type Session = { tool: Tool; files: SourceFile[]; preset?: Preset; target?: string; targets?: string[]; options?: Partial<Options>; recoveryIds?:string[] }
function createJob(file:SourceFile,tool:Tool,target:string|undefined,native:boolean,preset?:Preset){
  const job=newJob(file,tool,target,native)
  if(preset?.inputGroup&&group(extension(file.name))!==preset.inputGroup)return {...job,status:'error' as const,incompatible:true,error:'هذا الإعداد مخصص لفئة ملفات مختلفة.'}
  return job
}
export function Queue({session, settings, presets, close, choose, mergeImages, finished, notify, publishProgress, drag}: {
  session: Session; settings: Settings; presets: Preset[]; close: () => void; choose: () => void
  mergeImages:(files:SourceFile[])=>void; finished: (items: RecordItem[]) => void; notify: (text: string) => void
  publishProgress:(notice:ProgressNotice)=>void; drag: boolean
}) {
  const { tool, files, preset } = session
  const [opts, setOpts] = useState({...toolDefaults(tool, settings.strip), ...preset?.options, ...session.options})
  const [presetId, setPresetId] = useState(preset?.id || '')
  const activePreset=presets.find(item=>item.id===presetId)||(preset?.id===presetId?preset:undefined)
  const [fixed, setFixed] = useState(preset?.target || session.target)
  const [jobs, setJobs] = useState<Job[]>(() => files.map((file,index) => {
    const job=createJob(file,tool,session.targets?.[index]||fixed,desktop,preset)
    return session.recoveryIds?.[index] ? {...job,id:session.recoveryIds[index]} : job
  }))
  const [compare, setCompare] = useState<Job>()
  const [working, setWorking] = useState(false)
  const [paused, setPaused] = useState(false)
  const [zipping, setZipping] = useState(false)
  const [pdfImageStatus,setPdfImageStatus]=useState<PdfImageScanStatus>({loading:false,available:0,selected:0,failed:false})
  const [dragIndex,setDragIndex]=useState<number>()
  const [overIndex,setOverIndex]=useState<number>()
  const reportPdfImageScan=useCallback((status:PdfImageScanStatus)=>setPdfImageStatus(status),[])
  const count = useRef(files.length)
  const recoveryWarned = useRef(false)
  const controller = useRef<AbortController>(null)
  const control = useRef<ReturnType<typeof createBatchControl> | undefined>(undefined)
  useEffect(() => {
    const added = files.slice(count.current).map(file => createJob(file,tool,fixed,desktop,activePreset))
    count.current = files.length
    if (added.length) setJobs(prev => [...prev, ...added])
  }, [files, fixed, tool, activePreset?.id])

  const recoverySignature = jobs.map(job => `${job.id}:${job.target}:${job.status === 'done'}`).join('|')
  useEffect(() => {
    let active = true
    const pending = jobs.filter(job => job.status !== 'done' && job.file instanceof File)
    const clear = () => {void clearRecovery().catch(() => {})}
    if (desktop || !settings.recover || !pending.length) {clear(); return}
    const total = pending.reduce((sum,job) => sum+job.file.size,0)
    if (total > 256*1024**2) {
      clear()
      if (!recoveryWarned.current) notify('استعادة الطابور متاحة حتى 256 ميغابايت. أوقف التحويلات الكبيرة أو عطّل الاستعادة من الإعدادات.')
      recoveryWarned.current = true
      return
    }
    recoveryWarned.current = false
    const timer = window.setTimeout(() => {
      void saveRecovery({id:'current',tool,fileIds:pending.map(job => job.id),files:pending.map(job => job.file as File),targets:pending.map(job => job.target),options:opts})
        .catch(() => {if(active) notify('تعذّر حفظ نسخة استعادة الطابور في تخزين المتصفح.')})
    },350)
    return () => {active=false;clearTimeout(timer)}
  }, [settings.recover,tool,recoverySignature,opts])

  const pending = jobs.filter(j => j.status !== 'done')
  const valid = pending.filter(j => j.target)
  const types = [...new Set(valid.map(j => extension(j.file.name)))]
  const choices = common(types.map(ext => targets(ext, tool, desktop)))
  const current = valid.every(j => j.target === valid[0].target) ? valid[0]?.target : ''
  const result = [...new Set(jobs.flatMap(j => j.result ? [j.result] : []))]
  const merged = tool === 'merge' || tool === 'archive'
  const imageMerge = tool==='merge'&&types.length>0&&types.every(type=>group(type)==='image')
  const canOfferImageMerge=(tool==='convert'||tool==='image')&&!result.length&&pending.length>1&&pending.every(job=>!job.incompatible&&!!job.target&&group(extension(job.file.name))==='image')
  const failed = jobs.filter(j => j.error)
  const progress = Math.round(jobs.reduce((sum,j) => sum + (j.status === 'error' ? 100 : j.progress),0)/Math.max(1,jobs.length))
  const missing = !valid.some(j => !j.incompatible) || (merged && !!failed.length && valid.length !== pending.length) ||
    (tool==='pdfImages'&&(pdfImageStatus.loading||!pdfImageStatus.available||!pdfImageStatus.selected))
  const showPreset = presets.filter(p => (p.tool||'convert')===tool && choices.includes(p.target) && (!p.inputGroup || pending.some(job=>group(extension(job.file.name))===p.inputGroup)))
  const canChange = !working && (!merged || !result.length)
  function update(ids: string[], partial: Partial<Job>) {
    setJobs(prev => prev.map(job => ids.includes(job.id) ? {...job, ...partial} : job))
  }
  function setTarget(to: string) {
    setFixed(to); update(valid.map(j => j.id), {target: to, error: undefined, incompatible:false, status: 'ready'})
  }
  function selectPreset(id: string) {
    const selected=presets.find(item=>item.id===id&&(item.tool||'convert')===tool)
    if(id&&!selected)return notify('هذا الإعداد المسبق مخصص لأداة أخرى.')
    if(selected?.inputGroup&&!pending.some(job=>group(extension(job.file.name))===selected.inputGroup))
      return notify('لا توجد ملفات في القائمة توافق فئة الإدخال لهذا الإعداد.')
    setPresetId(id)
    setOpts({...toolDefaults(tool,settings.strip),...selected?.options})
    setFixed(selected?.target)
    setJobs(current=>current.map(job=>{
      if(job.status==='done')return job
      if(selected?.inputGroup&&group(extension(job.file.name))!==selected.inputGroup)
        return {...job,target:'',status:'error',incompatible:true,error:'هذا الإعداد مخصص لفئة ملفات مختلفة.'}
      const next=createJob(job.file,tool,selected?.target,desktop,selected)
      return {...next,id:job.id}
    }))
  }
  function move(from: number, to: number) {
    if(from===to||from<0||to<0||from>=jobs.length||to>=jobs.length)return
    const list = [...jobs]
    list.splice(to, 0, list.splice(from,1)[0]); setJobs(list)
  }
  function beginReorder(event:React.DragEvent<HTMLButtonElement>,index:number){
    if(working)return
    setDragIndex(index);setOverIndex(index)
    event.dataTransfer.effectAllowed='move'
    event.dataTransfer.setData('application/x-alg-convert-reorder',String(index))
  }
  function acceptReorder(event:React.DragEvent<HTMLDivElement>,index:number){
    if(!event.dataTransfer.types.includes('application/x-alg-convert-reorder'))return
    event.preventDefault();setOverIndex(index)
  }
  function dropReorder(event:React.DragEvent<HTMLDivElement>,index:number){
    if(!event.dataTransfer.types.includes('application/x-alg-convert-reorder'))return
    event.preventDefault()
    const from=Number(event.dataTransfer.getData('application/x-alg-convert-reorder'))
    if(Number.isInteger(from))move(from,index)
    setDragIndex(undefined);setOverIndex(undefined)
  }
  const run = async () => {
    if (tool === 'rename' && !opts.name.trim()) return notify('أدخل اسمًا جديدًا للملف.')
    if (tool === 'protect' && !opts.password.trim()) return notify('أدخل كلمة مرور الملف أولًا.')
    if (tool === 'watermark' && !opts.text.trim()) return notify('أدخل نص العلامة المائية.')
    if (tool === 'extract' && !opts.pages.trim()) return notify('أدخل أرقام الصفحات أو النطاق المطلوب.')
    if (!opts.percent || !opts.w || !opts.h) return notify('يجب أن تكون أبعاد الصورة أكبر من صفر.')
    const signal = (controller.current = new AbortController()).signal
    control.current = createBatchControl()
    const progressId=uid(),first=valid[0]!
    const progressName=valid.length>1?`${first.file.name} (+${valid.length-1})`:first.file.name
    const progressTarget=first.target||tool
    let lastProgress=0,failureMessage=jobs.find(job=>job.error)?.error,failed=!!failureMessage
    publishProgress({id:progressId,fileName:progressName,target:progressTarget,percent:0,state:'working'})
    setPaused(false); setWorking(true)
    try {
      const items = await runBatch(jobs, tool, opts, settings, (ids,changes)=>{
        update(ids,changes)
        if(changes.error||changes.status==='error'){
          failed=true
          failureMessage=changes.error||failureMessage||'تعذّر تحويل أحد الملفات.'
        }
        if(changes.progress===undefined)return
        lastProgress=changes.status==='error'?lastProgress:changes.progress
        const current=jobs.find(job=>ids.includes(job.id))||first
        publishProgress({id:progressId,fileName:current.file.name,target:current.target||progressTarget,percent:lastProgress,state:'working'})
      }, signal, false, control.current)
      if (items.length) finished(items)
      if (signal.aborted) {failed=true;failureMessage='تم إيقاف الطابور.';notify(failureMessage)}
    } catch (error) { failed=true; failureMessage=message(error); notify(failureMessage) } finally {
      publishProgress({id:progressId,fileName:progressName,target:progressTarget,percent:failed?lastProgress:100,state:failed?'error':'success',message:failureMessage})
      control.current?.resume(); control.current = undefined
      setPaused(false); setWorking(false)
    }
  }
  const get = async (items: RecordItem[]) => {
    const item = items[0]
    if (item.path) send('reveal', {path: item.path})
    else if (items.length === 1) download(item.blob!, item.name)
    else {
      setZipping(true)
      try { download(await resultsZip(items), 'ALG-Convert.zip') } catch (error) {notify(message(error))}
      finally {setZipping(false)}
    }
  }
  const hint = failed.length ? `${failed.length} من الملفات تحتاج إلى مراجعة` : !pending.length && result.length ? 'اكتمل التحويل' : ''
  const title=imageMerge?'دمج الصور إلى PDF':tools[tool].title
  return <><Modal title={title} icon={<ToolIcon tool={tool} size={35}/>} onClose={close} locked={working || zipping} wide footer={jobs.length > 0 && <>
    {working ? <>
      <button className="secondary" onClick={() => {if (control.current?.paused) {control.current.resume();setPaused(false)} else {control.current?.pause();setPaused(true)}}}>
        {paused ? <Play size={16}/> : <Pause size={16}/>} {paused ? 'استئناف' : 'إيقاف مؤقت'}
      </button>
      <button className="secondary danger" onClick={() => controller.current?.abort()}>إيقاف التحويل</button>
      <span className="flex items-center gap-2 text-link queue-meter">
        {settings.radial ? <WheelFace appearance={settings.wheel} dark={settings.dark} compact progress={progress}/> : <Loader2 className="animate-spin" size={18}/>}
        {paused ? 'متوقف مؤقتًا' : 'جارٍ التحويل'} <bdi className="latin">{progress}%</bdi>
      </span>
    </> : <>
      <button className="secondary" onClick={close}>{result.length ? 'إغلاق' : 'إلغاء'}</button>
      {!!result.length && <button className={valid.length ? 'text-link' : 'primary'} onClick={() => get(result)} disabled={zipping}>
        {result[0].path ? <><FolderOpen size={18}/>فتح المجلد</> : <>{zipping ? <Loader2 className="animate-spin" size={18}/> : <Download size={18}/>}{result.length === 1 ? 'تنزيل الملف' : 'تنزيل الكل ZIP'}</>}
      </button>}
      {(valid.length > 0 || !result.length) && <button className="primary" onClick={run} disabled={missing}><RefreshCw size={17}/>{imageMerge?'دمج الصور':tool==='merge'?'دمج الملفات':tool==='pdfImages'?'استخراج الصور المحددة':tool === 'compress' ? 'بدء الضغط' : 'بدء التحويل'}</button>}
    </>}
  </>}>
    <p className="note">{preset ? `القالب: ${preset.title}` : imageMerge ? 'ادمج عدة صور في PDF منسّق؛ اختر حجم صفحات A4 الطولي أو العرضي.' : tools[tool].description}</p>
    {!jobs.length ? <button className={'add-surface' + (drag ? ' hover' : '')} onClick={choose}><FilePlus2 size={39} strokeWidth={1.5}/><b>اسحب وأفلت ملفاتك هنا</b><span className="primary"><Plus size={18}/>اختيار الملفات</span></button>
    : <>
      <div className="queue-toolbar">
        <span>{jobs.length === 1 ? 'ملف واحد' : jobs.length === 2 ? 'ملفان' : `${jobs.length} ${jobs.length < 11 ? 'ملفات' : 'ملفًا'}`} <bdi className="latin muted">({sizeLabel(jobs.reduce((n,j) => n+j.file.size,0))})</bdi></span>
        <div className="flex items-center gap-2">
          {canOfferImageMerge&&<button className="text-link" onClick={()=>mergeImages(pending.map(job=>job.file))}><Images size={17}/>دمج الصور</button>}
          {canChange && <button className="text-link" onClick={choose}><Plus size={17}/>إضافة ملفات</button>}
        </div>
      </div>
      <div className="queue-list">
        {jobs.map((job,i) => {
          const formats = targets(extension(job.file.name), tool, desktop)
          return <div className={'queue-item'+(dragIndex===i?' is-reorder-source':'')+(overIndex===i&&dragIndex!==undefined&&dragIndex!==i?' is-reorder-target':'')} key={job.id}
            onDragOver={event=>acceptReorder(event,i)} onDrop={event=>dropReorder(event,i)}>
            <div className="file-info"><FileGlyph size={36} ext={extension(job.file.name)}/>
              <div><bdi className="filename" title={job.file.name}>{job.file.name}</bdi>
                <span className="queue-sub latin" dir="ltr">{sizeLabel(job.file.size)}{job.result && !merged ? ` / ${sizeLabel(job.result.bytes)}` : ''}</span>
              </div>
            </div>
            {job.status === 'done' ? <div className="success"><Check size={18}/>{job.target.toUpperCase()}
              {!merged && <IconButton label={job.result?.path ? 'فتح موقع الملف' : 'حفظ الناتج'} onClick={() => get([job.result!])}>{job.result?.path ? <FolderOpen size={17}/> : <Download size={17}/>}</IconButton>}
            </div> : job.status === 'working' ? <span className="processing"><progress max={100} value={job.progress}/><bdi>{job.progress}%</bdi></span> : <>
              {merged && formats.length > 0 && <div className="reorder">
                <button type="button" className="drag-handle" title="اسحب لإعادة ترتيب الملفات" aria-label="اسحب لإعادة الترتيب" draggable={!working}
                  onDragStart={event=>beginReorder(event,i)} onDragEnd={()=>{setDragIndex(undefined);setOverIndex(undefined)}}><GripVertical size={16}/></button>
                <IconButton label="تحريك لأعلى" disabled={working || !i} onClick={() => move(i,i-1)}><ArrowUp size={16}/></IconButton>
                <IconButton label="تحريك لأسفل" disabled={working || i === jobs.length-1} onClick={() => move(i,i+1)}><ArrowDown size={16}/></IconButton>
              </div>}
              {!working && !job.incompatible && ['jpg','png','webp','avif','bmp','gif'].includes(extension(job.file.name)) &&
                ['jpg','png','webp','avif','bmp','gif'].includes(job.target) && <IconButton label="مقارنة قبل وبعد" onClick={() => setCompare(job)}><Columns2 size={17}/></IconButton>}
              {!!formats.length && !merged && <><ArrowLeft size={16} className="muted"/>
                {formats.length === 1 && !job.incompatible ? <bdi className="latin fixed-type">{formats[0].toUpperCase()}</bdi> :
                  <Select latin label={'صيغة ' + job.file.name} value={job.incompatible ? '' : job.target} placeholder={job.incompatible ? 'اختر' : undefined} disabled={working} options={formats} onChange={target => {update([job.id], {target, error: undefined, incompatible:false, status: 'ready'}); setPresetId(''); setFixed(undefined)}}/>}
              </>}
              <IconButton className="danger" label="إزالة الملف" onClick={() => setJobs(jobs.filter(j => j.id !== job.id))} disabled={working}><X size={17}/></IconButton>
            </>}
            {job.error && <div className="job-error" role="alert">{job.error}</div>}
          </div>
        })}
      </div>
      {!!hint && <p className={failed.length ? 'job-error mt-3' : 'success mt-3'}>{hint}</p>}
      {valid.length > 0 && !working && <>
        <div className="queue-choices">
          {choices.length > 1 && (valid.length > 1 || tool === 'archive') && <label className="field">{merged ? 'صيغة الناتج' : 'تحويل الكل إلى'}<Select value={current} options={choices} placeholder="صيغ متعددة" label={merged?'صيغة الناتج':'تحويل الكل إلى'} onChange={to => { setPresetId(''); setTarget(to) }}/></label>}
          {tool === 'convert' && !!showPreset.length && <label className="field">القالب<Select value={presetId} options={{'':'إعدادات مخصصة',...Object.fromEntries(showPreset.map(p => [p.id,p.title]))}} label="القالب" onChange={selectPreset}/></label>}
        </div>
        {desktop && types.some(t => !targets(t,tool).includes(current)) && types.some(t => group(t) === 'document')
          ? <p className="queue-tip">سيُستخدم محرك LibreOffice المحلي. يتطلب تنزيلًا لمرة واحدة إن لم يكن مجهزًا.</p>
          : types.some(t => group(t) === 'document' && t !== 'pdf') && !opts.layout && <p className="queue-tip">التحويل المدمج للمستندات يعتمد على المحتوى النصي. قد يختلف تنسيق الصفحات والجداول.</p>}
        {types.includes('pdf') && group(current) === 'image' && <p className="queue-tip">ستُحفظ الصفحات في صورة واحدة طويلة.</p>}
        {tool==='pdfImages'&&<PdfImagePicker files={jobs.filter(job=>extension(job.file.name)==='pdf').map(job=>job.file)} selected={opts.imageSelection}
          onChange={imageSelection=>setOpts(previous=>({...previous,imageSelection}))} onStatus={reportPdfImageScan}/>}
        {tool==='split'&&<PdfPagePicker file={valid[0].file} value={opts.pages} onChange={pages=>setOpts(previous=>({...previous,pages}))}/>}
        {tool!=='pdfImages'&&<OptionsForm value={opts} change={setOpts} tool={tool} types={types} target={current || valid[0].target} file={valid[0].file}/>}
        {imageMerge&&<ImageMergePreview files={valid.map(job=>job.file)} options={opts} target={current||valid[0].target}/>}
      </>}
      {result.length === 1 && result[0].path
        ? <p className="queue-tip">تم الحفظ في: <bdi dir="ltr" className="break-all">{result[0].path}</bdi></p>
        : settings.folder && <p className="queue-tip">مجلد الحفظ: <bdi>{settings.folder}</bdi></p>}
    </>}
  </Modal>
  {compare && <Comparison job={compare} options={opts} compress={tool === 'compress'} onChange={setOpts} close={() => setCompare(undefined)}/>}
  </>
}