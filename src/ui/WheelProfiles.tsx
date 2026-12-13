import { ArrowDown, ArrowUp, Check, GripVertical, Layers3, Plus, Trash2 } from 'lucide-react'
import { groupTitles, outputChoices, shortTools } from '../lib/formats'
import { tools, uid, type Settings, type WheelProfile } from '../lib/model'
import { Checkbox, Empty, IconButton, Select, Switch } from './Common'

type Notify=(message:string)=>void
const groups=Object.entries(groupTitles)
function move<T>(items:T[],from:number,to:number){const next=[...items];next.splice(to,0,next.splice(from,1)[0]);return next}

export function WheelProfiles({settings,change,notify}:{settings:Settings;change:(value:Settings)=>void;notify:Notify}){
  const profiles=settings.wheelProfiles
  function update(id:string,patch:Partial<WheelProfile>){change({...settings,wheelProfiles:profiles.map(profile=>profile.id===id?{...profile,...patch}:profile)})}
  function add(){
    if(profiles.length>=12)return notify('الحد الأقصى 12 ملفًا للقائمة الدائرية.')
    change({...settings,wheelProfiles:[...profiles,{id:uid(),name:'مجموعة جديدة',groups:[],formatOrder:[],actions:[...shortTools],enabled:true}]})
  }
  function reorderProfile(index:number,to:number){
    if(to<0||to>=profiles.length)return
    change({...settings,wheelProfiles:move(profiles,index,to)})
  }
  function remove(profile:WheelProfile){
    if(profiles.length<=1)return notify('اترك ملفًا واحدًا على الأقل حتى تظل الدائرة قابلة للاستخدام.')
    change({...settings,wheelProfiles:profiles.filter(item=>item.id!==profile.id)})
  }
  return <section className="wheel-profiles-page">
    <div className="section-heading"><div><h1>مجموعات الدائرة</h1><p className="muted">أنشئ ملفات تعريف بحسب نوع الملف، ورتّب الصيغ والأدوات التي تظهر أولًا.</p></div>
      <button className="primary" onClick={add}><Plus size={18}/>ملف تعريف جديد</button></div>
    <div className="notice-card"><Layers3 size={19}/><span>يُختار أول ملف تعريف مفعّل يطابق أنواع الملفات المسحوبة. ترتيب الملفات الشخصية مهم عند تداخل الفئات، وتبقى التوافقية الفعلية هي التي تحدد ما يظهر.</span></div>
    <div className="profile-list">
      {profiles.map((profile,index)=><article className={'surface wheel-profile-card'+(!profile.enabled?' is-disabled':'')} key={profile.id}>
        <header className="wheel-profile-head">
          <GripVertical size={18} className="muted"/>
          <label className="field profile-name">اسم المجموعة<input aria-label={`اسم مجموعة ${index+1}`} maxLength={40} value={profile.name} onChange={event=>update(profile.id,{name:event.target.value})}/></label>
          <div className="profile-order">
            <IconButton label="تحريك المجموعة لأعلى" disabled={index===0} onClick={()=>reorderProfile(index,index-1)}><ArrowUp size={17}/></IconButton>
            <IconButton label="تحريك المجموعة لأسفل" disabled={index===profiles.length-1} onClick={()=>reorderProfile(index,index+1)}><ArrowDown size={17}/></IconButton>
          </div>
          <span className="profile-enabled"><Switch label={`تفعيل ${profile.name}`} checked={profile.enabled} onChange={enabled=>update(profile.id,{enabled})}/></span>
          <IconButton className="danger" label={`حذف ${profile.name}`} onClick={()=>remove(profile)}><Trash2 size={17}/></IconButton>
        </header>
        <div className="profile-section">
          <h3>فئات الملفات التي يستخدم معها</h3>
          <div className="profile-check-grid">
            {groups.map(([id,title])=><Checkbox key={id} checked={profile.groups.includes(id)} onChange={checked=>update(profile.id,{groups:checked?[...profile.groups,id]:profile.groups.filter(value=>value!==id)})}>{title}</Checkbox>)}
          </div>
        </div>
        <div className="profile-columns">
          <section className="profile-section">
            <div className="profile-section-title"><h3>أولوية صيغ الإخراج</h3><span>{profile.formatOrder.length} صيغة</span></div>
            <p className="muted">الصيغ المتوافقة المدرجة هنا تظهر قبل غيرها. لا تُعرض صيغة لا يقبلها الملف.</p>
            <div className="priority-list">
              {profile.formatOrder.map((format,formatIndex)=><div className="priority-row" key={`${format}-${formatIndex}`}>
                <bdi className="format-label latin" dir="ltr">{format.toUpperCase()}</bdi>
                <div className="priority-actions">
                  <IconButton label={`تحريك ${format.toUpperCase()} لأعلى`} disabled={formatIndex===0} onClick={()=>update(profile.id,{formatOrder:move(profile.formatOrder,formatIndex,formatIndex-1)})}><ArrowUp size={15}/></IconButton>
                  <IconButton label={`تحريك ${format.toUpperCase()} لأسفل`} disabled={formatIndex===profile.formatOrder.length-1} onClick={()=>update(profile.id,{formatOrder:move(profile.formatOrder,formatIndex,formatIndex+1)})}><ArrowDown size={15}/></IconButton>
                  <IconButton className="danger" label={`إزالة ${format.toUpperCase()} من الأولوية`} onClick={()=>update(profile.id,{formatOrder:profile.formatOrder.filter((_,i)=>i!==formatIndex)})}><Trash2 size={15}/></IconButton>
                </div>
              </div>)}
              {!profile.formatOrder.length&&<p className="muted">سيستخدم التطبيق الترتيب الذكي أو ترتيب الصيغ الافتراضي.</p>}
            </div>
            <div className="priority-add"><Select label="إضافة صيغة ذات أولوية" value="" placeholder="اختر صيغة" options={outputChoices.filter(format=>!profile.formatOrder.includes(format))} onChange={format=>update(profile.id,{formatOrder:[...profile.formatOrder,format]})}/></div>
          </section>
          <section className="profile-section">
            <div className="profile-section-title"><h3>أولوية الأدوات السريعة</h3><span>{profile.actions.length} أداة</span></div>
            <p className="muted">رتّب الأدوات التي تظهر في صفحة «أدوات سريعة» عند التبديل من الصيغ.</p>
            <div className="profile-check-grid action-check-grid">
              {shortTools.map(tool=><Checkbox key={tool} checked={profile.actions.includes(tool)} onChange={checked=>update(profile.id,{actions:checked?[...profile.actions,tool]:profile.actions.filter(value=>value!==tool)})}>{tools[tool].title}</Checkbox>)}
            </div>
            <div className="priority-list action-priority-list">
              {profile.actions.map((tool,toolIndex)=><div className="priority-row" key={`${tool}-${toolIndex}`}>
                <span>{toolIndex+1}. {tools[tool].title}</span>
                <div className="priority-actions">
                  <IconButton label={`تحريك ${tools[tool].title} لأعلى`} disabled={toolIndex===0} onClick={()=>update(profile.id,{actions:move(profile.actions,toolIndex,toolIndex-1)})}><ArrowUp size={15}/></IconButton>
                  <IconButton label={`تحريك ${tools[tool].title} لأسفل`} disabled={toolIndex===profile.actions.length-1} onClick={()=>update(profile.id,{actions:move(profile.actions,toolIndex,toolIndex+1)})}><ArrowDown size={15}/></IconButton>
                </div>
              </div>)}
            </div>
          </section>
        </div>
        <footer className="profile-footer"><Check size={15}/>{profile.enabled?'تُستخدم عند تطابق الملفات مع الفئات المحددة':'متوقفة مؤقتًا'}</footer>
      </article>)}
    </div>
    {!profiles.length&&<Empty icon={<Layers3/>} title="لا توجد ملفات تعريف للدائرة"><button className="text-link" onClick={add}>إضافة مجموعة</button></Empty>}
  </section>
}
