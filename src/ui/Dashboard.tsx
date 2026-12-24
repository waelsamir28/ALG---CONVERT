import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpLeft, Check, ChevronDown, CircleHelp, Clock3, Cpu, FolderOpen, FolderSync, Headset, History, House, Info, Keyboard, Layers, Link, Maximize, Menu, Minimize, Moon, Palette, Plus, Search, Settings2, Settings as SettingsIcon, ShieldCheck, SlidersHorizontal, Sparkles, Sun, UploadCloud, X } from 'lucide-react'
import { motion } from 'framer-motion'
import type { CSSProperties } from 'react'
import { appThemes, type AppThemeId } from '../lib/app-themes'
import { allTools, categories, quickTools, tools, type Page, type Tool, type Settings } from '../lib/model'
import type { FormatCategory } from '../lib/format-categories'
import { Logo, RingIcon, ToolIcon } from './Icons'
import { ThemeMark } from './WheelFace'
import { IconButton, Empty, Modal } from './Common'
import { APP_VERSION } from '../lib/update'

export const pageTitles:Record<Page,string>={
  home:'الرئيسية',presets:'الإعدادات المسبقة',watch:'المجلدات المراقبة',history:'سجل التحويلات',settings:'الإعدادات',
  shortcuts:'الاختصارات',wheel:'مجموعات الدائرة',fields:'فئات الصيغ',theme:'المظهر',engines:'محركات التحويل',about:'حول التطبيق',
}
const navigation=[
  {title:'مساحة العمل',items:[['home',House],['presets',Layers],['watch',FolderSync],['history',History]]},
  {title:'التخصيص',items:[['shortcuts',Keyboard],['wheel',RingIcon],['fields',SlidersHorizontal],['theme',Palette]]},
  {title:'التطبيق',items:[['engines',Cpu],['settings',SettingsIcon],['about',Info]]},
] as const

export function Sidebar({page,go,open,closeMobile}:{page:Page;go:(page:Page)=>void;open:boolean;closeMobile:()=>void}){
  const panel=useRef<HTMLElement>(null)
  const navigate=(key:Page)=>{go(key);closeMobile()}
  useEffect(()=>{
    if(!open)return
    const trigger=document.querySelector<HTMLButtonElement>('.mobile-menu')
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')closeMobile()}
    panel.current?.querySelector<HTMLElement>('.sidebar-nav button')?.focus({preventScroll:true})
    window.addEventListener('keydown',escape)
    return()=>{window.removeEventListener('keydown',escape);trigger?.focus({preventScroll:true})}
  },[open,closeMobile])
  return <>
    {open&&<button className="sidebar-scrim" aria-label="إغلاق قائمة التنقل" onClick={closeMobile}/>}
    <aside ref={panel} id="main-navigation-drawer" className={'app-sidebar'+(open?' sidebar-open':'')} aria-label="القائمة الرئيسية" aria-hidden={!open} inert={!open}>
      <div className="sidebar-brand"><button aria-label="ALG-CONVERT الرئيسية" onClick={()=>navigate('home')}><Logo/></button><button className="drawer-close" aria-label="إغلاق القائمة" onClick={closeMobile}><X size={19}/></button></div>
      <nav className="sidebar-nav" aria-label="التنقل الرئيسي">
        {navigation.map(section=><div className="sidebar-group" key={section.title}>
          <h2>{section.title}</h2>
          {section.items.map(([key,Icon])=><button key={key} title={pageTitles[key]} aria-label={pageTitles[key]} aria-current={page===key?'page':undefined} onClick={()=>navigate(key)}>
            <Icon size={19}/><span>{pageTitles[key]}</span><i/>
          </button>)}
        </div>)}
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-social"><button onClick={()=>window.open('https://github.com/sponsors','_blank','noopener,noreferrer')}><Sparkles size={15}/>دعم المشروع</button></div>
        <span className="sidebar-version latin" dir="ltr">ALG-CONVERT · v{APP_VERSION}</span>
      </div>
    </aside>
  </>
}

function MagicThemePicker({selected,onChange}:{selected:AppThemeId;onChange:(theme:AppThemeId)=>void}){
  const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!open)return
    const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false)}
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false)}
    window.addEventListener('pointerdown',outside);window.addEventListener('keydown',escape)
    return()=>{window.removeEventListener('pointerdown',outside);window.removeEventListener('keydown',escape)}
  },[open])
  return <div className="magic-theme-picker" ref={root}>
    <button className="magic-theme-trigger" aria-label="الثيمات السحرية" title="تغيير ثيم البرنامج" aria-expanded={open} onClick={()=>setOpen(value=>!value)}><Sparkles size={20}/></button>
    {open&&<motion.div className="magic-theme-menu" role="dialog" aria-label="ثيمات البرنامج" initial={{opacity:0,y:-7,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-5}}>
      <header><b>اختَر ثيم البرنامج</b><span>6 ثيمات</span></header>
      <div className="magic-theme-list">{appThemes.map(theme=><button key={theme.id} className="magic-theme-option" aria-label={theme.name} aria-pressed={selected===theme.id}
        style={{'--swatch':theme.color} as CSSProperties} onClick={()=>{onChange(theme.id);setOpen(false)}}>
        <i/><span>{theme.name}</span>{selected===theme.id&&<Check size={16}/>}</button>)}</div>
      <small>يتناسق كل ثيم مع الوضع النهاري والليلي</small>
    </motion.div>}
  </div>
}

export function Topbar({page,go,settings,toggleDark,changeAppTheme,fullscreen,toggleFull,help,mobileNavOpen,toggleNav}:{
  page:Page;go:(page:Page)=>void;settings:Settings;toggleDark:()=>void;changeAppTheme:(theme:AppThemeId)=>void;fullscreen:boolean;toggleFull:()=>void;help:()=>void;mobileNavOpen:boolean;toggleNav:()=>void
}){
  return <header className="topbar"><div className="topbar-inner">
    <button type="button" className="mobile-menu icon-btn" aria-label={mobileNavOpen?'إغلاق قائمة التنقل':'فتح قائمة التنقل'} aria-controls="main-navigation-drawer" aria-expanded={mobileNavOpen} onClick={toggleNav}>{mobileNavOpen?<X size={21}/>:<Menu size={21}/>}</button>
    <div className="topbar-brand-block"><button className="topbar-brand" aria-label="ALG-CONVERT الرئيسية" onClick={()=>go('home')}><Logo/></button><span className="topbar-caption">محول ملفات محلي وآمن</span></div>
    <div className="topbar-page-heading"><span>مساحة العمل</span><h1 className="topbar-title">{pageTitles[page]}</h1></div>
    <div className="window-actions">
      <MagicThemePicker selected={settings.appTheme} onChange={changeAppTheme}/>
      <IconButton label={settings.dark?'الوضع النهاري':'الوضع الليلي'} onClick={toggleDark}>{settings.dark?<Sun size={21}/>:<Moon size={21}/>}</IconButton>
      <IconButton label={fullscreen?'الخروج من ملء الشاشة':'ملء الشاشة'} onClick={toggleFull}>{fullscreen?<Minimize size={20}/>:<Maximize size={20}/>}</IconButton>
      <i className="divider"/><IconButton label="المساعدة" onClick={help}><CircleHelp size={22}/></IconButton>
    </div>
  </div></header>
}

export function Footer({support, busy, history}: {support: () => void; busy: boolean; history: () => void}) {
  return <footer className="statusbar"><div className="topbar-inner">
    <div className="flex items-center gap-2 privacy"><ShieldCheck size={18}/>جميع الملفات تُعالج محليًا على جهازك</div>
    {busy && <button className="text-link working-link" onClick={history}><Clock3 size={16}/>جارٍ التحويل</button>}
    <div className="flex items-center gap-4"><button className="support-link" onClick={support}><Headset size={17}/>الدعم الفني</button>
      <i className="divider"/><span className="version latin" dir="ltr">v{APP_VERSION}</span></div>
  </div></footer>
}

const homeToolList = allTools.filter(t => t !== 'convert')

export function Dashboard({ choose, showLink, selectTool, showAll, settings, radial, customize, formats, drag }: {
  choose: (folder?: boolean) => void; showLink: () => void; selectTool: (tool: Tool) => void; showAll: () => void
  settings: Settings; radial: () => void; customize: () => void; formats: () => void; drag: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const [activeCategory, setActiveCategory] = useState<'all' | keyof typeof categories>('all')
  const [query, setQuery] = useState('')
  const picker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function close(e: Event) { if (!picker.current?.contains(e.target as Node)) setExpanded(false) }
    function esc(e: KeyboardEvent) { if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc) }
  }, [])

  const normalizedQuery = query.toLowerCase().trim()
  const filteredTools = homeToolList.filter(t => {
    const matchesCat = activeCategory === 'all' || tools[t].category === activeCategory
    if (!matchesCat) return false
    if (!normalizedQuery) return true
    return (tools[t].title + ' ' + tools[t].description + ' ' + t).toLowerCase().includes(normalizedQuery)
  })

  return <>
    <section className={'dropzone hero-banner-zone' + (drag ? ' is-dragging' : '')} aria-label="منطقة سحب وإفلات الملفات"
      onClick={e => { if (!(e.target as Element).closest('button, .picker-pop')) choose() }}>
      <img className="hero-banner-png" src="./art/home-banner.png" alt="" aria-hidden="true"/>
      <div className="hero-banner-scrim" aria-hidden="true"/>
      <svg className="drop-stroke" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="1" y="1" width="100%" height="100%" rx="26"/></svg>

      <div className="hero-banner-content">
        <div className="dropzone-copy">
          <div className="dropzone-kicker"><ShieldCheck size={15}/>ALG-CONVERT · تحويل محلي وآمن 100%</div>
          <h1>{drag ? 'أفلت الملفات الآن للتحويل' : 'حوّل جميع ملفاتك بسرعة وأمان'}</h1>
          <p>اسحب وأفلت ملفاتك هنا أو اختر من جهازك لتحويل أكثر من <button className="formats-link" onClick={formats}>250 صيغة</button> للصور والفيديو والصوت والمستندات والبيانات والنماذج ثلاثية الأبعاد — بدون رفع للإنترنت.</p>
        </div>

        <div className="dropzone-actions hero-actions">
          <div ref={picker} className="file-picker">
            <button className="choose-btn" onClick={() => { setExpanded(false); choose() }}><Plus size={20} strokeWidth={2.4}/>اختيار الملفات</button>
            <button className="choose-menu" onClick={() => setExpanded(value=>!value)} title="خيارات إضافة الملفات" aria-label="خيارات إضافة الملفات" aria-expanded={expanded}><ChevronDown size={18}/></button>
            {expanded && <motion.div className="picker-pop" initial={{opacity: 0, y: -6}} animate={{opacity: 1, y: 0}} transition={{duration: .14}}>
              <button onClick={() => { setExpanded(false); choose(true) }}><FolderOpen/>اختيار مجلد</button>
              <button onClick={() => { setExpanded(false); showLink() }}><Link/>إضافة من رابط</button>
            </motion.div>}
          </div>
          <div className="radial-shortcuts hero-radial-actions">
            <button className="hero-ghost-btn" onClick={radial} title="تجربة القائمة الدائرية">
              <RingIcon size={17}/>
              {settings.radial ? <><span className="desktop-tip">القائمة الدائرية</span><kbd>{settings.shortcut}</kbd><span className="phone-tip">تجربة الدائرة</span></> : 'تجربة الدائرة'}
            </button>
            <button className="hero-ghost-btn" onClick={customize} title="تخصيص القائمة الدائرية">
              <ThemeMark size={18} theme={settings.wheel.theme} appearance={settings.wheel}/>
              <span>تخصيص الدائرة والثيمات</span>
            </button>
            <button className="hero-ghost-btn" type="button" onClick={formats}>
              <span>استكشف الصيغ</span>
              <ArrowLeft size={15}/>
            </button>
          </div>
        </div>
      </div>

      <div className="hero-banner-stats" aria-hidden="true">
        <span><strong>+250</strong><small>صيغة مدعومة</small></span>
        <span><strong>{homeToolList.length}</strong><small>أداة تحويل</small></span>
        <span><strong>100%</strong><small>معالجة محلية</small></span>
      </div>
    </section>

    <section className="home-section">
      <div className="section-heading">
        <div>
          <h2>الأكثر استخدامًا</h2>
          <p className="section-sub">وصول سريع لأدوات التحويل اليومية</p>
        </div>
        <button className="text-link" onClick={showAll}>عرض القائمة الكاملة<ArrowLeft size={16}/></button>
      </div>
      <div className="quick-grid">
        {quickTools.map((t, i) => <button key={t} className="quick-tool" onClick={() => selectTool(t)} style={{animationDelay: `${i * 32}ms`}}>
          <ToolIcon tool={t}/><span>{tools[t].title}</span>
        </button>)}
      </div>
    </section>

    <section className="home-section converters-hub">
      <div className="section-heading converters-heading">
        <div>
          <h2>جميع أنواع المحولات والأدوات</h2>
          <p className="section-sub">اختر الفئة أو ابحث عن الأداة المناسبة لملفاتك</p>
        </div>
        <label className="search-box converters-search">
          <Search size={17}/>
          <input type="search" value={query} placeholder="ابحث عن محول (PDF، فيديو، OCR، 3D...)" onChange={e => setQuery(e.target.value)}/>
        </label>
      </div>

      <div className="category-tabs" role="tablist" aria-label="تصفية المحولات حسب الفئة">
        <button type="button" role="tab" aria-selected={activeCategory === 'all'} onClick={() => setActiveCategory('all')}>
          الكل <span>{homeToolList.length}</span>
        </button>
        {(Object.keys(categories) as (keyof typeof categories)[]).map(cat => {
          const count = homeToolList.filter(t => tools[t].category === cat).length
          return <button key={cat} type="button" role="tab" aria-selected={activeCategory === cat} onClick={() => setActiveCategory(cat)}>
            {categories[cat]} <span>{count}</span>
          </button>
        })}
      </div>

      {filteredTools.length > 0 ? (
        <div className="all-converters-grid">
          {filteredTools.map(t => (
            <button key={t} type="button" className="converter-card" onClick={() => selectTool(t)}>
              <div className="converter-card-icon"><ToolIcon tool={t} size={42}/></div>
              <div className="converter-card-body">
                <div className="converter-card-head">
                  <strong>{tools[t].title}</strong>
                  <ArrowUpLeft size={15} className="converter-arrow"/>
                </div>
                <p>{tools[t].description}</p>
                <span className="converter-cat-tag">{categories[tools[t].category]}</span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <Empty icon={<Search/>} title="لا توجد محولات مطابقة للبحث"/>
      )}
    </section>
  </>
}

export function ToolsModal({close, onSelect}: {close: () => void; onSelect: (tool: Tool) => void}) {
  const [query, setQuery] = useState('')
  const entries = allTools.filter(t => t !== 'convert' && (tools[t].title + ' ' + tools[t].description).toLowerCase().includes(query.toLowerCase().trim()))
  return <Modal title="جميع الأدوات" wide onClose={close}>
    <label className="search-box"><Search size={18}/><input type="search" value={query} placeholder="البحث عن أداة" onChange={e => setQuery(e.target.value)}/></label>
    {Object.entries(categories).map(([category, title]) => {
      const subset = entries.filter(t => tools[t].category === category)
      return subset.length > 0 && <section className="tool-section" key={category}><h3>{title}</h3><div>
        {subset.map(tool => <button className="row-tool" key={tool} onClick={() => onSelect(tool)}><ToolIcon tool={tool} size={35}/>{tools[tool].title}</button>)}
      </div></section>
    })}
    {!entries.length && <Empty icon={<Search/>} title="لا توجد أدوات مطابقة"/>}
  </Modal>
}

export function FormatsModal({close,categories}: {close: () => void;categories:FormatCategory[]}) {
  const [query, setQuery] = useState('')
  const matches = categories.filter(category=>category.visible).map(category=>({key:category.id,title:category.title,list:Array.from(new Set(category.formats)).filter(item=>item.includes(query.toLowerCase().trim().replace(/^\./,'')))}))
  return <Modal title="صيغ الإدخال" onClose={close}>
    <p className="note">تختلف صيغ الإخراج حسب الملف. تحتاج بعض الصيغ إلى محرك إضافي في تطبيق Windows.</p>
    <label className="search-box"><Search size={18}/><input type="search" value={query} placeholder="ابحث عن صيغة مثل PDF" onChange={e => setQuery(e.target.value)}/></label>
    {matches.map(({key,title,list}) => list.length > 0 && <section className="tool-section" key={key}><h3>{title}</h3><p dir="ltr" className="formats-list latin">{list.join('  /  ').toUpperCase()}</p></section>)}
    {!matches.some(m => m.list.length) && <Empty icon={<Search/>} title="لم يتم العثور على الصيغة"/>}
  </Modal>
}

export function Help({ close, support, radial, shortcut }: { close: () => void; support: boolean; radial: () => void; shortcut: string }) {
  const [copied, setCopied] = useState(false)
  return <Modal title={support ? 'الدعم الفني' : 'المساعدة'} small onClose={close}>
    <div className="help-logo"><Logo/><span className="muted latin" dir="ltr">v{APP_VERSION}</span></div>
    {!support && <div className="info-list">
      <div><UploadCloud/><p>اختر الملفات أو أسقطها في النافذة، ثم حدّد الصيغة واضغط «بدء التحويل».</p></div>
      <div><Settings2/><p>اضبط الجودة والأبعاد قبل التحويل، أو احفظ إعداداتك في قالب.</p></div>
      <div><RingIcon/><p>في Windows ابدأ سحب الملف من مستكشف الملفات مع الاستمرار على <kbd>{shortcut}</kbd>؛ ستظهر الدائرة عند المؤشر. أفلت الملف فوق الصيغة المطلوبة، واستخدم <kbd>Tab</kbd> للتبديل إلى الأدوات.
        <button onClick={radial} className="text-link mt-2">جرّب القائمة الدائرية<ArrowUpLeft size={16}/></button></p></div>
    </div>}
    <div className="contact"><Headset/><div><small>المطور والدعم الفني</small><h3>م/ وائل الجمال</h3></div>
      <button className="text-link latin" title="نسخ رقم الهاتف" onClick={async () => {
        try {await navigator.clipboard.writeText('01222355769'); setCopied(true)} catch { location.href = 'tel:01222355769' }
      }}>{copied && <Check size={16}/>}01222355769</button>
    </div>
  </Modal>
}