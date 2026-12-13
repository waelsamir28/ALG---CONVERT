import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Cpu, Download, ExternalLink, FileText, HardDrive, Loader2, RefreshCw, Search, ShieldCheck, TriangleAlert } from 'lucide-react'
import { engineBytes, engineInventory, engineSections, type EngineManifest, type EngineRecord, type EngineSection, type EngineStatusKey } from '../lib/engines'
import { desktop, rpc } from '../lib/native'
import { message, sizeLabel } from '../lib/model'
import { Empty } from './Common'

type Notify=(message:string)=>void
type Status=Partial<Record<EngineStatusKey,boolean>>
const sectionOrder=Object.keys(engineSections) as EngineSection[]

function versions(entry:EngineRecord,manifest?:EngineManifest){
  if(entry.versionLabel)return entry.versionLabel
  const names=entry.versionPackages||entry.packages
  const found=names.map(name=>manifest?.versions[name]).filter((value):value is string=>!!value)
  return found.length?found.join(' · '):''
}
function statusLabel(entry:EngineRecord,status:Status,loading:boolean){
  if(entry.mode==='bundled')return entry.runtime==='windows'?'مضمّن في تطبيق Windows':'مضمّن محليًا · عند الطلب'
  if(!desktop)return 'متاح في تطبيق Windows فقط'
  if(loading)return 'جارٍ فحص الحالة…'
  return status[entry.statusKey!]?'جاهز':'غير مجهز'
}
function bytesLabel(bytes:number){return bytes>0?sizeLabel(bytes):'—'}

export function Engines({notify}:{notify:Notify}){
  const [query,setQuery]=useState('')
  const [status,setStatus]=useState<Status>({})
  const [statusLoading,setStatusLoading]=useState(desktop)
  const [busy,setBusy]=useState<EngineStatusKey>()
  const [manifest,setManifest]=useState<EngineManifest>()
  const [manifestLoading,setManifestLoading]=useState(true)
  const refreshStatus=useCallback(async()=>{
    if(!desktop){setStatusLoading(false);return}
    setStatusLoading(true)
    try{setStatus(await rpc<Status>('engineStatus'))}
    catch(error){notify(message(error,'تعذّر قراءة حالة محركات Windows.'))}
    finally{setStatusLoading(false)}
  },[notify])
  useEffect(()=>{
    const controller=new AbortController()
    fetch(new URL('engines/engine-manifest.json',document.baseURI),{signal:controller.signal,cache:'no-store'})
      .then(response=>{if(!response.ok)throw new Error('manifest missing');return response.json() as Promise<EngineManifest>})
      .then(value=>{if(!controller.signal.aborted)setManifest(value)})
      .catch(()=>{})
      .finally(()=>{if(!controller.signal.aborted)setManifestLoading(false)})
    void refreshStatus()
    return()=>controller.abort()
  },[refreshStatus])
  async function prepare(key:EngineStatusKey){
    setBusy(key)
    try{setStatus(await rpc<Status>('prepare',{engine:key}));notify('تم تجهيز المحرك. أصبح متاحًا دون اتصال.')}
    catch(error){notify(message(error,'تعذّر تجهيز المحرك. تحقق من الاتصال بالإنترنت.'))}
    finally{setBusy(undefined)}
  }
  const filtered=useMemo(()=>{
    const term=query.trim().toLowerCase()
    if(!term)return engineInventory
    return engineInventory.filter(entry=>`${entry.name} ${entry.role} ${entry.packages.join(' ')} ${entry.inputs.join(' ')} ${entry.outputs.join(' ')} ${entry.license}`.toLowerCase().includes(term))
  },[query])
  const total=manifest?.totalBytes||0
  return <section className="engines-page">
    <div className="section-heading"><div><h1>محركات التحويل</h1><p className="muted">جرد المحركات المدمجة والاختيارية، حالتها، استخداماتها، صيغها وتراخيصها.</p></div>
      {desktop&&<button className="secondary" disabled={statusLoading} onClick={()=>void refreshStatus()}>{statusLoading?<Loader2 size={16} className="animate-spin"/>:<RefreshCw size={16}/>}تحديث الحالة</button>}</div>
    <div className="engine-summary-grid">
      <article className="surface"><span><Cpu size={18}/>محركات مسجلة</span><strong className="latin">{engineInventory.length}</strong></article>
      <article className="surface"><span><HardDrive size={18}/>ملفات المحركات المضمنة</span><strong className="latin" dir="ltr">{manifestLoading?'…':bytesLabel(total)}</strong></article>
      <article className="surface"><span><ShieldCheck size={18}/>المعالجة</span><strong>محلية</strong></article>
    </div>
    <div className="engine-audit-note"><TriangleAlert size={20}/><div><strong>نتيجة تدقيق التداخل</strong><p>لم نضف PdfPig/PDFsharp أو ExcelDataReader أو ACadSharp أو SharpGLTF أو Svg.Skia: مسارات PDF.js + pdf-lib + qpdf، وSheetJS، وLibreDWG/dxf، وThree.js، وImageMagick تغطي المجالات نفسها حاليًا. أُضيف Marked فقط لأنه يسد نقصًا فعليًا: تحويل Markdown إلى HTML مع الحفاظ على البنية، بحزمة MIT صغيرة بدل إضافة محرك متكرر أو ضخم.</p></div></div>
    <div className="notice-card engine-license-notice"><FileText size={18}/><span>التراخيص كما تعلنها الحزم أو المشروع، وليست فتوى قانونية. تتضمن الحزمة مكونات GPL/LGPL وملفات 7-Zip ذات قيد unRAR؛ راجع تفاصيل كل محرك وملف <bdi dir="ltr" className="latin">licenses.txt</bdi> قبل إعادة التوزيع التجاري.</span></div>
    <label className="search-box engine-search"><Search size={18}/><input type="search" value={query} placeholder="ابحث عن محرك أو صيغة أو ترخيص" onChange={event=>setQuery(event.target.value)}/></label>
    {sectionOrder.map(section=>{
      const entries=filtered.filter(entry=>entry.section===section)
      if(!entries.length)return null
      return <section className="engine-section" key={section}>
        <div className="section-heading"><h2>{engineSections[section]}</h2><span className="muted">{entries.length} محرك</span></div>
        <div className="engine-list">
          {entries.map(entry=>{
            const assetBytes=engineBytes(entry,manifest)
            const version=versions(entry,manifest)
            const ready=entry.statusKey?status[entry.statusKey]:true
            return <article className="surface engine-card" key={entry.id}>
              <header className="engine-card-head">
                <div className="engine-title"><span className="engine-mark"><Cpu size={20}/></span><div><h3>{entry.name}</h3><div className="engine-meta latin" dir="ltr">{entry.packages.join(' · ')}{version&&<bdi> · v{version}</bdi>}</div></div></div>
                <div className="engine-actions">
                  {entry.mode==='optional'&&entry.statusKey&&desktop&&!ready&&<button className="secondary" disabled={!!busy||statusLoading} onClick={()=>void prepare(entry.statusKey!)}>
                    {busy===entry.statusKey?<Loader2 size={15} className="animate-spin"/>:<Download size={15}/>}تجهيز</button>}
                  {entry.mode==='optional'&&entry.statusKey&&desktop&&ready&&<span className="engine-ready"><Check size={15}/>جاهز</span>}
                  <span className={'engine-status'+(entry.mode==='optional'&&desktop&&ready?' ready':'')}><i/>{statusLabel(entry,status,statusLoading)}</span>
                </div>
              </header>
              <p className="engine-role">{entry.role}</p>
              <div className="engine-format-groups">
                <div><b>الإدخال</b><p dir="ltr" className="latin">{entry.inputs.join(' · ')}</p></div>
                <div><b>الإخراج</b><p dir="ltr" className="latin">{entry.outputs.join(' · ')}</p></div>
              </div>
              <footer className="engine-card-footer">
                <span><ShieldCheck size={14}/><b>الترخيص</b>{entry.license}</span>
                <span><HardDrive size={14}/><b>الحجم المضمن</b><bdi dir="ltr" className="latin">{bytesLabel(assetBytes)}</bdi></span>
                {entry.note&&<span className="engine-note">{entry.note}</span>}
              </footer>
            </article>
          })}
        </div>
      </section>
    })}
    {!filtered.length&&<Empty icon={<Search/>} title="لا توجد محركات مطابقة"><button className="text-link" onClick={()=>setQuery('')}>مسح البحث</button></Empty>}
    <div className="engine-manifest-foot"><ExternalLink size={15}/><span>أحجام ملفات الويب تُقرأ من بيان التهيئة المولد أثناء البناء. المحركات الاختيارية في Windows لا تُنزّل إلا بطلب صريح من زر «تجهيز».</span></div>
  </section>
}
