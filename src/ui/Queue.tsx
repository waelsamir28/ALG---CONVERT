import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Download, FilePlus2, FolderOpen, Loader2, Plus, RefreshCw, X } from 'lucide-react'
import { Modal, IconButton, Select } from './Common'
import { FileGlyph, ToolIcon } from './Icons'
import { WheelFace } from './WheelFace'
import { OptionsForm } from './Options'
import { extension, group, newJob, targets, common } from '../lib/formats'
import { message, sizeLabel, toolDefaults, tools, type SourceFile, type Job, type Preset, type RecordItem, type Settings, type Tool } from '../lib/model'
import { runBatch } from '../lib/batch'
import { resultsZip } from '../lib/convert'
import { download } from '../lib/storage'
import { desktop, send } from '../lib/native'

export type Session = { tool: Tool; files: SourceFile[]; preset?: Preset; target?: string }
export function Queue({session, settings, presets, close, choose, finished, notify, drag}: {
  session: Session; settings: Settings; presets: Preset[]; close: () => void; choose: () => void
  finished: (items: RecordItem[]) => void; notify: (text: string) => void; drag: boolean
}) {
  const { tool, files, preset } = session
  const [opts, setOpts] = useState({...toolDefaults(tool, settings.strip), ...preset?.options})
  const [presetId, setPresetId] = useState(preset?.id || '')
  const [fixed, setFixed] = useState(preset?.target || session.target)
  const [jobs, setJobs] = useState<Job[]>(() => files.map(file => newJob(file, tool, fixed, desktop)))
  const [working, setWorking] = useState(false)
  const [zipping, setZipping] = useState(false)
  const count = useRef(files.length)
  const controller = useRef<AbortController>(null)
  useEffect(() => {
    const added = files.slice(count.current).map(file => newJob(file, tool, fixed, desktop))
    count.current = files.length
    if (added.length) setJobs(prev => [...prev, ...added])
  }, [files, fixed, tool])

  const pending = jobs.filter(j => j.status !== 'done')
  const valid = pending.filter(j => j.target)
  const types = [...new Set(valid.map(j => extension(j.file.name)))]
  const choices = common(types.map(ext => targets(ext, tool, desktop)))
  const current = valid.every(j => j.target === valid[0].target) ? valid[0]?.target : ''
  const result = [...new Set(jobs.flatMap(j => j.result ? [j.result] : []))]
  const merged = tool === 'merge' || tool === 'archive'
  const failed = jobs.filter(j => j.error)
  const progress = Math.round(jobs.reduce((sum,j) => sum + (j.status === 'error' ? 100 : j.progress),0)/Math.max(1,jobs.length))
  const missing = !valid.some(j => !j.incompatible) || (merged && !!failed.length && valid.length !== pending.length)
  const showPreset = presets.filter(p => choices.includes(p.target))
  const canChange = !working && (!merged || !result.length)
  function update(ids: string[], partial: Partial<Job>) {
    setJobs(prev => prev.map(job => ids.includes(job.id) ? {...job, ...partial} : job))
  }
  function setTarget(to: string) {
    setFixed(to); update(valid.map(j => j.id), {target: to, error: undefined, incompatible:false, status: 'ready'})
  }
  function selectPreset(id: string) {
    setPresetId(id)
    const p = presets.find(p => p.id === id)
    setOpts({...toolDefaults(tool, settings.strip), ...p?.options})
    if (p) setTarget(p.target)
    else setFixed(undefined)
  }
  function move(from: number, to: number) {
    const list = [...jobs]
    list.splice(to, 0, list.splice(from,1)[0]); setJobs(list)
  }
  const run = async () => {
    if (tool === 'protect' && !opts.password.trim()) return notify('أدخل كلمة مرور الملف أولًا.')
    if (tool === 'watermark' && !opts.text.trim()) return notify('أدخل نص العلامة المائية.')
    if (tool === 'extract' && !opts.pages.trim()) return notify('أدخل أرقام الصفحات أو النطاق المطلوب.')
    if (!opts.percent || !opts.w || !opts.h) return notify('يجب أن تكون أبعاد الصورة أكبر من صفر.')
    const signal = (controller.current = new AbortController()).signal
    setWorking(true)
    try {
      const items = await runBatch(jobs, tool, opts, settings, update, signal)
      if (items.length) finished(items)
      if (signal.aborted) notify('تم إيقاف الطابور.')
    } catch (error) { notify(message(error)) } finally { setWorking(false) }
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
  return <Modal title={tools[tool].title} icon={<ToolIcon tool={tool} size={35}/>} onClose={close} locked={working || zipping} wide footer={jobs.length > 0 && <>
    {working ? <>
      <button className="secondary danger" onClick={() => controller.current?.abort()}>إيقاف التحويل</button>
      <span className="flex items-center gap-2 text-link queue-meter">
        {settings.radial ? <WheelFace appearance={settings.wheel} dark={settings.dark} compact progress={progress}/> : <Loader2 className="animate-spin" size={18}/>}
        جارٍ التحويل <bdi className="latin">{progress}%</bdi>
      </span>
    </> : <>
      <button className="secondary" onClick={close}>{result.length ? 'إغلاق' : 'إلغاء'}</button>
      {!!result.length && <button className={valid.length ? 'text-link' : 'primary'} onClick={() => get(result)} disabled={zipping}>
        {result[0].path ? <><FolderOpen size={18}/>فتح المجلد</> : <>{zipping ? <Loader2 className="animate-spin" size={18}/> : <Download size={18}/>}{result.length === 1 ? 'تنزيل الملف' : 'تنزيل الكل ZIP'}</>}
      </button>}
      {(valid.length > 0 || !result.length) && <button className="primary" onClick={run} disabled={missing}><RefreshCw size={17}/>{tool === 'merge' ? 'دمج الملفات' : tool === 'compress' ? 'بدء الضغط' : 'بدء التحويل'}</button>}
    </>}
  </>}>
    <p className="note">{preset ? `القالب: ${preset.title}` : tools[tool].description}</p>
    {!jobs.length ? <button className={'add-surface' + (drag ? ' hover' : '')} onClick={choose}><FilePlus2 size={39} strokeWidth={1.5}/><b>اسحب وأفلت ملفاتك هنا</b><span className="primary"><Plus size={18}/>اختيار الملفات</span></button>
    : <>
      <div className="queue-toolbar">
        <span>{jobs.length === 1 ? 'ملف واحد' : jobs.length === 2 ? 'ملفان' : `${jobs.length} ${jobs.length < 11 ? 'ملفات' : 'ملفًا'}`} <bdi className="latin muted">({sizeLabel(jobs.reduce((n,j) => n+j.file.size,0))})</bdi></span>
        {canChange && <button className="text-link" onClick={choose}><Plus size={17}/>إضافة ملفات</button>}
      </div>
      <div className="queue-list">
        {jobs.map((job,i) => {
          const formats = targets(extension(job.file.name), tool, desktop)
          return <div className="queue-item" key={job.id}>
            <div className="file-info"><FileGlyph size={36} ext={extension(job.file.name)}/>
              <div><bdi className="filename" title={job.file.name}>{job.file.name}</bdi>
                <span className="queue-sub latin" dir="ltr">{sizeLabel(job.file.size)}{job.result && !merged ? ` / ${sizeLabel(job.result.bytes)}` : ''}</span>
              </div>
            </div>
            {job.status === 'done' ? <div className="success"><Check size={18}/>{job.target.toUpperCase()}
              {!merged && <IconButton label={job.result?.path ? 'فتح موقع الملف' : 'حفظ الناتج'} onClick={() => get([job.result!])}>{job.result?.path ? <FolderOpen size={17}/> : <Download size={17}/>}</IconButton>}
            </div> : job.status === 'working' ? <span className="processing"><progress max={100} value={job.progress}/><bdi>{job.progress}%</bdi></span> : <>
              {merged && formats.length > 0 && <div className="reorder">
                <IconButton label="تحريك لأعلى" disabled={working || !i} onClick={() => move(i,i-1)}><ArrowUp size={16}/></IconButton>
                <IconButton label="تحريك لأسفل" disabled={working || i === jobs.length-1} onClick={() => move(i,i+1)}><ArrowDown size={16}/></IconButton>
              </div>}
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
          {choices.length > 1 && (valid.length > 1 || tool === 'archive') && <label className="field">{merged ? 'صيغة الناتج' : 'تحويل الكل إلى'}<Select value={current} options={choices} placeholder="صيغ متعددة" label="تحويل الكل إلى" onChange={to => { setPresetId(''); setTarget(to) }}/></label>}
          {tool === 'convert' && !!showPreset.length && <label className="field">القالب<Select value={presetId} options={{'':'إعدادات مخصصة',...Object.fromEntries(showPreset.map(p => [p.id,p.title]))}} label="القالب" onChange={selectPreset}/></label>}
        </div>
        {desktop && types.some(t => !targets(t,tool).includes(current)) && types.some(t => group(t) === 'document')
          ? <p className="queue-tip">سيُستخدم محرك LibreOffice المحلي. يتطلب تنزيلًا لمرة واحدة إن لم يكن مجهزًا.</p>
          : types.some(t => group(t) === 'document' && t !== 'pdf') && !opts.layout && <p className="queue-tip">التحويل المدمج للمستندات يعتمد على المحتوى النصي. قد يختلف تنسيق الصفحات والجداول.</p>}
        {types.includes('pdf') && group(current) === 'image' && <p className="queue-tip">ستُحفظ الصفحات في صورة واحدة طويلة.</p>}
        <OptionsForm value={opts} change={setOpts} tool={tool} types={types} target={current || valid[0].target} file={valid[0].file}/>
      </>}
      {result.length === 1 && result[0].path
        ? <p className="queue-tip">تم الحفظ في: <bdi dir="ltr" className="break-all">{result[0].path}</bdi></p>
        : settings.folder && <p className="queue-tip">مجلد الحفظ: <bdi>{settings.folder}</bdi></p>}
    </>}
  </Modal>
}