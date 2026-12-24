import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Download, Info, Undo2, X } from 'lucide-react'
import { Dashboard, Footer, FormatsModal, Help, Sidebar, ToolsModal, Topbar } from './ui/Dashboard'
import { HistoryList } from './ui/History'
import { Preferences, Presets } from './ui/Preferences'
import { Queue, type Session } from './ui/Queue'
import { LinkInput } from './ui/LinkInput'
import { Radial, openWheel, type RadialAction, type Wheel } from './ui/Radial'
import { WheelEditor } from './ui/WheelEditor'
import { ProgressToast, type ProgressNotice } from './ui/ProgressToast'
import { useWatch, WatchPage } from './ui/Watch'
import { IconButton, Modal } from './ui/Common'
import { Engines } from './ui/Engines'
import { FormatFields } from './ui/FormatFields'
import { WheelProfiles } from './ui/WheelProfiles'
import { Shortcuts } from './ui/Shortcuts'
import { ThemePage } from './ui/ThemePage'
import { About } from './ui/About'
import { SplashScreen } from './ui/SplashScreen'
import { defaultFormatCategories, restoreFormatCategories } from './lib/format-categories'
import { defaults, initialPresets, message, restoreSettings, toolDefaults, uid, type SourceFile, type Page, type RecordItem, type Tool } from './lib/model'
import { clearRecovery, db, download, getRecovery, useStored } from './lib/storage'
import { extension, formatRanking, group, newJob } from './lib/formats'
import { bindingFromEvent, editingTarget } from './lib/keyboard'
import { droppedFiles, inspectDrag, modifier } from './lib/drop'
import { desktop, listen, registerDrops, rpc, send, syncSettings, type NativeEvent, type NativeFile } from './lib/native'
import { runBatch } from './lib/batch'
import { resultsZip } from './lib/convert'
import { latestRelease } from './lib/update'

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [splash,setSplash]=useState(()=>{
    try{return sessionStorage.getItem('alg.splash.seen')!=='true'}catch{return true}
  })
  const [settings, setSettings] = useStored('preferences', defaults, restoreSettings)
  const [presets, setPresets] = useStored('presets', initialPresets)
  const [formatCategories, setFormatCategories] = useStored('formatCategories',defaultFormatCategories,restoreFormatCategories)
  const [mobileNavOpen,setMobileNavOpen] = useState(false)
  const closeNavigation=useCallback(()=>setMobileNavOpen(false),[])
  const toggleNavigation=useCallback(()=>setMobileNavOpen(open=>!open),[])
  const [history, setHistory] = useState<RecordItem[]>([])
  const rank = useMemo(() => formatRanking(settings.smartWheel ? history : []), [settings.smartWheel, history])
  const [modal, setModal] = useState<'tools' | 'formats' | 'support' | 'help' | 'url' | 'wheel'>()
  const [session, setSession] = useState<Session>()
  const [wheel, setWheel] = useState<Wheel>()
  const [url, setUrl] = useState('')
  const [drag, setDrag] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [busy, setBusy] = useState(0)
  const [progressNotice,setProgressNotice] = useState<ProgressNotice>()
  const [toast, setToast] = useState('')
  const [updateTag, setUpdateTag] = useState('')
  const announcedUpdate = useRef('')
  const [undoToast, setUndoToast] = useState<RecordItem>()
  const undoTimer = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const directory = useRef<HTMLInputElement>(null)
  const actionRef = useRef<RadialAction | undefined>(undefined)
  const timer = useRef(0)
  const progressTimer = useRef(0)
  const dismissedProgress = useRef<string | undefined>(undefined)
  const notify = useCallback((text: string) => {
    setToast(text); clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 4300)
  }, [])
  const publishProgress = useCallback((notice:ProgressNotice) => {
    if(dismissedProgress.current===notice.id)return
    if(dismissedProgress.current)dismissedProgress.current=undefined
    clearTimeout(progressTimer.current)
    setProgressNotice(notice)
    if(desktop){
      const accent=getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()
      send(notice.state==='working'?'activityProgress':'activityState',{...notice,accent,dark:settings.dark})
    }
    if(notice.state!=='working')progressTimer.current=window.setTimeout(()=>{
      setProgressNotice(current=>current?.id===notice.id?undefined:current)
      if(desktop)send('activityState',{id:notice.id,state:'dismiss'})
    },2500)
  },[settings.dark])
  useEffect(()=>()=>clearTimeout(progressTimer.current),[])
  useEffect(()=>{
    if(!splash)return
    try{sessionStorage.setItem('alg.splash.seen','true')}catch{/* Storage may be disabled in private contexts. */}
    const timeout=window.setTimeout(()=>setSplash(false),5000)
    return()=>window.clearTimeout(timeout)
  },[splash])
  const close = () => { setModal(undefined); setWheel(undefined); actionRef.current = undefined }
  function go(key: Page) {
    close(); setPage(key); setMobileNavOpen(false); window.scrollTo({top:0})
  }
  const finished = useCallback((items: RecordItem[]) => {
    if (!items.length) return
    const undoable=items.find(item=>desktop && item.undoToken)
    if(undoable) {
      setUndoToast(undoable)
      clearTimeout(undoTimer.current)
      undoTimer.current=window.setTimeout(()=>{
        if(!settings.saveHistory)send('discardUndo',{token:undoable.undoToken})
        setUndoToast(undefined)
      },6000)
    }
    const summary = items.length === 1 ? `اكتمل ${items[0].name}` : `اكتمل تحويل ${items.length} ملفات`
    if(undoable)notify('استُبدل الملف الأصلي. يمكنك التراجع من سجل التحويلات أو من هذا التنبيه.')
    if (settings.notifications) {
      if (desktop) send('notify',{text:summary})
      else if ('Notification' in window && Notification.permission === 'granted') new Notification('ALG-CONVERT',{body:summary})
    }
    if (settings.sound) {
      try {
        const context = new AudioContext(), oscillator = context.createOscillator(), gain = context.createGain()
        oscillator.type = 'sine'; oscillator.frequency.value = 740
        gain.gain.setValueAtTime(.0001,context.currentTime); gain.gain.exponentialRampToValueAtTime(.08,context.currentTime+.025)
        gain.gain.exponentialRampToValueAtTime(.0001,context.currentTime+.22)
        oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime+.23)
        window.setTimeout(() => void context.close(),350)
      } catch { /* Audio is optional; the in-app result remains available. */ }
    }
    if (!settings.saveHistory) return
    setHistory(prev => [...items, ...prev].sort((a,b) => b.date-a.date))
    db().then(async conn => {
      const tx = conn.transaction('history','readwrite')
      await Promise.all(items.map(item => tx.store.put(item)))
      await tx.done
    }).catch(() => notify('تم التحويل لكن تعذّر حفظ السجل. نزّل النتائج قبل إغلاق الصفحة.'))
  }, [settings.notifications, settings.sound, settings.saveHistory, notify])
  const watch = useWatch(settings, finished, notify)
  useEffect(() => {
    let mounted = true
    db().then(conn => conn.getAll('history')).then(items => {
      if (mounted) setHistory(items.sort((a,b) => b.date-a.date))
    }).catch(() => notify('السجل متاح في هذه الجلسة فقط.'))
    const onFull = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFull)
    return () => { mounted = false; document.removeEventListener('fullscreenchange', onFull) }
  }, [notify])
  useEffect(() => {
    if (desktop || !settings.recover) return
    let active = true
    getRecovery().then(record => {
      if (!active || !record?.files?.length) return
      setSession(current => current || {tool:record.tool as Tool,files:record.files,targets:record.targets,recoveryIds:record.fileIds,options:record.options})
      notify('استُعيد طابور التحويل المحفوظ على هذا الجهاز.')
    }).catch(() => {})
    return () => {active=false}
  }, [settings.recover,notify])
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light'
    document.documentElement.dataset.palette = settings.appTheme
    document.documentElement.dataset.sidebarMotion = settings.sidebarMotion ? 'on' : 'off'
    syncSettings(settings, presets, rank)
  }, [settings, presets, rank])
  useEffect(() => {
    if (!settings.autoUpdate) return
    const controller = new AbortController()
    void latestRelease(controller.signal).then(release => {
      if (!release?.newer || controller.signal.aborted || announcedUpdate.current === release.tag) return
      announcedUpdate.current = release.tag
      setUpdateTag(release.tag)
    }).catch(() => {})
    return () => controller.abort()
  }, [settings.autoUpdate])
  function openUpdatePage() {
    const tag = updateTag
    setUpdateTag('')
    if (desktop) send('openReleases')
    else window.open(`https://github.com/waelsamir28/ALG---CONVERT/releases/tag/${encodeURIComponent(tag)}`, '_blank', 'noopener,noreferrer')
  }
  async function toggleFull() {
    try {
      if (desktop) {setFullscreen(await rpc<boolean>('fullscreen'));return}
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {notify('تعذّر ملء الشاشة هنا. استخدم F11 أو افتح التطبيق في نافذة مستقلة.')}
  }
  const removeHistory = async (id?: string) => {
    const forgotten = history.filter(item => !id || item.id === id)
    if (desktop) forgotten.forEach(item => {if(item.undoToken)send('discardUndo',{token:item.undoToken})})
    if(undoToast && forgotten.some(item=>item.undoToken===undoToast.undoToken))setUndoToast(undefined)
    setHistory(prev => prev.filter(item => id && item.id !== id))
    try {
      const conn = await db()
      if (id) await conn.delete('history', id); else await conn.clear('history')
    } catch {notify('تعذّر تحديث السجل المحفوظ.')}
  }
  async function undoRecord(item: RecordItem) {
    if (!desktop || !item.undoToken) return
    try {
      await rpc('undo',{token:item.undoToken})
      const next={...item,undoToken:undefined}
      setHistory(prev=>prev.map(row=>row.id===item.id?next:row))
      void db().then(conn=>conn.put('history',next)).catch(()=>{})
      clearTimeout(undoTimer.current);setUndoToast(undefined)
      notify('استُعيد الملف الأصلي بنجاح.')
    } catch(error) {notify(message(error,'تعذّر التراجع؛ ربما تغيّر الملف بعد التحويل.'))}
  }
  const openTool = (tool: Tool) => { close(); setSession({tool, files:[]}) }
  const closeSession = () => {setSession(undefined); if (!desktop) void clearRecovery().catch(() => {})}
  const radial = () => { close(); setWheel(openWheel()) }
  const customize = () => {setToast(''); setModal('wheel')}
  const closeEditor = () => setModal(undefined)
  async function instant(files: SourceFile[], action: RadialAction, native?: NativeEvent) {
    const {tool, target, preset} = action
    const jobs = files.map(f => newJob(f,tool,preset?.target || target,desktop))
    if (!native && jobs.some(j => j.error)) {
      notify('اختيار غير متوافق. حدّد صيغة مناسبة لكل ملف.')
      setSession({tool:'convert',files}); return
    }
    setBusy(b => b+1)
    let error = jobs.find(j => j.error)?.error
    const batch = native?.batch || uid()
    const progress = new Map(jobs.filter(j => !j.error).map(j => [j.id,0]))
    const fileLabel=files.length>1?`${files[0].name} (+${files.length-1})`:files[0]?.name||'الملف'
    const outputTarget=jobs[0]?.target||target||tool
    let total=0,lastPercent=0
    publishProgress({id:batch,fileName:fileLabel,target:outputTarget,percent:0,state:'working'})
    try {
      const result = await runBatch(jobs,tool,{...toolDefaults(tool,settings.strip), ...preset?.options},settings,(ids, patch) => {
        if (patch.error) error = patch.error
        if (patch.progress === undefined) return
        const value = Math.max(0,Math.min(100,patch.progress))
        for (const id of ids) {
          total += value - (progress.get(id) || 0)
          progress.set(id,value)
        }
        const percent=progress.size?Math.round(total/progress.size):0
        if(percent===lastPercent)return
        lastPercent=percent
        const active=jobs.find(job=>ids.includes(job.id))
        publishProgress({id:batch,fileName:active?.file.name||fileLabel,target:active?.target||outputTarget,percent,state:'working'})
      },undefined, native?.watch)
      if (result.length) {
        finished(result)
        if (!settings.folder && !result[0].path) {
          if (result.length === 1) download(result[0].blob!,result[0].name)
          else download(await resultsZip(result), 'ALG-Convert.zip')
        }
      }
    } catch (err) { error = message(err) }
    finally {
      publishProgress({id:batch,fileName:fileLabel,target:outputTarget,percent:error?lastPercent:100,state:error?'error':'success',message:error?message(error):undefined})
      if (native?.batch) send('completed', {batch:native.batch, error})
      setBusy(b => b-1)
    }
  }
  function accept(files: SourceFile[], action = actionRef.current, native?: NativeEvent) {
    close()
    if (!files.length) return
    if (action && (action.tool !== 'convert' || action.target || action.preset)) {
      if (['merge','split','pdfImages'].includes(action.tool)) {
        setToast('')
        setSession({tool:action.tool,files,preset:action.preset,target:action.target})
      } else void instant(files, action, native)
      return
    }
    setToast('')
    setSession(prev => prev ? {...prev, files:prev.files.concat(files)} : {tool:'convert',files})
  }
  function smartDrop(types:string[]) {
    return types.length>0&&(types.every(type=>type==='pdf')||types.length>1&&types.every(type=>group(type)==='image'))
  }
  async function choose(folder = false) {
    if (!desktop) { (folder ? directory : input).current?.click(); return }
    try {
      const list = await rpc<NativeFile[]>('pick', {folder})
      accept(list)
    } catch (error) {notify(message(error))}
  }
  const selectWheel = (action: RadialAction) => {
    const files = wheel?.files
    setWheel(undefined)
    if (files) accept(files, action)
    else {actionRef.current = action; void choose()}
  }
  useEffect(() => {
    if (!desktop) return
    return listen(async event => {
      if(event.kind==='progressDismiss'){
        const id=event.id
        if(id){
          dismissedProgress.current=id
          clearTimeout(progressTimer.current)
          setProgressNotice(current=>current?.id===id?undefined:current)
        }
        return
      }
      if (event.kind === 'notice') return notify(event.text || '')
      if (event.kind === 'fullscreen') return setFullscreen(event.text === 'true')
      if (event.kind === 'link') {
        actionRef.current = {tool:event.tool || 'convert', target:event.target, preset:presets.find(p => p.id === event.preset)}
        setUrl(event.text || ''); setModal('url'); return
      }
      if (!event.files?.length) return
      try {
        const preset = presets.find(p => p.id === event.preset)
        accept(event.files, {tool:event.tool || 'convert',target:event.target,preset}, event)
      } catch (err) {
        const error = message(err)
        notify(error); if (event.batch) send('completed',{batch:event.batch, error})
      }
    })
  })
  useEffect(() => {send('ready')}, [])
  useEffect(() => {
    const over = (e: DragEvent) => {
      const data = e.dataTransfer
      if (!data || (!data.types.includes('Files') && !data.types.some(t => t.startsWith('text/')))) return
      e.preventDefault(); data.dropEffect = 'copy'
      if (modal === 'wheel') {data.dropEffect = 'none'; return}
      if (!wheel && !session && settings.radial && modifier(e, settings.shortcut)) {
        const types=inspectDrag(data)
        setWheel(openWheel(e.clientX,e.clientY,types,undefined,true,smartDrop(types))); setDrag(false)
      } else if (!wheel) setDrag(true)
    }
    const leave = (e: DragEvent) => {
      if (e.relatedTarget || e.clientX > 0 && e.clientX < innerWidth && e.clientY > 0 && e.clientY < innerHeight) return
      setDrag(false); if (wheel?.drag) setWheel(undefined)
    }
    const drop = async (e: DragEvent) => {
      const data=e.dataTransfer
      if(data?.types.includes('application/x-alg-convert-reorder'))return
      e.preventDefault(); setDrag(false)
      if (!data || modal === 'wheel') return
      const link = data.getData('text/uri-list').split('\n').find(s => s && !s.startsWith('#')) || data.getData('text/plain')
      const sector = (e.target as Element).closest<SVGGElement>('[data-wheel]')?.dataset.wheel
      const action: RadialAction | undefined = sector ? JSON.parse(sector) : undefined
      try {
        const files = await droppedFiles(data)
        if (!files.length && link) {
          setWheel(undefined); setUrl(link.trim()); actionRef.current = action; setModal('url'); return
        }
        if (!files.length) {close();notify('لم يتم العثور على ملفات.');return}
        await registerDrops(files)
        if (!action && !session && (wheel || (settings.radial && modifier(e,settings.shortcut)))) {
          const types=files.map(f=>extension(f.name))
          setWheel(openWheel(e.clientX,e.clientY,types,files,false,smartDrop(types)));return
        }
        accept(files,action)
      } catch (err) { close(); notify(message(err)) }
    }
    const paste = (e: ClipboardEvent) => {
      if (modal === 'wheel' || e.target instanceof HTMLInputElement || !e.clipboardData?.files.length) return
      accept(Array.from(e.clipboardData.files))
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'F11') {e.preventDefault(); void toggleFull()}
      if (e.key === 'Escape') {setDrag(false); if (desktop && fullscreen && !modal && !wheel && !session) void toggleFull()}
      if (e.repeat || modal || wheel || session || editingTarget(e.target)) return
      const binding = bindingFromEvent(e)
      const action = (Object.entries(settings.keyBindings).find(([,value])=>value===binding)?.[0])
      if (!action) return
      e.preventDefault()
      if (action==='openFiles') void choose()
      else if (action==='openFolder') void choose(true)
      else if (action==='allTools') setModal('tools')
      else if (action==='history') go('history')
      else if (action==='theme') setSettings(prev=>({...prev,dark:!prev.dark}))
      else if (action==='radial') radial()
    }
    window.addEventListener('dragover',over); window.addEventListener('dragleave',leave); window.addEventListener('drop',drop)
    window.addEventListener('paste', paste); window.addEventListener('keydown',key)
    return () => {
      window.removeEventListener('dragover',over); window.removeEventListener('dragleave',leave); window.removeEventListener('drop',drop)
      window.removeEventListener('paste',paste); window.removeEventListener('keydown',key)
    }
  })
  const historyProps = {items:history, more: () => go('history'), remove: removeHistory, start: () => choose(), undo: undoRecord}
  const dismissProgress=()=>{
    clearTimeout(progressTimer.current)
    const id=progressNotice?.id
    if(id)dismissedProgress.current=id
    setProgressNotice(undefined)
    if(desktop&&id)send('activityState',{id,state:'dismiss'})
  }
  return <>
    <div className="app-shell">
      <Sidebar page={page} go={go} open={mobileNavOpen} closeMobile={closeNavigation}/>
      <div className="app-content">
        <Topbar page={page} go={go} settings={settings} toggleDark={() => setSettings(prev=>({...prev,dark:!prev.dark}))}
          changeAppTheme={appTheme=>setSettings(prev=>({...prev,appTheme}))} fullscreen={fullscreen} toggleFull={toggleFull}
          help={() => setModal('help')} mobileNavOpen={mobileNavOpen} toggleNav={toggleNavigation}/>
        <motion.main className={'page ' + page} key={page} initial={{opacity:.35,y:5}} animate={{opacity:1,y:0}} transition={{duration:.2}}>
          {page === 'home' && <>
            <Dashboard choose={folder => {actionRef.current = undefined; void choose(folder)}} showLink={() => { setUrl(''); setModal('url') }} selectTool={openTool} showAll={() => setModal('tools')}
              settings={settings} radial={radial} customize={customize} formats={() => setModal('formats')} drag={drag && !session}/>
            <HistoryList {...historyProps}/>
          </>}
          {page === 'history' && <HistoryList full {...historyProps}/>}
          {page === 'presets' && <Presets items={presets} change={setPresets} apply={preset => setSession({tool:preset.tool||'convert',files:[],preset})} notify={notify}/>}
          {page === 'settings' && <Preferences value={settings} change={setSettings} notify={notify} customize={customize} help={() => setModal('help')}/>}
          {page === 'watch' && <WatchPage notify={notify} watch={watch}/>}
          {page === 'shortcuts' && <Shortcuts settings={settings} change={setSettings} notify={notify}/>}
          {page === 'wheel' && <WheelProfiles settings={settings} change={setSettings} notify={notify}/>}
          {page === 'fields' && <FormatFields items={formatCategories} change={setFormatCategories} notify={notify}/>}
          {page === 'theme' && <ThemePage settings={settings} change={setSettings} customize={customize}/>}
          {page === 'engines' && <Engines notify={notify}/>}
          {page === 'about' && <About/>}
        </motion.main>
        <Footer support={() => setModal('support')} busy={!!busy} history={() => go('history')}/>
      </div>
    </div>
    {session && <Queue key={session.tool} session={session} choose={() => choose()} mergeImages={files=>setSession({tool:'merge',files})}
      settings={settings} presets={presets} close={closeSession} finished={finished} notify={notify} publishProgress={publishProgress} drag={drag}/>}
    {modal === 'tools' && <ToolsModal close={close} onSelect={openTool}/>}
    {modal === 'formats' && <FormatsModal close={close} categories={formatCategories}/>}
    {(modal === 'help' || modal === 'support') && <Help support={modal === 'support'} radial={radial} close={close} shortcut={settings.shortcut}/>}
    {updateTag && !modal && !wheel && !session && <Modal title="يتوفر تحديث جديد" icon={<Download size={20}/>} onClose={() => setUpdateTag('')} footer={<>
      <button className="primary" onClick={openUpdatePage}><Download size={17}/>فتح صفحة الإصدار</button>
      <button className="secondary" onClick={() => setUpdateTag('')}>لاحقًا</button>
    </>}>
      <p>يتوفر الإصدار <bdi dir="ltr" className="latin">{updateTag}</bdi> من ALG-CONVERT. سيفتح التطبيق صفحة GitHub الرسمية؛ لن يُنزّل البرنامج أو يثبّته تلقائيًا.</p>
    </Modal>}
    {modal === 'url' && <LinkInput initial={url} close={close} accept={file => accept([file])}/>}
    {modal === 'wheel' && <WheelEditor rank={rank} settings={settings} presets={presets} close={closeEditor} save={next => {
      setSettings(prev => ({...prev,wheel:next})); closeEditor(); notify('تم حفظ إعدادات الدائرة.')
    }}/>}
    {wheel && modal !== 'wheel' && <Radial rank={rank} wheel={wheel} presets={presets} settings={settings} close={close} customize={customize} toggle={() => setWheel(prev => prev && {...prev,more:!prev.more})} choose={selectWheel}/>}
    <ProgressToast notice={progressNotice} dismiss={dismissProgress}/>
    <AnimatePresence>{toast && <motion.div key={toast} role="status" className="toast" initial={{y:15,opacity:0}} animate={{y:0,opacity:1}} exit={{y:10,opacity:0}}><Info size={18}/>{toast}{undoToast?.undoToken && <button className="text-link" onClick={()=>void undoRecord(undoToast)}><Undo2 size={16}/>تراجع</button>}<IconButton label="إخفاء الإشعار" onClick={() => setToast('')}><X size={16}/></IconButton></motion.div>}</AnimatePresence>
    <SplashScreen visible={splash} onSkip={() => setSplash(false)}/>
    <input type="file" ref={input} multiple hidden aria-label="الملفات" onChange={e => { accept(Array.from(e.target.files || [])); e.target.value = '' }}/>
    <input type="file" ref={directory} multiple hidden aria-label="المجلد" {...{webkitdirectory:''}} onChange={e => {accept(Array.from(e.target.files || [])); e.target.value = ''}}/>
  </>
}