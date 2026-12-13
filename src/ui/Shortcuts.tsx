import { useEffect, useState } from 'react'
import { Keyboard, RotateCcw, ShieldAlert, Sparkles } from 'lucide-react'
import { keyBindingDefaults, type KeyboardAction, type Settings } from '../lib/model'
import { bindingFromEvent } from '../lib/keyboard'
import { IconButton, Select, Switch } from './Common'

type Notify=(message:string)=>void
const shortcutActions:Record<KeyboardAction,{title:string;description:string}>={
  openFiles:{title:'اختيار ملفات',description:'فتح منتقي الملفات لبدء تحويل جديد.'},
  openFolder:{title:'اختيار مجلد',description:'إضافة ملفات مجلد كامل إلى قائمة التحويل.'},
  allTools:{title:'عرض جميع الأدوات',description:'فتح قائمة الأدوات والبحث فيها.'},
  history:{title:'سجل التحويلات',description:'الانتقال مباشرةً إلى نتائجك السابقة.'},
  theme:{title:'تبديل المظهر',description:'التبديل بين الوضعين النهاري والليلي.'},
  radial:{title:'معاينة الدائرة',description:'فتح القائمة الدائرية داخل التطبيق.'},
}
const actions=Object.keys(shortcutActions) as KeyboardAction[]
function pretty(binding:string){return binding.split('+').map(part=>part==='Space'?'مسافة':part).join(' + ')}

export function Shortcuts({settings,change,notify}:{settings:Settings;change:(value:Settings)=>void;notify:Notify}){
  const [recording,setRecording]=useState<KeyboardAction>()
  function capture(action:KeyboardAction,binding:string){
    if(!binding)return
    const conflict=actions.find(other=>other!==action&&settings.keyBindings[other]===binding)
    if(conflict)return notify(`هذا الاختصار مستخدم بالفعل لـ «${shortcutActions[conflict].title}».`)
    change({...settings,keyBindings:{...settings.keyBindings,[action]:binding}})
    setRecording(undefined)
  }
  useEffect(()=>{
    if(!recording)return
    const listen=(event:KeyboardEvent)=>{
      event.preventDefault();event.stopPropagation()
      if(event.key==='Escape'){setRecording(undefined);return}
      const binding=bindingFromEvent(event)
      if(binding)capture(recording,binding)
    }
    window.addEventListener('keydown',listen,true)
    return()=>window.removeEventListener('keydown',listen,true)
  },[recording,settings.keyBindings])
  const update=(partial:Partial<Settings>)=>change({...settings,...partial})
  return <section className="shortcuts-page">
    <div className="section-heading"><div><h1>الاختصارات</h1><p className="muted">خصص مفاتيح لوحة المفاتيح وطريقة إظهار القائمة الدائرية.</p></div>
      <button className="secondary" onClick={()=>{change({...settings,keyBindings:{...keyBindingDefaults}});setRecording(undefined)}}><RotateCcw size={16}/>استعادة الافتراضي</button></div>
    <div className="notice-card"><Keyboard size={19}/><span>تُعالج الاختصارات داخل التطبيق فقط. لا تحفظ الملفات أو ترفعها، وتُتجاهل أثناء الكتابة في حقول الإدخال.</span></div>
    <div className="surface shortcut-list">
      {actions.map(action=><div className="shortcut-row" key={action}>
        <div><h3>{shortcutActions[action].title}</h3><p>{shortcutActions[action].description}</p></div>
        <div className="shortcut-controls">
          <kbd className="shortcut-display latin" dir="ltr">{pretty(settings.keyBindings[action])}</kbd>
          <button className={recording===action?'primary':'secondary'} onClick={()=>setRecording(recording===action?undefined:action)}>
            {recording===action?'اضغط الاختصار…':'تغيير'}</button>
          <IconButton label={`إعادة اختصار ${shortcutActions[action].title}`} onClick={()=>capture(action,keyBindingDefaults[action])}><RotateCcw size={15}/></IconButton>
        </div>
      </div>)}
    </div>
    <div className="settings-panels shortcut-panels">
      <div>
        <h2><Sparkles size={19}/>سحب الملفات والقائمة الدائرية</h2>
        <div className="surface settings-list">
          <div className="setting-row"><div><h3>تفعيل القائمة الدائرية</h3><p>في Windows تظهر قرب المؤشر أثناء سحب ملف من Explorer.</p></div><Switch label="تفعيل القائمة الدائرية" checked={settings.radial} onChange={radial=>update({radial})}/></div>
          <div className="setting-row"><div><h3>مفتاح الضغط المطوّل أثناء السحب</h3><p>استخدم مفتاحًا واحدًا مع سحب الملف من Explorer.</p></div><Select label="مفتاح السحب" disabled={!settings.radial} latin value={settings.shortcut} options={{Ctrl:'Ctrl',Alt:'Alt',Shift:'Shift'}} onChange={shortcut=>update({shortcut:shortcut as Settings['shortcut']})}/></div>
          <div className="setting-row"><div><h3>الترتيب الذكي للصيغ</h3><p>يرتب الخيارات بحسب سجل التحويلات المحفوظ محليًا.</p></div><Switch label="الترتيب الذكي للصيغ" checked={settings.smartWheel} onChange={smartWheel=>update({smartWheel})}/></div>
        </div>
      </div>
      <div className="shortcut-note surface"><ShieldAlert size={21}/><div><h3>حول اختصارات لوحة المفاتيح</h3><p>يتطلب كل اختصار مفتاح تعديل مثل Ctrl أو Alt أو Shift. تجنب المفاتيح المحجوزة للنظام أو المتصفح؛ قد لا تسمح بعض البيئات بالتقاطها.</p></div></div>
    </div>
  </section>
}
