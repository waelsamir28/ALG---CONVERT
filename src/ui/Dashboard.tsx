import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpLeft, Check, ChevronDown, CircleHelp, Clock3, FolderOpen, FolderSync, Headset, History, House, Layers, Link, Maximize, Menu, Minimize, Moon, Plus, Search, Settings2, Settings as SettingsIcon, ShieldCheck, Sun, UploadCloud, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { allTools, categories, quickTools, tools, type Page, type Tool, type Settings } from '../lib/model'
import { groupTitles, groups } from '../lib/formats'
import { FolderArt, Logo, RingIcon, ToolIcon } from './Icons'
import { ThemeMark } from './WheelFace'
import { IconButton, Empty, Modal } from './Common'
import { APP_VERSION } from '../lib/update'

export const pages = {
  home: ['الرئيسية', House], presets: ['القوالب الجاهزة', Layers], watch: ['المجلدات المراقبة', FolderSync],
  history: ['سجل التحويلات', History], settings: ['الإعدادات', SettingsIcon],
} as const

export function Topbar({page, go, settings, toggleDark, fullscreen, toggleFull, help}: {
  page: Page; go: (page: Page) => void; settings: Settings; toggleDark: () => void; fullscreen: boolean; toggleFull: () => void; help: () => void
}) {
  const [open, setOpen] = useState(false)
  const nav = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function outside(e: Event) { if (!nav.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  return <header className="topbar"><div className="topbar-inner" ref={nav}>
    <IconButton className="mobile-menu" label="قائمة التنقل" onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</IconButton>
    <button aria-label="ALG-CONVERT الرئيسية" onClick={() => { go('home'); setOpen(false) }}><Logo/></button>
    <nav aria-label="التنقل الرئيسي" className={open ? 'nav-open' : ''}>
      {(Object.keys(pages) as Page[]).map(key => {
        const [label, Icon] = pages[key]
        return <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => { go(key); setOpen(false) }}>
          <Icon size={20} strokeWidth={page === key ? 2.25 : 1.85}/><span>{label}</span>
          {key === page && <motion.i layoutId="active-nav" transition={{type: 'spring', stiffness: 390, damping: 34}}/>}
        </button>
      })}
    </nav>
    <div className="window-actions">
      <IconButton label={settings.dark ? 'الوضع النهاري' : 'الوضع الليلي'} onClick={toggleDark}>
        {settings.dark ? <Sun size={21}/> : <Moon size={21}/>}</IconButton>
      <IconButton label={fullscreen ? 'الخروج من ملء الشاشة' : 'ملء الشاشة'} onClick={toggleFull}>
        {fullscreen ? <Minimize size={20}/> : <Maximize size={20}/>}</IconButton>
      <i className="divider"/>
      <IconButton label="المساعدة" onClick={help}><CircleHelp size={22}/></IconButton>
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

function Ribbons() {
  return <div className="ribbons" aria-hidden="true">
    <svg width="100%" height="100%" viewBox="0 0 1200 380" preserveAspectRatio="none">
      <defs>
        <linearGradient id="ribbon-ink"><stop stopColor="currentColor" stopOpacity=".64"/><stop offset=".36" stopColor="currentColor" stopOpacity="0"/><stop offset=".64" stopColor="currentColor" stopOpacity="0"/><stop offset="1" stopColor="currentColor" stopOpacity=".66"/></linearGradient>
      </defs>
      {Array.from({length: 14}, (_, i) => <path key={i} fill="none" stroke="url(#ribbon-ink)" strokeWidth="1.1"
        d={`M-60 ${202 - i * 6} C100 ${115 + i * 12} 145 ${398 - i * 5} 480 ${205 + i * 6} L720 ${220 + i * 3} C970 ${390 - i * 5} 1000 ${104 + i * 9} 1260 ${164 + i * 8}`}/>) }
    </svg>
  </div>
}

export function Dashboard({ choose, showLink, selectTool, showAll, settings, radial, customize, formats, drag }: {
  choose: (folder?: boolean) => void; showLink: () => void; selectTool: (tool: Tool) => void; showAll: () => void
  settings: Settings; radial: () => void; customize: () => void; formats: () => void; drag: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const picker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    function close(e: Event) { if (!picker.current?.contains(e.target as Node)) setExpanded(false) }
    function esc(e: KeyboardEvent) { if (e.key === 'Escape') setExpanded(false) }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', esc)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc) }
  }, [])
  return <>
    <section className={'dropzone' + (drag ? ' is-dragging' : '')} aria-label="منطقة سحب وإفلات الملفات"
      onClick={e => { if (!(e.target as Element).closest('button, .picker-pop')) choose() }}>
      <Ribbons/>
      <svg className="drop-stroke" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="1" y="1" width="100%" height="100%" rx="22"/></svg>
      <FolderArt/>
      <h1>{drag ? 'أفلت الملفات الآن' : 'اسحب وأفلت ملفاتك هنا'}</h1>
      <p>يدعم أكثر من <button className="formats-link" onClick={formats}>250 صيغة</button> للصور والمستندات والفيديو والصوت</p>
      <div ref={picker} className="file-picker">
        <button className="choose-btn" onClick={() => { setExpanded(false); choose() }}><Plus size={22} strokeWidth={2.3}/>اختيار الملفات</button>
        <button className="choose-menu" onClick={() => setExpanded(!expanded)} title="خيارات إضافة الملفات" aria-label="خيارات إضافة الملفات" aria-expanded={expanded}><ChevronDown size={18}/></button>
        {expanded && <motion.div className="picker-pop" initial={{opacity: 0, y: -6}} animate={{opacity: 1, y: 0}} transition={{duration: .14}}>
          <button onClick={() => { setExpanded(false); choose(true) }}><FolderOpen/>اختيار مجلد</button>
          <button onClick={() => { setExpanded(false); showLink() }}><Link/>إضافة من رابط</button>
        </motion.div>}
      </div>
      <div className="radial-shortcuts">
        <button className="radial-tip" onClick={radial} title="تجربة القائمة الدائرية">
          {settings.radial ? <><span className="desktop-tip">اسحب ملفًا من Explorer مع الاستمرار على</span><kbd>{settings.shortcut}</kbd><span className="desktop-tip">لإظهار الدائرة</span><span className="phone-tip">تجربة الدائرة</span></> : 'تجربة القائمة الدائرية'}
        </button>
        <button className="edit-wheel-link" onClick={customize} title="تخصيص القائمة الدائرية"><ThemeMark size={19} theme={settings.wheel.theme} appearance={settings.wheel}/>تخصيص الدائرة</button>
      </div>
    </section>
    <section className="home-section">
      <div className="section-heading"><h2>أدوات سريعة</h2><button className="text-link" onClick={showAll}>جميع الأدوات<ArrowLeft size={17}/></button></div>
      <div className="quick-grid">
        {quickTools.map((t, i) => <button key={t} className="quick-tool" onClick={() => selectTool(t)} style={{animationDelay: `${i * 36}ms`}}>
          <ToolIcon tool={t}/><span>{tools[t].title}</span>
        </button>)}
      </div>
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

export function FormatsModal({close}: {close: () => void}) {
  const [query, setQuery] = useState('')
  const matches = Object.entries(groups).map(([key, list]) => ({key, list: Array.from(new Set(list)).filter(item => item.includes(query.toLowerCase().trim().replace('.', '')))}))
  return <Modal title="صيغ الإدخال" onClose={close}>
    <p className="note">تختلف صيغ الإخراج حسب الملف. تحتاج بعض الصيغ إلى محرك إضافي في تطبيق Windows.</p>
    <label className="search-box"><Search size={18}/><input type="search" value={query} placeholder="ابحث عن صيغة مثل PDF" onChange={e => setQuery(e.target.value)}/></label>
    {matches.map(({key, list}) => list.length > 0 && <section className="tool-section" key={key}><h3>{groupTitles[key]}</h3><p dir="ltr" className="formats-list latin">{list.join('  /  ').toUpperCase()}</p></section>)}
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