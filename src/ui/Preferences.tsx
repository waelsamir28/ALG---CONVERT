import { useEffect, useState } from 'react'
import { ArrowLeft, Check, ChevronLeft, Download, FileCog, FolderOpen, Layers, Loader2, Moon, Pencil, Pin, PinOff, Plus, RotateCcw, Sun, Trash2 } from 'lucide-react'
import { defaults, message, standard, uid, type Preset, type Settings } from '../lib/model'
import { audioTargets, imageTargets, outputChoices, videoTargets } from '../lib/formats'
import { desktop, rpc, send } from '../lib/native'
import { latestRelease } from '../lib/update'
import { db } from '../lib/storage'
import { Checkbox, Empty, IconButton, Modal, Select, Switch } from './Common'
import { FileGlyph, RingIcon } from './Icons'
import { OptionsForm } from './Options'
import { ThemeMark } from './WheelFace'
import { themes, shapes } from '../lib/wheel'

type Notify = (text: string) => void
export function Presets({items, change, apply, notify}: {items: Preset[]; change: (items: Preset[]) => void; apply: (p: Preset) => void; notify: Notify}) {
  const [draft, setDraft] = useState<Preset>()
  const [remove, setRemove] = useState<Preset>()
  const create = () => setDraft({title:'', target:'jpg', pinned:false, options: {quality: 80}, id:''})
  function save(p: Preset) {
    p = {...p, title: p.title.trim()}
    if (!p.title) return notify('أدخل اسم القالب.')
    if (items.some(row => row.id !== p.id && row.title === p.title)) return notify('اختر اسمًا مختلفًا لهذا القالب.')
    if (p.pinned && items.filter(i => i.id !== p.id && i.pinned).length >= 3) return notify('يمكن تثبيت ثلاثة قوالب. ألغِ تثبيت أحدها أولًا.')
    change(p.id ? items.map(row => row.id === p.id ? p : row) : [{...p, id: uid()}, ...items])
    setDraft(undefined)
  }
  return <section>
    <div className="section-heading"><h1>القوالب الجاهزة</h1><button className="primary" onClick={create}><Plus size={19}/>قالب جديد</button></div>
    <p className="muted section-note">احفظ إعدادات التحويل المتكررة وثبّت قوالبك المفضلة في القائمة الدائرية.</p>
    <div className="preset-grid">
      {items.map(p => <article className="surface preset-card" key={p.id}>
        <div className="flex items-center gap-3"><FileGlyph ext={p.target} size={44}/><div className="min-w-0"><h3 className="truncate">{p.title}</h3>
          <div className="preset-desc"><bdi className="latin">{p.target.toUpperCase()}</bdi>
            {p.options.quality && [...imageTargets, ...videoTargets, ...audioTargets].includes(p.target) && <span>جودة {p.options.quality}%</span>}
            {!!p.options.width && <bdi dir="ltr">{p.options.width}px</bdi>}
          </div></div>
          <IconButton className="ms-auto" label={p.pinned ? 'إلغاء التثبيت' : 'تثبيت في القائمة الدائرية'} active={p.pinned} onClick={() => save({...p, pinned: !p.pinned})}>
            {p.pinned ? <PinOff size={18}/> : <Pin size={18}/>}</IconButton>
        </div>
        <div className="preset-bottom"><button className="text-link" onClick={() => apply(p)}>استخدام القالب<ArrowLeft size={16}/></button>
          <IconButton className="ms-auto" label="تعديل القالب" onClick={() => setDraft(p)}><Pencil size={16}/></IconButton>
          <IconButton className="danger" label="حذف القالب" onClick={() => setRemove(p)}><Trash2 size={16}/></IconButton></div>
      </article>)}
    </div>
    {!items.length && <Empty icon={<Layers/>} title="لم تُنشئ أي قالب بعد"><button className="text-link" onClick={create}>إنشاء قالب</button></Empty>}
    {draft && <Modal title={draft.id ? 'تعديل القالب' : 'قالب جديد'} icon={<FileCog size={22}/>} onClose={() => setDraft(undefined)} footer={<>
      <button className="primary" onClick={() => save(draft)}><Check size={18}/>حفظ القالب</button>
      <button className="secondary" onClick={() => setDraft(undefined)}>إلغاء</button></>}>
      <div className="options-grid">
        <label className="field">اسم القالب<input value={draft.title} maxLength={48} placeholder="مثال: صور الويب" onChange={e => setDraft({...draft, title: e.target.value})}/></label>
        <label className="field">تحويل إلى<Select label="تحويل إلى" options={outputChoices} value={draft.target} onChange={target => setDraft({...draft, target, options: {}})}/></label>
      </div>
      <OptionsForm preset value={{...standard, ...draft.options}} change={options => setDraft({...draft,options})} tool="convert" types={[]} target={draft.target}/>
      <div className="mt-5"><Checkbox checked={draft.pinned} onChange={pinned => setDraft({...draft,pinned})}>تثبيت في القائمة الدائرية</Checkbox></div>
    </Modal>}
    {remove && <Modal title="حذف القالب؟" small onClose={() => setRemove(undefined)} footer={<>
      <button className="primary danger-bg" onClick={() => {change(items.filter(item => item.id !== remove.id)); setRemove(undefined)}}>حذف</button>
      <button className="secondary" onClick={() => setRemove(undefined)}>إلغاء</button></>}><p>سيُحذف قالب «{remove.title}» من جهازك.</p></Modal>}
  </section>
}

function SettingRow({title, info, children}: {title: string; info?: string; children: React.ReactNode}) {
  return <div className="setting-row"><div><h3>{title}</h3>{info && <p>{info}</p>}</div>{children}</div>
}
function LocalEngines({notify}: {notify: Notify}) {
  const [status, setStatus] = useState<Record<string, boolean>>({})
  const [busy, setBusy] = useState('')
  useEffect(() => {rpc<Record<string,boolean>>('engineStatus').then(setStatus).catch(e => notify(message(e)))}, [notify])
  async function prepare(engine: string) {
    setBusy(engine)
    try {
      setStatus(await rpc('prepare',{engine})); notify('المحرك جاهز للعمل دون اتصال.')
    } catch (e) { notify(message(e, 'تعذّر تنزيل المحرك. تحقق من الاتصال بالإنترنت.')) }
    finally { setBusy('') }
  }
  return <div>
    <h2>المحركات الإضافية</h2>
    <div className="surface settings-list">
      {[['office','LibreOffice','لصيغ Office القديمة وللحفاظ على تنسيق المستندات.'],['ffmpeg','FFmpeg','لترميز الوسائط الكبيرة وضبط الحجم المستهدف وتشغيل Whisper.'],['whisper','Whisper · tiny · نحو 75 MB','تفريغ عربي وإنجليزي محليًا؛ يجهّز FFmpeg أولًا عند الحاجة.']].map(([id, title, info]) =>
        <SettingRow key={id} title={title} info={info}>
          {status[id] ? <span className="success"><Check size={16}/>جاهز</span> : <button className="secondary" disabled={!!busy} onClick={() => prepare(id)}>
            {busy === id ? <Loader2 className="animate-spin" size={15}/> : <Download size={16}/>}تجهيز</button>}
        </SettingRow>)}
    </div>
    <p className="note mt-3">يمكن تنزيل هذه المحركات مرة واحدة قبل العمل دون اتصال، أو عند الحاجة إليها. لن تُرفع أي ملفات.</p>
  </div>
}
function UpdateSettings({value,change}: {value:Settings; change:(settings:Settings)=>void}) {
  const [checking,setChecking]=useState(false)
  const [status,setStatus]=useState('')
  async function check(signal?:AbortSignal) {
    setChecking(true)
    try {
      const release=await latestRelease(signal)
      if(signal?.aborted)return
      setStatus(!release?'لا يوجد إصدار منشور حتى الآن.':release.newer?`يتوفر الإصدار ${release.tag}. تنزيله يدويًا من صفحة الإصدارات.`:'هذا الإصدار هو الأحدث المنشور.')
    } catch(error) {if(!signal?.aborted)setStatus(message(error))}
    finally {if(!signal?.aborted)setChecking(false)}
  }
  useEffect(()=>{
    if(!value.autoUpdate)return
    const controller=new AbortController();void check(controller.signal)
    return ()=>controller.abort()
  },[value.autoUpdate])
  function releases() {
    const url='https://github.com/waelsamir28/ALG---CONVERT/releases'
    if(desktop)send('openReleases')
    else window.open(url,'_blank','noopener,noreferrer')
  }
  return <div>
    <h2>التحديثات</h2>
    <div className="surface settings-list">
      <SettingRow title="التحقق عند فتح صفحة الإعدادات" info="يفحص رقم الإصدار فقط؛ لا ينزّل البرنامج ولا يثبّته تلقائيًا.">
        <Switch checked={value.autoUpdate} label="التحقق من الإصدارات الجديدة" onChange={autoUpdate=>change({...value,autoUpdate})}/>
      </SettingRow>
      <div className="setting-row"><span>{status || 'الإصدار الحالي 2.0.0'}</span>
        <div className="flex items-center gap-2">
          <button className="secondary" disabled={checking} onClick={()=>void check()}>{checking?'جارٍ الفحص…':'تحقق الآن'}</button>
          <button className="text-link" onClick={releases}>الإصدارات</button>
        </div>
      </div>
    </div>
  </div>
}

export function Preferences({value: v, change, notify, help, customize}: {value: Settings; change: (s: Settings) => void; notify: Notify; help: () => void; customize: () => void}) {
  const [reset, setReset] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const update = (partial: Partial<Settings>) => change({...v,...partial})
  async function notifications(enabled: boolean) {
    if (enabled && !desktop && 'Notification' in window && Notification.permission === 'default') {
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') notify('يمكنك إظهار إشعارات النظام لاحقًا من إعدادات المتصفح. سيظل التنبيه داخل التطبيق يعمل.')
    }
    update({notifications:enabled})
  }
  async function folder() {
    try {
      if (desktop) {
        const path = await rpc('folder')
        if (path) update({folder:path})
      } else {
        if (!window.showDirectoryPicker) throw new Error('اختيار مجلد الحفظ متاح في Edge وChrome وتطبيق Windows.')
        const dir = await window.showDirectoryPicker({mode:'readwrite'})
        await (await db()).put('location',dir,'save')
        update({folder:dir.name})
      }
    } catch (err) { if ((err as Error).name !== 'AbortError') notify(message(err)) }
  }
  return <section className="settings-page">
    <div className="section-heading"><h1>الإعدادات</h1><button className="secondary" onClick={() => setReset(true)}><RotateCcw size={17}/>استعادة الافتراضي</button></div>
    <div className="settings-panels">
      <div>
        <h2>المظهر والتشغيل</h2>
        <div className="surface settings-list">
          <SettingRow title="مظهر التطبيق"><div className="theme-options">
            <button aria-pressed={!v.dark} onClick={() => update({dark:false})}><Sun size={16}/>نهاري</button>
            <button aria-pressed={v.dark} onClick={() => update({dark:true})}><Moon size={16}/>ليلي</button>
          </div></SettingRow>
          <SettingRow title="القائمة الدائرية" info="تظهر حول المؤشر عند السحب مع الضغط على الاختصار."><Switch checked={v.radial} label="القائمة الدائرية" onChange={radial => update({radial})}/></SettingRow>
          <button className="setting-row wheel-preference" aria-label="تخصيص القائمة الدائرية" onClick={customize}>
            <ThemeMark theme={v.wheel.theme} appearance={v.wheel} size={40}/>
            <span><strong>تخصيص القائمة الدائرية</strong><small>ثيم {themes[v.wheel.theme].name}، {shapes[v.wheel.shape]}، <bdi dir="ltr">{v.wheel.size} px</bdi></small></span>
            <ChevronLeft size={19} className="ms-auto"/>
          </button>
          <SettingRow title="مفتاح الاختصار"><Select latin label="مفتاح الاختصار" disabled={!v.radial} value={v.shortcut} options={{Ctrl:'Ctrl', Alt:'Alt', Shift:'Shift'}} onChange={shortcut => update({shortcut:shortcut as Settings['shortcut']})}/></SettingRow>
          <SettingRow title="التحويلات المتزامنة" info="الحد الأقصى للمهام التي تعمل معًا."><Select label="التحويلات المتزامنة" options={['1','2','3','4','6','8']} value={String(v.concurrency)} onChange={num => update({concurrency: +num})}/></SettingRow>
          <SettingRow title="ضبط الحمل تلقائيًا" info="يخفض التوازي للملفات الكبيرة وفق الذاكرة المتاحة."><Switch checked={v.adaptive} label="ضبط الحمل تلقائيًا" onChange={adaptive => update({adaptive})}/></SettingRow>
          <SettingRow title="ترتيب صيغ الدائرة حسب الاستخدام" info="ترتيب محلي من سجل التحويلات فقط."><Switch checked={v.smartWheel} label="ترتيب الصيغ حسب سجل الاستخدام" onChange={smartWheel => update({smartWheel})}/></SettingRow>
          {desktop && <>
            <SettingRow title="نافذة التقدم العائمة" info="نافذة صغيرة تظهر فوق التطبيقات أثناء التحويل."><Switch checked={v.floating} label="نافذة التقدم العائمة" onChange={floating => update({floating})}/></SettingRow>
            <SettingRow title="الاستمرار في شريط المهام عند الإغلاق"><Switch checked={v.tray} label="العمل في الخلفية" onChange={tray => update({tray})}/></SettingRow>
          </>}
        </div>
      </div>
      <div>
        <h2>الملفات والخصوصية</h2>
        <div className="surface settings-list">
          <SettingRow title="مجلد الحفظ" info={v.folder || (desktop ? 'بجانب الملف الأصلي' : 'التنزيل اليدوي بعد التحويل')}>
            <div className="flex items-center gap-1">{v.folder && <IconButton label="استعادة الموقع الافتراضي" onClick={() => update({folder:''})}><RotateCcw size={16}/></IconButton>}
              <button className="secondary" onClick={folder}><FolderOpen size={16}/>تغيير</button></div>
          </SettingRow>
          <SettingRow title="إزالة البيانات الوصفية" info="إزالة EXIF وموقع التصوير من الصور والوسائط عند التصدير."><Switch checked={v.strip} label="إزالة البيانات الوصفية" onChange={strip => update({strip})}/></SettingRow>
          <SettingRow title="حفظ سجل التحويلات" info={desktop ? 'تذكّر مسارات النتائج محليًا.' : 'حفظ نسخة من النتائج داخل المتصفح على جهازك.'}><Switch checked={v.saveHistory} label="حفظ سجل التحويلات" onChange={saveHistory => update({saveHistory})}/></SettingRow>
          <SettingRow title="إشعار عند اكتمال التحويل" info="إشعار نظام اختياري؛ يتطلب إذن المتصفح عند استخدام الويب."><Switch checked={v.notifications} label="إشعارات اكتمال التحويل" onChange={notifications}/></SettingRow>
          <SettingRow title="صوت عند اكتمال التحويل"><Switch checked={v.sound} label="صوت اكتمال التحويل" onChange={sound => update({sound})}/></SettingRow>
          {!desktop && <SettingRow title="استعادة طابور التحويل" info="حفظ محلي للملفات المعلّقة في تخزين المتصفح (حتى 256 MB)."><Switch checked={v.recover} label="استعادة طابور التحويل" onChange={recover => update({recover})}/></SettingRow>}
          {desktop ? <>
            <SettingRow title="الحفاظ على تاريخ الإنشاء والتعديل"><Switch checked={v.keepDates} label="الحفاظ على التاريخ" onChange={keepDates => update({keepDates})}/></SettingRow>
            <SettingRow title="استبدال الملف الأصلي" info="فقط عند تطابق المسار والاسم والصيغة."><Switch checked={v.overwrite} label="استبدال الملف الأصلي" onChange={overwrite => overwrite ? setConfirm(true) : update({overwrite})}/></SettingRow>
          </> : <SettingRow title="حماية الملفات الأصلية" info="لا يستبدل المتصفح ملفاتك الأصلية. حفظ التواريخ والاستبدال متاحان في تطبيق Windows."><Check size={18} className="success"/></SettingRow>}
        </div>
      </div>
      {desktop && <LocalEngines notify={notify}/>}
      <UpdateSettings value={v} change={change}/>
    </div>
    <div className="mt-6"><button className="text-link" onClick={help}><RingIcon size={17}/>حول ALG-CONVERT والدعم الفني</button></div>
    {(reset || confirm) && <Modal title={reset ? 'استعادة الإعدادات الافتراضية؟' : 'استبدال الملفات الأصلية؟'} small onClose={() => {setReset(false);setConfirm(false)}} footer={<>
      <button className="primary" onClick={() => {if (reset) change(defaults); else update({overwrite:true}); setReset(false); setConfirm(false)}}>تأكيد</button>
      <button className="secondary" onClick={() => {setReset(false);setConfirm(false)}}>إلغاء</button></>}>
      <p>{reset ? 'لن تتأثر القوالب أو المجلدات المراقبة أو سجل التحويلات.' : 'سيحل الناتج محل الأصل عند تطابق المسار. احتفظ بنسخة احتياطية قبل المتابعة.'}</p>
    </Modal>}
  </section>
}