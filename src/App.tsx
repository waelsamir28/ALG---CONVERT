import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Info, X } from 'lucide-react'
import { Dashboard, Footer, FormatsModal, Help, ToolsModal, Topbar } from './ui/Dashboard'
import { HistoryList } from './ui/History'
import { Preferences, Presets } from './ui/Preferences'
import { Queue, type Session } from './ui/Queue'
import { LinkInput } from './ui/LinkInput'
import { Radial, openWheel, type RadialAction, type Wheel } from './ui/Radial'
import { WheelEditor } from './ui/WheelEditor'
import { WheelFace } from './ui/WheelFace'
import { useWatch, WatchPage } from './ui/Watch'
import { IconButton } from './ui/Common'
import { defaults, initialPresets, message, restoreSettings, toolDefaults, uid, type SourceFile, type Page, type RecordItem, type Tool } from './lib/model'
import { db, download, useStored } from './lib/storage'
import { extension, newJob } from './lib/formats'
import { droppedFiles, inspectDrag, modifier } from './lib/drop'
import { desktop, listen, registerDrops, rpc, send, syncSettings, type NativeEvent, type NativeFile } from './lib/native'
import { runBatch } from './lib/batch'
import { resultsZip } from './lib/convert'

const examples: RecordItem[] = [
  {id:'guide', input:'دليل الاستخدام.docx', name:'دليل الاستخدام.pdf', from:'docx', to:'pdf', date:0, originalSize:0, bytes: 97149, sample:true},
  {id:'landscape', input:'Mountain-View.png', name:'Mountain-View.jpg', from:'png', to:'jpg', date:0, originalSize:0, bytes: 194220, sample:true},
]

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [settings, setSettings] = useStored('preferences', defaults, restoreSettings)
  const [presets, setPresets] = useStored('presets', initialPresets)
  const [samples, setSamples] = useStored('samples', examples.map(r => r.id))
  const [history, setHistory] = useState<RecordItem[]>([])
  const [modal, setModal] = useState<'tools' | 'formats' | 'support' | 'help' | 'url' | 'wheel'>()
  const [session, setSession] = useState<Session>()
  const [wheel, setWheel] = useState<Wheel>()
  const [url, setUrl] = useState('')
  const [drag, setDrag] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [busy, setBusy] = useState(0)
  const [activity, setActivity] = useState<Record<string,number>>({})
  const [toast, setToast] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const directory = useRef<HTMLInputElement>(null)
  const actionRef = useRef<RadialAction | undefined>(undefined)
  const timer = useRef(0)
  const notify = useCallback((text: string) => {
    setToast(text); clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 4300)
  }, [])
  const close = () => { setModal(undefined); setWheel(undefined); actionRef.current = undefined }
  function go(key: Page) {
    close(); setPage(key); window.scrollTo({top:0})
  }
  const finished = useCallback((items: RecordItem[]) => {
    if (!settings.saveHistory || !items.length) return
    setSamples([])
    setHistory(prev => [...items, ...prev].sort((a,b) => b.date-a.date))
    db().then(async conn => {
      const tx = conn.transaction('history','readwrite')
      await Promise.all(items.map(item => tx.store.put(item)))
      await tx.done
    }).catch(() => notify('تم التحويل لكن تعذّر حفظ السجل. نزّل النتائج قبل إغلاق الصفحة.'))
  }, [settings.saveHistory, setSamples, notify])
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
    document.documentElement.dataset.theme = settings.dark ? 'dark' : 'light'
    syncSettings(settings, presets)
  }, [settings, presets])
  async function toggleFull() {
    try {
      if (desktop) {setFullscreen(await rpc<boolean>('fullscreen'));return}
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {notify('تعذّر ملء الشاشة هنا. استخدم F11 أو افتح التطبيق في نافذة مستقلة.')}
  }
  const removeHistory = async (id?: string) => {
    setSamples(prev => prev.filter(item => id && item !== id))
    setHistory(prev => prev.filter(item => id && item.id !== id))
    try {
      const conn = await db()
      if (id) await conn.delete('history', id); else await conn.clear('history')
    } catch {notify('تعذّر تحديث السجل المحفوظ.')}
  }
  const openTool = (tool: Tool) => { close(); setSession({tool, files:[]}) }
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
    let last = -1, total = 0
    try {
      const result = await runBatch(jobs,tool,{...toolDefaults(tool,settings.strip), ...preset?.options},settings,(ids, patch) => {
        if (patch.error) error = patch.error
        if (patch.progress === undefined || (native?.batch && !native.radial)) return
        const value = patch.status === 'error' ? 100 : patch.progress
        for (const id of ids) {
          total += value - (progress.get(id) || 0)
          progress.set(id,value)
        }
        const percent = Math.round(total/progress.size)
        if (percent === last) return
        last = percent
        if (native?.radial) send('wheelProgress', {batch,percent})
        else setActivity(prev => ({...prev, [batch]:percent}))
      },undefined, native?.watch)
      if (result.length) {
        finished(result)
        if (!settings.folder && !result[0].path) {
          if (result.length === 1) download(result[0].blob!,result[0].name)
          else download(await resultsZip(result), 'ALG-Convert.zip')
        }
      }
      notify(error || 'اكتمل التحويل وحُفظت النتائج.')
    } catch (err) { error = message(err); notify(error) }
    finally {
      if (native?.batch) send('completed', {batch:native.batch, error})
      else setActivity(prev => {const next = {...prev}; delete next[batch]; return next})
      setBusy(b => b-1)
    }
  }
  function accept(files: SourceFile[], action = actionRef.current, native?: NativeEvent) {
    close()
    if (!files.length) return
    if (action && (action.tool !== 'convert' || action.target || action.preset)) {void instant(files, action, native); return}
    setToast('')
    setSession(prev => prev ? {...prev, files:prev.files.concat(files)} : {tool:'convert',files})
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
        setWheel(openWheel(e.clientX,e.clientY,inspectDrag(data),undefined,true)); setDrag(false)
      } else if (!wheel) setDrag(true)
    }
    const leave = (e: DragEvent) => {
      if (e.relatedTarget || e.clientX > 0 && e.clientX < innerWidth && e.clientY > 0 && e.clientY < innerHeight) return
      setDrag(false); if (wheel?.drag) setWheel(undefined)
    }
    const drop = async (e: DragEvent) => {
      e.preventDefault(); setDrag(false)
      const data = e.dataTransfer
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
          setWheel(openWheel(e.clientX,e.clientY,files.map(f => extension(f.name)),files));return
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
    }
    window.addEventListener('dragover',over); window.addEventListener('dragleave',leave); window.addEventListener('drop',drop)
    window.addEventListener('paste', paste); window.addEventListener('keydown',key)
    return () => {
      window.removeEventListener('dragover',over); window.removeEventListener('dragleave',leave); window.removeEventListener('drop',drop)
      window.removeEventListener('paste',paste); window.removeEventListener('keydown',key)
    }
  })
  const historyProps = {items:history.length ? history : examples.filter(s => samples.includes(s.id)), more: () => go('history'), remove: removeHistory, start: () => choose()}
  const working = Object.values(activity)
  return <>
    <Topbar page={page} go={go} settings={settings} toggleDark={() => setSettings({...settings,dark: !settings.dark})} fullscreen={fullscreen} toggleFull={toggleFull} help={() => setModal('help')}/>
    <motion.main className={'page ' + page} key={page} initial={{opacity:.35,y:5}} animate={{opacity:1,y:0}} transition={{duration:.2}}>
      {page === 'home' && <>
        <Dashboard choose={folder => {actionRef.current = undefined; void choose(folder)}} showLink={() => { setUrl(''); setModal('url') }} selectTool={openTool} showAll={() => setModal('tools')}
          settings={settings} radial={radial} customize={customize} formats={() => setModal('formats')} drag={drag && !session}/>
        <HistoryList {...historyProps}/>
      </>}
      {page === 'history' && <HistoryList full {...historyProps}/>}
      {page === 'presets' && <Presets items={presets} change={setPresets} apply={preset => setSession({tool:'convert',files:[],preset})} notify={notify}/>}
      {page === 'settings' && <Preferences value={settings} change={setSettings} notify={notify} customize={customize} help={() => setModal('help')}/>}
      {page === 'watch' && <WatchPage notify={notify} watch={watch}/>}
    </motion.main>
    <Footer support={() => setModal('support')} busy={!!busy} history={() => go('history')}/>
    {session && <Queue session={session} choose={() => choose()} settings={settings} presets={presets} close={() => setSession(undefined)} finished={finished} notify={notify} drag={drag}/>}
    {modal === 'tools' && <ToolsModal close={close} onSelect={openTool}/>}
    {modal === 'formats' && <FormatsModal close={close}/>}
    {(modal === 'help' || modal === 'support') && <Help support={modal === 'support'} radial={radial} close={close} shortcut={settings.shortcut}/>}
    {modal === 'url' && <LinkInput initial={url} close={close} accept={file => accept([file])}/>}
    {modal === 'wheel' && <WheelEditor settings={settings} presets={presets} close={closeEditor} save={next => {
      setSettings(prev => ({...prev,wheel:next})); closeEditor(); notify('تم حفظ إعدادات الدائرة.')
    }}/>}
    {wheel && modal !== 'wheel' && <Radial wheel={wheel} presets={presets} settings={settings} close={close} customize={customize} toggle={() => setWheel(prev => prev && {...prev,more:!prev.more})} choose={selectWheel}/>}
    <AnimatePresence>{working.length > 0 && <motion.div className="wheel-status" initial={false} exit={{opacity:0}} transition={{duration:.3}}>
      <WheelFace appearance={settings.wheel} dark={settings.dark} compact progress={Math.round(working.reduce((a,b) => a+b,0)/working.length)}/>
    </motion.div>}</AnimatePresence>
    <AnimatePresence>{toast && <motion.div key={toast} role="status" className="toast" initial={{y:15,opacity:0}} animate={{y:0,opacity:1}} exit={{y:10,opacity:0}}><Info size={18}/>{toast}<IconButton label="إخفاء الإشعار" onClick={() => setToast('')}><X size={16}/></IconButton></motion.div>}</AnimatePresence>
    <input type="file" ref={input} multiple hidden aria-label="الملفات" onChange={e => { accept(Array.from(e.target.files || [])); e.target.value = '' }}/>
    <input type="file" ref={directory} multiple hidden aria-label="المجلد" {...{webkitdirectory:''}} onChange={e => {accept(Array.from(e.target.files || [])); e.target.value = ''}}/>
  </>
}