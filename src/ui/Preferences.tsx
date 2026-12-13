import { useState } from 'react'
import { Check, ChevronLeft, FolderOpen, Moon, RotateCcw, Sun } from 'lucide-react'
import { defaults, message, type Settings } from '../lib/model'
import { desktop, rpc, send } from '../lib/native'
import { APP_VERSION, latestRelease } from '../lib/update'
import { db } from '../lib/storage'
import { IconButton, Modal, Select, Switch } from './Common'
import { RingIcon } from './Icons'
import { ThemeMark } from './WheelFace'
import { themes, shapes } from '../lib/wheel'

type Notify = (text: string) => void
export { Presets } from './PresetManager'

function SettingRow({title, info, children}: {title: string; info?: string; children: React.ReactNode}) {
  return <div className="setting-row"><div><h3>{title}</h3>{info && <p>{info}</p>}</div>{children}</div>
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
  function releases() {
    const url='https://github.com/waelsamir28/ALG---CONVERT/releases'
    if(desktop)send('openReleases')
    else window.open(url,'_blank','noopener,noreferrer')
  }
  return <div>
    <h2>التحديثات</h2>
    <div className="surface settings-list">
      <SettingRow title="التحقق عند بدء التشغيل" info="يعرض تنبيهًا ورابط الإصدار الرسمي فقط؛ لا ينزّل البرنامج ولا يثبّته تلقائيًا.">
        <Switch checked={value.autoUpdate} label="التحقق من إصدار أحدث عند بدء التشغيل" onChange={autoUpdate=>change({...value,autoUpdate})}/>
      </SettingRow>
      <div className="setting-row"><span>{status || `الإصدار الحالي ${APP_VERSION}`}</span>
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
          <SettingRow title="حركات القائمة الجانبية" info="فعّل أو أوقف حركة ظهور الشريط وطيّه وانتقال عناصره."><Switch checked={v.sidebarMotion} label="تفعيل حركات القائمة الجانبية" onChange={sidebarMotion=>update({sidebarMotion})}/></SettingRow>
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