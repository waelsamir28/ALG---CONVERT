import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Check, FolderTree, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { normalize } from '../lib/formats'
import { formatOptions, type FormatCategory } from '../lib/format-categories'
import { uid } from '../lib/model'
import { Checkbox, Empty, IconButton, Modal, Switch } from './Common'

type Notify=(message:string)=>void
function move(items:FormatCategory[],from:number,to:number){const next=[...items];next.splice(to,0,next.splice(from,1)[0]);return next}

export function FormatFields({items,change,notify}:{items:FormatCategory[];change:(value:FormatCategory[])=>void;notify:Notify}){
  const [draft,setDraft]=useState<FormatCategory>()
  const [query,setQuery]=useState('')
  const visible=useMemo(()=>items.filter(item=>(item.title+' '+item.formats.join(' ')).toLowerCase().includes(query.trim().toLowerCase())),[items,query])
  function update(id:string,patch:Partial<FormatCategory>){change(items.map(item=>item.id===id?{...item,...patch}:item))}
  function create(){
    if(items.filter(item=>item.custom).length>=20)return notify('يمكنك إنشاء حتى 20 فئة مخصصة.')
    setDraft({id:'custom-'+uid(),title:'فئة جديدة',formats:[],visible:true,custom:true})
  }
  function save(){
    if(!draft)return
    const title=draft.title.trim()
    if(!title)return notify('أدخل اسمًا للفئة.')
    if(items.some(item=>item.id!==draft.id&&item.title.toLocaleLowerCase()===title.toLocaleLowerCase()))return notify('اسم الفئة مستخدم بالفعل.')
    const clean={...draft,title,formats:[...new Set(draft.formats.map(normalize).filter(format=>formatOptions.includes(format)))]}
    change(items.some(item=>item.id===clean.id)?items.map(item=>item.id===clean.id?clean:item):[...items,clean])
    setDraft(undefined)
  }
  function remove(category:FormatCategory){
    if(!category.custom)return notify('الفئات الأساسية لا تُحذف، لكن يمكن إخفاؤها من دليل الصيغ.')
    change(items.filter(item=>item.id!==category.id))
  }
  function reorder(category:FormatCategory,to:number){
    const index=items.findIndex(item=>item.id===category.id)
    if(to<0||to>=items.length)return
    change(move(items,index,to))
  }
  return <section className="format-fields-page">
    <div className="section-heading"><div><h1>فئات الصيغ</h1><p className="muted">نظّم دليل الصيغ الظاهر في التطبيق، وأضف مجموعاتك الخاصة.</p></div>
      <button className="primary" onClick={create}><Plus size={18}/>فئة مخصصة</button></div>
    <div className="notice-card"><FolderTree size={19}/><span>هذا التنظيم يغيّر عرض الصيغ فقط؛ لا يضيف محركًا ولا يوسّع التوافق الفعلي. الصيغ غير المدعومة لن تصبح قابلة للتحويل بمجرد إضافتها إلى فئة.</span></div>
    <label className="search-box format-category-search"><Search size={18}/><input type="search" value={query} placeholder="ابحث عن فئة أو امتداد" onChange={event=>setQuery(event.target.value)}/></label>
    <div className="format-category-list">
      {visible.map(category=>{
        const index=items.findIndex(item=>item.id===category.id)
        return <article className="surface format-category-card" key={category.id}>
          <header>
            <div className="format-category-title"><h2>{category.title}</h2><span>{category.formats.length} صيغة</span>{category.custom&&<b className="category-custom-tag">مخصصة</b>}</div>
            <div className="format-category-actions">
              <IconButton label={`تحريك ${category.title} لأعلى`} disabled={index===0} onClick={()=>reorder(category,index-1)}><ArrowUp size={16}/></IconButton>
              <IconButton label={`تحريك ${category.title} لأسفل`} disabled={index===items.length-1} onClick={()=>reorder(category,index+1)}><ArrowDown size={16}/></IconButton>
              <button className="secondary" onClick={()=>setDraft({...category,formats:[...category.formats]})}><Pencil size={15}/>تعديل</button>
              <IconButton className="danger" label={category.custom?`حذف ${category.title}`:`إخفاء ${category.title}`} onClick={()=>category.custom?remove(category):update(category.id,{visible:false})}>
                {category.custom?<Trash2 size={16}/>:<FolderTree size={16}/>}
              </IconButton>
            </div>
          </header>
          <div className="format-category-footer">
            <p dir="ltr" className="latin format-category-formats">{category.formats.slice(0,28).map(format=>format.toUpperCase()).join(' · ')}{category.formats.length>28?` · +${category.formats.length-28}`:''}</p>
            <span className="category-toggle"><span>{category.visible?'ظاهرة في الدليل':'مخفية من الدليل'}</span><Switch label={`${category.visible?'إخفاء':'إظهار'} ${category.title} في دليل الصيغ`} checked={category.visible} onChange={visible=>update(category.id,{visible})}/></span>
          </div>
        </article>
      })}
    </div>
    {!visible.length&&<Empty icon={<Search/>} title="لا توجد فئات مطابقة"><button className="text-link" onClick={()=>setQuery('')}>مسح البحث</button></Empty>}
    {draft&&<CategoryEditor value={draft} change={setDraft} close={()=>setDraft(undefined)} save={save}/>}
  </section>
}

function CategoryEditor({value,change,close,save}:{value:FormatCategory;change:(value:FormatCategory)=>void;close:()=>void;save:()=>void}){
  const [search,setSearch]=useState('')
  const [formatText,setFormatText]=useState(value.formats.join(', '))
  const suggestions=formatOptions.filter(format=>!value.formats.includes(format)&&(!search||format.includes(search.trim().toLowerCase().replace(/^\./,'')))).slice(0,70)
  return <Modal title={value.custom?'تعديل الفئة المخصصة':'تخصيص الفئة'} onClose={close} footer={<>
    <button className="primary" onClick={save}><Check size={17}/>حفظ الفئة</button>
    <button className="secondary" onClick={close}>إلغاء</button>
  </>}>
    <label className="field">اسم الفئة<input maxLength={42} value={value.title} onChange={event=>change({...value,title:event.target.value})}/></label>
    <label className="field mt-4">امتدادات الملفات<textarea rows={3} value={formatText} placeholder="png, jpg, pdf" onChange={event=>{
      setFormatText(event.target.value)
      const formats=[...new Set(event.target.value.split(/[\s,;]+/).map(item=>normalize(item.replace(/^\./,''))).filter(item=>formatOptions.includes(item)))]
      change({...value,formats})
    }}/></label>
    <p className="note">اكتب الامتدادات مفصولة بفواصل، أو أضف صيغًا من القائمة. لا يقبل التطبيق إلا الصيغ الموجودة في سجل الصيغ.</p>
    <label className="search-box mt-4"><Search size={17}/><input type="search" value={search} placeholder="البحث لإضافة صيغة" onChange={event=>setSearch(event.target.value)}/></label>
    <div className="format-option-grid" aria-label="الصيغ المتاحة">
      {suggestions.map(format=><button key={format} className="format-option" type="button" onClick={()=>{const formats=[...value.formats,format];setFormatText(formats.join(', '));change({...value,formats})}}><Plus size={13}/><bdi className="latin">{format.toUpperCase()}</bdi></button>)}
      {!suggestions.length&&<span className="muted">كل الصيغ المطابقة مضافة بالفعل.</span>}
    </div>
    <div className="mt-4"><Checkbox checked={value.visible} onChange={visible=>change({...value,visible})}>عرض هذه الفئة في دليل الصيغ</Checkbox></div>
  </Modal>
}
