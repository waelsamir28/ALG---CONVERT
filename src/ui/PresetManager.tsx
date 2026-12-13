import { useMemo, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, Check, FileCog, Layers, Pencil, Pin, PinOff, Plus, Search, Trash2 } from 'lucide-react'
import { audioTargets, groupTitles, groups, imageTargets, outputChoices, targets, videoTargets } from '../lib/formats'
import { uid, standard, tools, type Preset, type Tool } from '../lib/model'
import { desktop } from '../lib/native'
import { Checkbox, Empty, IconButton, Modal, Select } from './Common'
import { FileGlyph } from './Icons'
import { OptionsForm } from './Options'

type Notify=(message:string)=>void
function moveItem<T>(items:T[],from:number,to:number){const next=[...items];next.splice(to,0,next.splice(from,1)[0]);return next}
const presetCategories:Record<string,string>={general:'عام',images:'الصور',documents:'المستندات',media:'الصوت والفيديو',archive:'أرشيفات أخرى'}
const toolOptions=Object.fromEntries(Object.entries(tools).map(([key,value])=>[key,value.title]))
function sourceLabel(id?:string){return id&&groupTitles[id]?groupTitles[id]:'كل الصيغ'}
function sourceFormats(id?:string){return id?groups[id]||[]:Object.values(groups).flat()}
function targetOptions(preset:Preset){
  if(!preset.inputGroup)return outputChoices
  const supported=[...new Set(sourceFormats(preset.inputGroup).flatMap(ext=>targets(ext,preset.tool||'convert',desktop)))]
  return supported.length?supported:outputChoices
}
function presetName(preset:Preset){return tools[preset.tool||'convert']?.title||'تحويل الملفات'}

export function Presets({items,change,apply,notify}:{items:Preset[];change:(items:Preset[])=>void;apply:(preset:Preset)=>void;notify:Notify}){
  const [draft,setDraft]=useState<Preset>()
  const [remove,setRemove]=useState<Preset>()
  const [query,setQuery]=useState('')
  const [category,setCategory]=useState('all')
  const create=()=>setDraft({id:'',title:'',target:'jpg',pinned:false,category:'images',inputGroup:'image',tool:'convert',description:'',options:{quality:80}})
  function save(preset:Preset){
    const value={...preset,title:preset.title.trim(),description:preset.description?.trim()||''}
    if(!value.title)return notify('أدخل اسم القالب.')
    if(items.some(row=>row.id!==value.id&&row.title.toLocaleLowerCase()===value.title.toLocaleLowerCase()))return notify('اختر اسمًا مختلفًا لهذا القالب.')
    if(value.pinned&&items.filter(item=>item.id!==value.id&&item.pinned).length>=3)return notify('يمكن تثبيت ثلاثة قوالب فقط. ألغِ تثبيت أحدها أولًا.')
    if(value.inputGroup){
      const possible=sourceFormats(value.inputGroup).some(ext=>targets(ext,value.tool||'convert',desktop).includes(value.target))
      if(!possible)return notify('الصيغة الهدف لا تتوافق مع فئة الملفات المختارة.')
    }
    change(value.id?items.map(item=>item.id===value.id?value:item):[{...value,id:uid()},...items])
    setDraft(undefined)
  }
  function togglePin(preset:Preset){save({...preset,pinned:!preset.pinned})}
  function reorder(preset:Preset,to:number){
    const index=items.findIndex(item=>item.id===preset.id)
    if(to<0||to>=items.length)return
    change(moveItem(items,index,to))
  }
  const filtered=useMemo(()=>items.filter(preset=>{
    const text=`${preset.title} ${preset.description||''} ${preset.target} ${presetName(preset)} ${sourceLabel(preset.inputGroup)}`.toLowerCase()
    return (category==='all'||(preset.category||'general')===category)&&text.includes(query.trim().toLowerCase())
  }),[items,category,query])
  return <section className="presets-page">
    <div className="section-heading"><div><h1>الإعدادات المسبقة</h1><p className="muted">احفظ طريقة التحويل، فئة الملفات، أداة المعالجة وخيارات الجودة المفضلة.</p></div><button className="primary" onClick={create}><Plus size={19}/>إعداد مسبق جديد</button></div>
    <div className="preset-toolbar">
      <label className="search-box"><Search size={18}/><input type="search" value={query} placeholder="ابحث بالاسم أو الصيغة أو الأداة" onChange={event=>setQuery(event.target.value)}/></label>
      <Select label="تصفية الإعدادات المسبقة" value={category} options={{all:'كل المجموعات',...presetCategories}} onChange={setCategory}/>
    </div>
    <div className="preset-grid">
      {filtered.map(preset=>{
        const index=items.findIndex(item=>item.id===preset.id)
        return <article className="surface preset-card" key={preset.id}>
          <div className="preset-card-head"><FileGlyph ext={preset.target} size={43}/><div className="min-w-0"><h3 className="truncate">{preset.title}</h3>
            <div className="preset-desc"><bdi className="latin">{preset.target.toUpperCase()}</bdi><span>{sourceLabel(preset.inputGroup)}</span></div></div>
            <IconButton label={preset.pinned?'إلغاء التثبيت':'تثبيت في القائمة الدائرية'} active={preset.pinned} onClick={()=>togglePin(preset)}>{preset.pinned?<PinOff size={18}/>:<Pin size={18}/>}</IconButton>
          </div>
          <p className="preset-card-description">{preset.description||presetName(preset)}{preset.options.quality&&[...imageTargets,...videoTargets,...audioTargets].includes(preset.target)?` · جودة ${preset.options.quality}%`:''}{preset.options.width?` · ${preset.options.width}px`:''}</p>
          <div className="preset-tags"><span>{presetCategories[preset.category||'general']||'عام'}</span><span>{presetName(preset)}</span></div>
          <div className="preset-bottom">
            <button className="text-link" onClick={()=>apply(preset)}>استخدام الإعداد<ArrowLeft size={16}/></button>
            <div className="preset-order">
              <IconButton label="تحريك الإعداد لأعلى" disabled={index===0} onClick={()=>reorder(preset,index-1)}><ArrowUp size={15}/></IconButton>
              <IconButton label="تحريك الإعداد لأسفل" disabled={index===items.length-1} onClick={()=>reorder(preset,index+1)}><ArrowDown size={15}/></IconButton>
              <IconButton label="تعديل الإعداد" onClick={()=>setDraft({...preset,options:{...preset.options}})}><Pencil size={15}/></IconButton>
              <IconButton className="danger" label="حذف الإعداد" onClick={()=>setRemove(preset)}><Trash2 size={15}/></IconButton>
            </div>
          </div>
        </article>
      })}
    </div>
    {!filtered.length&&<Empty icon={<Layers/>} title={items.length?'لا توجد إعدادات مطابقة':'لم تنشئ إعدادًا مسبقًا بعد'}>
      {items.length?<button className="text-link" onClick={()=>{setCategory('all');setQuery('')}}>مسح البحث والتصفية</button>:<button className="text-link" onClick={create}>إنشاء إعداد مسبق</button>}
    </Empty>}
    {draft&&<PresetEditor value={draft} change={setDraft} save={()=>save(draft)} close={()=>setDraft(undefined)}/>}
    {remove&&<Modal title="حذف الإعداد المسبق؟" small onClose={()=>setRemove(undefined)} footer={<>
      <button className="primary danger-bg" onClick={()=>{change(items.filter(item=>item.id!==remove.id));setRemove(undefined)}}>حذف</button>
      <button className="secondary" onClick={()=>setRemove(undefined)}>إلغاء</button>
    </>}><p>سيُحذف «{remove.title}» من هذا الجهاز فقط.</p></Modal>}
  </section>
}

function PresetEditor({value,change,save,close}:{value:Preset;change:(value:Preset)=>void;save:()=>void;close:()=>void}){
  const update=(partial:Partial<Preset>)=>change({...value,...partial})
  const inputs={'':'كل الصيغ',...groupTitles}
  const outputs=targetOptions(value)
  const validTarget=outputs.includes(value.target)
  const representativeTypes=value.inputGroup?[sourceFormats(value.inputGroup)[0]].filter(Boolean):[]
  const tool=value.tool||'convert'
  return <Modal title={value.id?'تعديل الإعداد المسبق':'إنشاء إعداد مسبق'} icon={<FileCog size={21}/>} onClose={close} footer={<>
    <button className="primary" onClick={save}><Check size={17}/>حفظ الإعداد</button>
    <button className="secondary" onClick={close}>إلغاء</button>
  </>}>
    <div className="options-grid">
      <label className="field">اسم الإعداد<input value={value.title} maxLength={48} placeholder="مثل: صور الموقع · WebP 85%" onChange={event=>update({title:event.target.value})}/></label>
      <label className="field">مجموعة الإعداد<Select label="مجموعة الإعداد" value={value.category||'general'} options={presetCategories} onChange={category=>update({category})}/></label>
      <label className="field">فئة ملفات الإدخال<Select label="فئة ملفات الإدخال" value={value.inputGroup||''} options={inputs} onChange={inputGroup=>{
        const next={...value,inputGroup,options:{...value.options}}
        const choices=targetOptions(next)
        if(!choices.includes(next.target))next.target=choices[0]||'pdf'
        update(next)
      }}/></label>
      <label className="field">أداة المعالجة<Select label="أداة المعالجة" value={tool} options={toolOptions} onChange={tool=>{
        const next={...value,tool:tool as Tool}
        const choices=targetOptions(next)
        if(!choices.includes(next.target))next.target=choices[0]||'pdf'
        update(next)
      }}/></label>
      <label className="field">صيغة الإخراج<Select label="صيغة الإخراج" options={outputs} value={validTarget?value.target:outputs[0]||''} onChange={target=>update({target,options:{}})}/></label>
      <label className="field">الوصف<input value={value.description||''} maxLength={100} placeholder="اختياري · اشرح متى تستخدم هذا الإعداد" onChange={event=>update({description:event.target.value})}/></label>
    </div>
    <OptionsForm preset value={{...standard,...value.options}} change={options=>update({options})} tool={tool} types={representativeTypes} target={validTarget?value.target:outputs[0]||value.target}/>
    <div className="preset-editor-footer"><Checkbox checked={value.pinned} onChange={pinned=>update({pinned})}>تثبيت في القائمة الدائرية (حتى 3)</Checkbox></div>
  </Modal>
}
