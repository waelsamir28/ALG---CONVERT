import { useEffect, useState } from 'react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { type Options, type SourceFile, type Tool } from '../lib/model'
import { extension, group, targets } from '../lib/formats'
import { desktop, readNative } from '../lib/native'
import { Checkbox, Select } from './Common'

const needed: Tool[] = ['rename','word','transcribe','data','subtitle','model','upscale','resize','rotate','pixel','crop','cutout','ocr','extract','split','merge','watermark','protect','frame','trim','compress']
function PreviewRegion({file, value: v}: {file: SourceFile; value: Options}) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let active = true, href = ''
    readNative(file).then(blob => {
      if (active) { href = URL.createObjectURL(blob); setUrl(href) }
    }).catch(() => setUrl(''))
    return () => {active = false; if (href) URL.revokeObjectURL(href)}
  }, [file])
  if (!url || !['jpg','webp','png','gif','bmp','avif'].includes(extension(file.name))) return null
  return <div className="region-preview"><div>
    <img alt="معاينة المنطقة المحددة" src={url}/>
    <span style={{left: v.x + '%', top: v.y + '%', width: v.w + '%', height: v.h + '%'}}/>
  </div></div>
}

export function OptionsForm({value: v, change, tool, types, target, file, preset}: {
  value: Options; change: (next: Options) => void; tool: Tool; types: string[]; target: string; file?: SourceFile; preset?: boolean
}) {
  const kind = group(target)
  const images = tool !== 'rename' && kind !== 'archive' && (types.some(t => group(t) === 'image') || (preset && kind === 'image'))
  const media = tool !== 'rename' && kind !== 'archive' && (types.some(t => ['audio','video'].includes(group(t))) || (preset && ['audio','video'].includes(kind)))
  const pdf = tool !== 'rename' && (types.includes('pdf') || ['extract','merge','long'].includes(tool))
  const imageMerge=tool==='merge'&&types.length>0&&types.every(type=>group(type)==='image')
  const office = types.length > 0 && types.every(t => ['docx','odt','rtf','txt','xlsx','xls','xlsb','xlsm','ods','csv'].includes(t)) && ['pdf','txt','rtf','docx','odt','html','epub','xls','xlsx','csv','ods'].includes(target)
  const speech = media && target === 'txt'
  const sizeTarget = (images && ['jpg','webp'].includes(target)) || (media && ['mp4','mov','mkv','webm','mp3','aac','m4a','opus'].includes(target))
  const quality = !speech && !(sizeTarget && v.maxMB) && (images || media || (pdf && kind === 'image')) && !['ocr', 'trace'].includes(tool)
  const range = tool === 'extract' || tool === 'split' || (pdf && !imageMerge && !['pdfImages','pdfCompress','compress','protect'].includes(tool))
  const [open, setOpen] = useState(!!preset || needed.includes(tool))
  const update = (partial: Partial<Options>) => change({...v, ...partial})
  const num = (key: keyof Options, label: string, max: number, min = 0, placeholder = 'تلقائي') =>
    <label className="field">{label}<input type="number" min={min} max={max} dir="ltr" step="any" value={Number(v[key]) || ''} placeholder={placeholder}
      onChange={e => {
        const val = Math.min(max, Math.max(0, Number(e.target.value)))
        const partial: Partial<Options> = {[key]: val}
        if (key === 'x') partial.w = Math.min(v.w, 100 - val)
        if (key === 'y') partial.h = Math.min(v.h, 100 - val)
        if (key === 'percent') Object.assign(partial, {width: 0, height: 0})
        if (key === 'width' || key === 'height') partial.percent = 100
        update(partial)
      }} onBlur={() => { if (min && Number(v[key]) < min) update({[key]: min}) }}/></label>
  const qualityField = <label className="field range-field"><span>الجودة <bdi className="latin">{v.quality}%</bdi></span><input type="range" dir="ltr" min={1} max={100} value={v.quality} onChange={e => update({quality: +e.target.value})}/></label>
  return <div className={'options ' + (preset ? 'preset-options' : '')}>
    {!preset && <button type="button" aria-expanded={open} className="options-toggle" onClick={() => setOpen(!open)}><SlidersHorizontal size={17}/>خيارات التحويل<ChevronDown size={17} className="ms-auto"/></button>}
    {open && <div className="options-inner">
      {tool === 'protect' && <label className="field">كلمة مرور الملف<input type="password" dir="auto" autoComplete="new-password" placeholder="أدخل كلمة مرور قوية" value={v.password} onChange={e => update({password: e.target.value})}/></label>}
      {tool === 'watermark' && <label className="field">نص العلامة المائية<input value={v.text} maxLength={120} placeholder="مثال: للاستخدام الداخلي" onChange={e => update({text: e.target.value})}/></label>}
      {tool === 'ocr' && <label className="field">لغة النص<Select label="لغة النص" options={{'ara+eng':'العربية والإنجليزية', ara:'العربية', eng:'الإنجليزية'}} value={v.lang} onChange={lang => update({lang})}/></label>}
      {imageMerge&&<>
        <div className="options-grid image-merge-controls">
          <label className="field">طريقة الدمج<Select label="طريقة دمج الصور" value={v.mergeLayout}
            options={{individual:'صفحة لكل صورة',horizontal:'دمج أفقي في صورة واحدة',vertical:'دمج رأسي في صورة واحدة',a4:'تخطيط A4 للطباعة'}}
            onChange={mergeLayout=>update({mergeLayout:mergeLayout as Options['mergeLayout'],pageLayout:mergeLayout==='a4'&&v.pageLayout==='original'?'a4-portrait':v.pageLayout})}/></label>
          <label className="field">حجم صفحات دمج الصور<Select label="حجم صفحات دمج الصور" value={v.pageLayout}
            options={v.mergeLayout==='a4'?{'a4-portrait':'A4 · طولي','a4-landscape':'A4 · عرضي'}:{'a4-portrait':'A4 · طولي','a4-landscape':'A4 · عرضي',original:'حسب أبعاد الصور'}}
            onChange={pageLayout=>update({pageLayout:pageLayout as Options['pageLayout']})}/></label>
          {v.mergeLayout==='a4'&&<label className="field">عدد الصور في الصفحة<Select label="عدد الصور في صفحة A4" value={String(v.mergeCount)}
            options={{2:'صورتان',4:'4 صور',6:'6 صور',8:'8 صور'}} onChange={mergeCount=>update({mergeCount:+mergeCount as Options['mergeCount']})}/></label>}
        </div>
        <label className="field range-field image-merge-margin"><span>الهامش حول الصور <bdi className="latin">{v.mergeMargin} مم</bdi></span>
          <input type="range" aria-label="هامش الطباعة بالملليمتر" min="0" max="30" step="1" value={v.mergeMargin}
            onChange={e=>update({mergeMargin:+e.target.value})}/></label>
        <p className="queue-tip">رتّب الصور بالسحب من مقبض التحريك. اختر PDF للطباعة متعددة الصفحات، أو PNG/JPG لصورة مجمّعة واحدة.</p>
      </>}
      {range && <label className="field">{tool === 'merge' ? 'ترتيب الصفحات بعد الدمج' : tool==='split' ? 'نطاق الصفحات المطلوب تقسيمها' : 'نطاق الصفحات وترتيبها'}<input placeholder={tool === 'extract' ? 'مثال: 3,1-2,5' : tool==='split' ? 'كل الصفحات أو مثال: 2-6' : 'كل الصفحات أو مثال: 3,1-2,5'} dir="auto" value={v.pages} onChange={e => update({pages: e.target.value})}/>
        {tool==='split'&&<span className="muted">ستُنزّل الصفحات المحددة كملفات PDF منفصلة داخل ZIP.</span>}</label>}
      {pdf && target === 'docx' && <label className="field">تخطيط Word<Select label="تخطيط Word" value={v.wordMode}
        options={{editable:'نص وجداول وصور قابلة للتحرير', visual:'مطابقة الصفحات كصور ثابتة', plain:'نص فقط'}} onChange={wordMode => update({wordMode:wordMode as Options['wordMode']})}/>
        <span className="muted">{v.wordMode === 'visual' ? 'يحافظ على شكل الصفحات دون إمكانية تحرير النص.' : 'قد يختلف ترتيب الأعمدة والجداول المعقّدة. للصفحات الممسوحة استخدم OCR لاستخراج النص.'}</span></label>}
      {sizeTarget && <div>{num('maxMB','الحجم المستهدف لكل ملف (MB)', 100000, 0, 'اختياري')}
        {v.maxMB > 0 && <p className="queue-tip">{media ? 'نضبط معدّل البت حسب مدة المقطع. الحجم النهائي تقريبي ولا يتم قص الفيديو للوصول إليه.' : 'نختار أعلى جودة ممكنة ضمن الحجم المحدد.'}</p>}</div>}
      {quality && qualityField}
      {images && tool !== 'ocr' && <>
        {['jpg','png','webp'].includes(target) && <label className="field">تحسين الدقة محليًا<Select label="تحسين الدقة" value={String(v.upscale)}
          options={{...(tool === 'upscale' ? {} : {1:'بدون تحسين'}), 2:'Real-ESRGAN · 2×', 4:'Real-ESRGAN · 4×'}} onChange={n => update({upscale:+n as Options['upscale']})}/></label>}
        <div className="options-grid cols-four">
          {num('width', 'العرض (px)', 32767)}{num('height', 'الارتفاع (px)', 32767)}
          {num('percent','النسبة (%)', 1000, 1)}{num('dpi','الدقة (DPI)', 2400)}
        </div>
        <div className="options-grid">
          <label className="field">التدوير<Select label="التدوير" value={String(v.rotate)} onChange={n => update({rotate: +n})} options={{0:'بدون تدوير',90:'90°',180:'180°',270:'270°'}}/></label>
          <label className="field">منطقة الصورة<Select label="منطقة الصورة" value={v.region} onChange={region => update({region: region as Options['region']})} options={{none:'الصورة كاملة',crop:'قص المنطقة',pixel:'طمس المنطقة'}}/></label>
        </div>
        {v.region !== 'none' && <>
          <div className="options-grid cols-four">
            {num('x', 'من اليسار (%)', 99, 0, '0')}{num('y', 'من الأعلى (%)', 99, 0, '0')}
            {num('w','عرض المنطقة (%)',100-v.x,1)}{num('h','طول المنطقة (%)',100-v.y,1)}
          </div>
          {file && <PreviewRegion file={file} value={v}/>}
        </>}
        <div className="checks">
          <Checkbox checked={v.mirror} onChange={mirror => update({mirror})}>قلب أفقي</Checkbox>
          <Checkbox checked={v.vertical} onChange={vertical => update({vertical})}>قلب رأسي</Checkbox>
          <Checkbox checked={v.gray} onChange={gray => update({gray})}>أبيض وأسود</Checkbox>
          <Checkbox checked={v.removeBg} onChange={removeBg => update({removeBg})}>إزالة الخلفية</Checkbox>
        </div>
        {v.removeBg && <label className="field">طريقة إزالة الخلفية<Select label="طريقة إزالة الخلفية" value={v.cutoutAI ? 'ai':'color'}
          options={{ai:'عزل العنصر بالذكاء الاصطناعي · U²-Netp',color:'لون الخلفية من الزوايا'}} onChange={method => update({cutoutAI:method === 'ai'})}/></label>}
        {v.removeBg && !v.cutoutAI && <label className="field range-field"><span>حساسية إزالة الخلفية <bdi>{v.tolerance}</bdi></span><input type="range" dir="ltr" min={1} max={125} value={v.tolerance} onChange={e => update({tolerance: +e.target.value})}/></label>}
      </>}
      {speech && <label className="field">لغة التسجيل<Select label="لغة التسجيل" value={v.speech}
        options={{'ar-EG':'العربية · لهجة مصرية',ar:'العربية',en:'الإنجليزية',auto:'تعرّف تلقائي'}} onChange={speech => update({speech:speech as Options['speech']})}/>
        <span className="muted">يُحفظ النص بصيغة TXT عبر Whisper المحلي. قد تحتاج الأسماء والكلمات العامية إلى مراجعة.</span></label>}
      {media && <div className="options-grid">
        {num('start','البداية (بالثواني)', 864000, 0, '0')}{tool !== 'frame' && num('duration','المدة (بالثواني)', 864000, 0, 'حتى النهاية')}
        {desktop && ['mp4','mkv','mov'].includes(target) && <label className="field">ترميز الفيديو<Select label="ترميز الفيديو" value={v.codec} onChange={codec => update({codec})} options={{libx264:'H.264', libx265:'HEVC', 'libaom-av1':'AV1'}}/></label>}
        {desktop && ['mp4','mkv','mov'].includes(target) && <label className="field">تسريع الفيديو<Select label="تسريع الفيديو" value={v.gpu}
          onChange={gpu => update({gpu:gpu as Options['gpu']})} options={{cpu:'المعالج CPU',auto:'تلقائي · NVENC ثم CPU',nvenc:'NVIDIA NVENC',amf:'AMD AMF',qsv:'Intel Quick Sync'}}/></label>}
      </div>}
      {media && desktop && v.gpu !== 'cpu' && <p className="muted">يتطلب FFmpeg وتعريفًا متوافقًا. سيعود التطبيق للمعالج عند تعذّر تسريع الترميز.</p>}
      {!speech && (images || media) && <Checkbox checked={v.strip} onChange={strip => update({strip})}>حذف البيانات الوصفية ومعلومات الموقع</Checkbox>}
      {office && desktop && types.every(t => targets(t).includes(target)) && <Checkbox checked={v.layout} onChange={layout => update({layout})}>الحفاظ على تنسيق المستند باستخدام LibreOffice</Checkbox>}
      {!preset && <label className="field">{tool === 'rename' ? 'اسم الملف الجديد' : 'اسم الناتج'}<input placeholder={tool === 'rename' ? 'أدخل اسمًا جديدًا' : 'الاحتفاظ باسم الملف الأصلي'} value={v.name} onChange={e => update({name: e.target.value})} maxLength={130}/></label>}
    </div>}
  </div>
}