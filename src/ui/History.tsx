import { useState } from 'react'
import { ChartNoAxesColumn, Files, HardDrive, ArrowLeft, CheckCircle2, Download, Ellipsis, FileClock, FolderOpen, Info, Search, Trash2, Undo2 } from 'lucide-react'
import { type RecordItem, sizeLabel } from '../lib/model'
import { download } from '../lib/storage'
import { send } from '../lib/native'
import { Empty, IconButton, Modal, Select } from './Common'
import { FileGlyph, fileColor } from './Icons'

export function FormatLabel({ ext }: {ext: string}) {
  const color = fileColor(ext)
  return <bdi className="format-label latin" style={{color, background: color + '11'}}>{ext.toUpperCase()}</bdi>
}
export function HistoryList({items, full, more, remove, start, undo}: {
  items: RecordItem[]; full?: boolean; more: () => void; remove: (id?: string) => void; start: () => void; undo?: (item:RecordItem)=>void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [current, setCurrent] = useState<RecordItem>()
  const [confirm, setConfirm] = useState(false)
  const shown = full ? items.filter(r => (!filter || filter === r.to) && `${r.name} ${r.input} ${r.from} ${r.to}`.toLowerCase().includes(query.trim().toLowerCase())) : items.slice(0, 3)
  const available = Object.fromEntries([...new Set(items.map(r => r.to))].map(t => [t, t.toUpperCase()]))
  function get(item: RecordItem) {
    if (item.path) send('reveal', {path: item.path})
    else if (item.blob) download(item.blob, item.name)
  }
  return <section className={full ? 'history-page' : 'home-section'}>
    <div className="section-heading">
      {full ? <h1>سجل التحويلات</h1> : <h2>التحويلات الأخيرة</h2>}
      {full ? <button className="secondary danger" disabled={!items.length} onClick={() => setConfirm(true)}><Trash2 size={17}/>مسح السجل</button>
        : <button className="text-link" onClick={more}>عرض الكل<ArrowLeft size={17}/></button>}
    </div>
    {full && !!items.length && <Statistics items={items}/>}
    {full && !!items.length && <div className="history-filters"><label className="search-box"><Search size={18}/><input placeholder="البحث باسم الملف أو الصيغة" type="search" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <Select label="تصفية حسب الصيغة" value={filter} onChange={setFilter} options={{'': 'كل الصيغ', ...available}}/></div>}
    <div className="history-list surface">
      {shown.map(item => <div className="history-row" key={item.id}>
        <button className="file-info" onClick={() => setCurrent(item)} title={item.input}>
          <FileGlyph ext={item.from} size={36}/><bdi className="filename" dir="auto">{item.input}</bdi>
        </button>
        <div className="formats"><FormatLabel ext={item.from}/><ArrowLeft size={15}/><FormatLabel ext={item.to}/></div>
        <bdi className="filesize latin" dir="ltr">{sizeLabel(item.bytes)}</bdi>
        <span className="success"><CheckCircle2 size={16}/>مكتمل</span>
        <span className="time" title={new Date(item.date).toLocaleString('ar-EG')}>{dateText(item.date)}</span>
        <div className="row-actions">
          <IconButton label={item.path ? 'فتح موقع الملف' : 'تنزيل ' + item.name} onClick={() => get(item)}>{item.path ? <FolderOpen size={19}/> : <Download size={19}/>}</IconButton>
          <IconButton label="تفاصيل التحويل" onClick={() => setCurrent(item)}><Ellipsis size={21}/></IconButton>
        </div>
      </div>)}
      {!shown.length && <Empty icon={<FileClock size={32}/>} title={items.length ? 'لا توجد نتائج مطابقة' : 'لا توجد تحويلات بعد'}>
        <button className="text-link" onClick={items.length ? () => { setQuery(''); setFilter('') } : start}>{items.length ? 'مسح التصفية' : 'اختر ملفاتك لبدء التحويل'}<ArrowLeft size={16}/></button>
      </Empty>}
    </div>
    {current && <Modal title="تفاصيل التحويل" small icon={<Info size={22}/>} onClose={() => setCurrent(undefined)} footer={<>
      <button className="primary" onClick={() => get(current)}>{current.path ? <><FolderOpen size={17}/>فتح موقع الملف</> : <><Download size={17}/>تنزيل الملف</>}</button>
      {current.undoToken && undo && <button className="secondary" onClick={() => {undo(current);setCurrent(undefined)}}><Undo2 size={16}/>تراجع عن استبدال الأصل</button>}
      <button className="text-link danger" onClick={() => {remove(current.id); setCurrent(undefined)}}><Trash2 size={16}/>إزالة من السجل</button>
    </>}>
      <dl className="record-detail">
        <div><dt>الملف الأصلي</dt><dd><bdi>{current.input}</bdi></dd></div>
        <div><dt>بعد التحويل</dt><dd><bdi>{current.name}</bdi></dd></div>
        <div><dt>حجم الناتج</dt><dd className="latin" dir="ltr">{sizeLabel(current.bytes)}</dd></div>
        {current.path && <div><dt>الموقع</dt><dd dir="ltr">{current.path}</dd></div>}
        <div><dt>وقت التحويل</dt><dd>{new Date(current.date).toLocaleString('ar-EG-u-nu-latn')}</dd></div>
      </dl>
    </Modal>}
    {confirm && <Modal title="مسح سجل التحويلات؟" small onClose={() => setConfirm(false)} footer={<>
      <button className="primary danger-bg" onClick={() => { remove(); setConfirm(false); setFilter(''); setQuery('') }}>مسح السجل</button>
      <button className="secondary" onClick={() => setConfirm(false)}>إلغاء</button></>}>
      <p className="muted">ستُحذف نسخ النتائج المحفوظة داخل التطبيق فقط. لن تتأثر ملفاتك الأصلية أو الملفات التي حفظتها على جهازك.</p>
    </Modal>}
  </section>
}
function dateText(date: number) {
  const delta = Math.floor((Date.now() - date) / 60000)
  if (delta < 1) return 'الآن'
  if (delta < 60) return new Intl.RelativeTimeFormat('ar-EG-u-nu-latn').format(-delta, 'minute')
  if (delta < 1440) return new Intl.RelativeTimeFormat('ar-EG-u-nu-latn').format(-Math.floor(delta / 60), 'hour')
  return new Date(date).toLocaleDateString('ar-EG-u-nu-latn')
}
function Statistics({items}: {items: RecordItem[]}) {
  const formats = new Map<string,number>()
  let saved = 0, files = 0
  for (const item of items) {
    saved += Math.max(0, (item.originalSize || 0)-item.bytes)
    files += item.sourceCount || 1
    formats.set(item.to, (formats.get(item.to) || 0)+1)
  }
  const top = [...formats].sort((a,b) => b[1]-a[1]).slice(0,3)
  return <div className="statistics" aria-label="إحصائيات السجل">
    <article className="surface"><span><Files size={18}/>ملفات تم تحويلها</span><strong className="latin">{files.toLocaleString('en')}</strong></article>
    <article className="surface" title="مجموع الفرق للملفات التي صغر حجمها مقارنةً بالأصل"><span><HardDrive size={18}/>التوفير في الملفات الأصغر</span><strong className="latin" dir="ltr">{sizeLabel(saved)}</strong></article>
    <article className="surface"><span><ChartNoAxesColumn size={18}/>الصيغ الأكثر استخدامًا</span>
      <div className="popular-formats">{top.map(([format,count]) => <div key={format}><FormatLabel ext={format}/><bdi className="latin">{count}</bdi><i style={{width:100*count/top[0][1]+'%'}}/></div>)}</div>
    </article>
  </div>
}
