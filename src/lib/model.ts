import { wheelDefaults, wheelPreferences, type WheelStyle } from './wheel'
import { restoreAppTheme, type AppThemeId } from './app-themes'

export type Page = 'home' | 'presets' | 'watch' | 'history' | 'settings' | 'shortcuts' | 'wheel' | 'fields' | 'theme' | 'engines' | 'about'
export type Shortcut = 'Ctrl' | 'Alt' | 'Shift'
export type KeyboardAction = 'openFiles' | 'openFolder' | 'allTools' | 'history' | 'theme' | 'radial'
export type KeyboardBindings = Record<KeyboardAction, string>
export type WheelProfile = { id: string; name: string; groups: string[]; formatOrder: string[]; actions: Tool[]; enabled: boolean }
export type Settings = {
  dark: boolean; shortcut: Shortcut; radial: boolean; concurrency: number; strip: boolean
  wheelProfiles: WheelProfile[]; keyBindings: KeyboardBindings
  keepDates: boolean; overwrite: boolean; folder: string; tray: boolean; saveHistory: boolean
  smartWheel: boolean; sound: boolean; notifications: boolean
  adaptive: boolean; recover: boolean; autoUpdate: boolean; sidebarMotion: boolean; appTheme: AppThemeId
  wheel: WheelStyle
}
export const wheelProfileDefaults: WheelProfile[] = [
  {id:'images',name:'الصور والتصميم',groups:['image'],formatOrder:['png','jpg','webp','avif','pdf','svg','ico'],actions:['upscale','cutout','rotate','compress','ocr'],enabled:true},
  {id:'media',name:'الصوت والفيديو',groups:['video','audio','subtitle'],formatOrder:['mp4','mp3','webm','wav','mkv','ogg','aac','vtt'],actions:['audio','frame','transcribe','subtitle','compress'],enabled:true},
  {id:'documents',name:'المستندات والبيانات',groups:['pdf','document','spreadsheet','data','email'],formatOrder:['pdf','docx','txt','html','csv','json','epub','xlsx'],actions:['word','data','subtitle','ocr','merge','number','archive'],enabled:true},
  {id:'creative',name:'الهندسة والملفات الأخرى',groups:['archive','font','drawing','model','map'],formatOrder:['zip','7z','tar','dxf','svg','stl','glb','gpx','geojson'],actions:['model','map','archive','rename','compress'],enabled:true},
]
export const keyBindingDefaults: KeyboardBindings = {
  openFiles:'Ctrl+O', openFolder:'Ctrl+Shift+O', allTools:'Alt+Shift+K', history:'Alt+Shift+H', theme:'Alt+Shift+L', radial:'Alt+Shift+Space',
}
function restoreProfiles(saved: unknown): WheelProfile[] {
  if (!Array.isArray(saved)) return wheelProfileDefaults.map(profile => ({...profile,groups:[...profile.groups],formatOrder:[...profile.formatOrder],actions:[...profile.actions]}))
  const result = saved.flatMap((item): WheelProfile[] => {
    if (!item || typeof item !== 'object') return []
    const row = item as Partial<WheelProfile>
    if (typeof row.id !== 'string' || typeof row.name !== 'string') return []
    return [{id:row.id.slice(0,80),name:row.name.slice(0,40),groups:Array.isArray(row.groups)?[...new Set(row.groups.filter((x):x is string=>typeof x==='string'))]:[],
      formatOrder:Array.isArray(row.formatOrder)?[...new Set(row.formatOrder.filter((x):x is string=>typeof x==='string'))].slice(0,100):[],
      actions:Array.isArray(row.actions)?[...new Set(row.actions.filter((x):x is Tool=>typeof x==='string'&&Object.prototype.hasOwnProperty.call(tools,x)))].slice(0,64):[],enabled:row.enabled!==false}]
  })
  return result.length ? result.slice(0,12) : restoreProfiles(undefined)
}
function restoreBindings(saved: unknown): KeyboardBindings {
  const source = saved && typeof saved === 'object' ? saved as Partial<KeyboardBindings> : {}
  const result = {...keyBindingDefaults}
  const used = new Set<string>()
  for (const action of Object.keys(keyBindingDefaults) as KeyboardAction[]) {
    const value = source[action]
    const valid = typeof value === 'string' && /^(?:(?:Ctrl|Alt|Shift|Meta)\+){1,4}(?:[A-Z0-9]|Escape|Backspace|Tab|Enter|Up|Down|Left|Right|F(?:[1-9]|1[0-2])|Space)$/.test(value)
    let candidate = valid && !used.has(value) ? value : keyBindingDefaults[action]
    if (used.has(candidate)) candidate = Object.values(keyBindingDefaults).find(binding => !used.has(binding)) || keyBindingDefaults[action]
    result[action] = candidate
    used.add(candidate)
  }
  return result
}
export const defaults: Settings = {
  dark: false, shortcut: 'Ctrl', radial: true, concurrency: 3, strip: true,
  keepDates: true, overwrite: false, folder: '', tray: true, saveHistory: true,
  smartWheel: true, sound: false, notifications: true,
  adaptive: true, recover: true, autoUpdate: false, sidebarMotion: true, appTheme:'ocean', wheel: wheelDefaults,
  wheelProfiles:wheelProfileDefaults,keyBindings:keyBindingDefaults,
}
export const restoreSettings = (saved: Partial<Settings>): Settings => {
  const restored={...defaults,...saved,appTheme:restoreAppTheme(saved?.appTheme),
    sidebarMotion:saved?.sidebarMotion!==false,wheel:wheelPreferences(saved?.wheel),
    wheelProfiles:restoreProfiles(saved?.wheelProfiles),keyBindings:restoreBindings(saved?.keyBindings)}
  delete (restored as Settings & {floating?:boolean}).floating
  return restored
}

export interface Options {
  quality: number; width: number; height: number; percent: number; dpi: number; strip: boolean
  rotate: number; mirror: boolean; vertical: boolean; gray: boolean; removeBg: boolean; tolerance: number
  region: 'none' | 'crop' | 'pixel'; x: number; y: number; w: number; h: number
  pages: string; text: string; password: string; lang: string; start: number; duration: number
  codec: string; name: string; layout: boolean; maxMB: number
  gpu: 'cpu' | 'auto' | 'nvenc' | 'qsv' | 'amf'; speech: 'ar' | 'ar-EG' | 'en' | 'auto'
  cutoutAI: boolean; upscale: 1 | 2 | 4; wordMode: 'editable' | 'visual' | 'plain'
  pageLayout: 'original' | 'a4-portrait' | 'a4-landscape'; imageSelection: string[]
  mergeLayout: 'individual' | 'horizontal' | 'vertical' | 'a4'; mergeCount: 2 | 4 | 6 | 8; mergeMargin: number
}
export const standard: Options = {
  quality: 88, width: 0, height: 0, percent: 100, dpi: 0, strip: true,
  rotate: 0, mirror: false, vertical: false, gray: false, removeBg: false, tolerance: 38,
  region: 'none', x: 25, y: 25, w: 50, h: 50,
  pages: '', text: '', password: '', lang: 'ara+eng', start: 0, duration: 0,
  codec: 'libx264', name: '', layout: false, maxMB: 0, gpu: 'cpu', speech: 'ar-EG',
  cutoutAI: false, upscale: 1, wordMode: 'editable', pageLayout:'original', imageSelection:[],
  mergeLayout:'individual', mergeCount:2, mergeMargin:10,
}

export type Preset = {
  id: string; title: string; target: string; pinned: boolean; options: Partial<Options>
  category?: string; description?: string; tool?: Tool; inputGroup?: string
}
export const initialPresets: Preset[] = [
  { id: 'photo', title: 'صور للمشاركة', target: 'jpg', pinned: false, category:'images', inputGroup:'image', tool:'convert', options: { quality: 80, width: 1200, strip: true } },
  { id: 'web', title: 'صور الويب', target: 'webp', pinned: false, category:'images', inputGroup:'image', tool:'convert', options: { quality: 85, strip: true } },
  { id: 'doc', title: 'مستند للطباعة', target: 'pdf', pinned: false, category:'documents', inputGroup:'document', tool:'convert', options: { quality: 95 } },
  { id: 'music', title: 'صوت عالي الجودة', target: 'mp3', pinned: false, category:'media', inputGroup:'audio', tool:'convert', options: { quality: 100 } },
]

export const categories = {
  images: 'الصور والتصميم', pdf: 'ملفات PDF', media: 'الصوت والفيديو',
  docs: 'المستندات والكتب', extra: 'أدوات أخرى',
}
export type Category = keyof typeof categories
export type Tool = 'convert' | 'image' | 'compress' | 'merge' | 'video' | 'audio' | 'ocr' |
  'resize' | 'rotate' | 'cutout' | 'trace' | 'crop' | 'pixel' | 'split' | 'extract' |
  'watermark' | 'number' | 'protect' | 'long' | 'pdfCompress' | 'pdfImages' | 'trim' | 'frame' | 'archive' |
  'document' | 'font' | 'drawing' | 'map' | 'model' | 'data' | 'subtitle' | 'upscale' | 'word' | 'transcribe' | 'rename'

export const tools: Record<Tool, { title: string; description: string; category: Category }> = {
  convert: { title: 'تحويل الملفات', description: 'اختر ملفاتك ثم حدّد الصيغة المطلوبة لكل ملف.', category: 'extra' },
  image: { title: 'تحويل الصور', description: 'غيّر صيغة الصور أو عدّل الأبعاد والجودة قبل التحويل.', category: 'images' },
  compress: { title: 'ضغط الملفات', description: 'قلّل حجم الصور والوسائط وملفات PDF أو اجمع ملفاتك في أرشيف ZIP.', category: 'extra' },
  merge: { title: 'دمج PDF والصور', description: 'ادمج الصور أفقيًا أو رأسيًا، أو رتّب 2 أو 4 أو 6 أو 8 صور في صفحات A4 مع معاينة وهوامش قابلة للضبط. ويمكن دمج ملفات PDF أيضًا.', category: 'pdf' },
  video: { title: 'تحويل الفيديو', description: 'اختر صيغة الفيديو والجودة الملائمة لجهازك.', category: 'media' },
  audio: { title: 'استخراج الصوت', description: 'استخرج الصوت من فيديو أو حوّل بين صيغ الصوت المختلفة.', category: 'media' },
  ocr: { title: 'استخراج النصوص', description: 'تعرّف على النصوص العربية والإنجليزية في الصور وملفات PDF باستخدام OCR.', category: 'docs' },
  resize: { title: 'تغيير حجم الصور', description: 'غيّر أبعاد الصورة بالبكسل أو بالنسبة المئوية.', category: 'images' },
  rotate: { title: 'تدوير وقلب الصور', description: 'دوّر الصورة أو اعكس اتجاهها.', category: 'images' },
  cutout: { title: 'إزالة الخلفية', description: 'اعزل العنصر بالذكاء الاصطناعي على جهازك أو أزل لون الخلفية من الزوايا.', category: 'images' },
  upscale: { title: 'تحسين دقة الصور', description: 'كبّر الصور بنموذج Real-ESRGAN المحلي. قد يستغرق تحسين الصور الكبيرة بعض الوقت.', category: 'images' },
  word: { title: 'PDF إلى Word', description: 'استعد النصوص والجداول أو احتفظ بالشكل الأصلي لكل صفحة داخل مستند Word.', category: 'pdf' },
  transcribe: { title: 'تفريغ الصوت والفيديو', description: 'حوّل الكلام إلى نص محليًا في Windows باستخدام Whisper وFFmpeg. يحتاج المحركان إلى تجهيز مرة واحدة.', category: 'media' },
  rename: { title: 'إعادة تسمية الملفات', description: 'أعد تسمية الملفات مباشرةً في Windows، أو نزّل نسخة باسم جديد في المتصفح.', category: 'extra' },
  trace: { title: 'تحويل إلى SVG', description: 'تتبّع الأشكال والألوان لإنشاء مسارات متجهة قابلة للتكبير.', category: 'images' },
  crop: { title: 'قص الصور', description: 'اختر الجزء المطلوب كنسبة من أبعاد الصورة.', category: 'images' },
  pixel: { title: 'طمس جزء من الصورة', description: 'أخفِ التفاصيل الحساسة داخل منطقة تحددها.', category: 'images' },
  split: { title: 'تقسيم PDF', description: 'عاين الصفحات وحدّد نطاقًا أو صفحات منفردة، ثم احفظها كملفات PDF مستقلة داخل ZIP.', category: 'pdf' },
  extract: { title: 'استخراج وترتيب الصفحات', description: 'أدخل الصفحات والنطاقات بالترتيب المطلوب.', category: 'pdf' },
  pdfImages: { title: 'استخراج الصور من PDF', description: 'اعرض الصور المضمّنة في PDF، حدّد الصور التي تريدها، ثم نزّلها في ملف ZIP.', category: 'pdf' },
  watermark: { title: 'إضافة علامة مائية', description: 'أضف نصًا شفافًا إلى صفحات المستند.', category: 'pdf' },
  number: { title: 'ترقيم الصفحات', description: 'أضف أرقامًا أسفل صفحات ملف PDF.', category: 'pdf' },
  protect: { title: 'حماية PDF', description: 'شفّر الملف بكلمة مرور باستخدام AES-256.', category: 'pdf' },
  long: { title: 'PDF إلى صورة طويلة', description: 'رتّب صفحات المستند في صورة واحدة رأسية.', category: 'pdf' },
  pdfCompress: { title: 'ضغط PDF', description: 'أعد ضغط مكونات المستند دون تحويل النص إلى صورة.', category: 'pdf' },
  trim: { title: 'قص الفيديو والصوت', description: 'حدّد بداية المقطع ومدته بالثواني.', category: 'media' },
  frame: { title: 'استخراج إطار من فيديو', description: 'احفظ لقطة من الفيديو عند الثانية المحددة.', category: 'media' },
  archive: { title: 'إنشاء أرشيف', description: 'اجمع عدة ملفات في أرشيف واحد.', category: 'extra' },
  document: { title: 'تحويل المستندات', description: 'حوّل النصوص والجداول والمستندات والكتب الإلكترونية.', category: 'docs' },
  font: { title: 'تحويل الخطوط', description: 'حوّل الخطوط للاستخدام على الويب وسطح المكتب.', category: 'extra' },
  drawing: { title: 'الرسومات والنماذج', description: 'حوّل الرسومات الهندسية والنماذج ثلاثية الأبعاد.', category: 'extra' },
  map: { title: 'تحويل الخرائط', description: 'حوّل المسارات والإحداثيات بين ملفات الخرائط وملفات Shapefile المضغوطة.', category: 'extra' },
  data: { title: 'تحويل البيانات المنظمة', description: 'حوّل JSON وJSONL وYAML وTOML وXML وCSV وTSV وvCard والجداول.', category: 'docs' },
  subtitle: { title: 'تحويل واستخراج الترجمات', description: 'حوّل ملفات SRT وASS وWebVTT وغيرها، أو استخرج مسار ترجمة من فيديو في Windows.', category: 'docs' },
  model: { title: 'تحويل النماذج ثلاثية الأبعاد', description: 'حوّل OBJ وSTL وPLY و3MF وFBX وGLTF/GLB محليًا. التحويل إلى STL يفقد المواد والألوان.', category: 'extra' },
}

export const quickTools: Tool[] = ['image', 'compress', 'merge', 'video', 'audio', 'ocr']
export const allTools = Object.keys(tools) as Tool[]
export function toolDefaults(tool: Tool, strip: boolean): Options {
  const options = { ...standard, strip }
  if (tool === 'compress') options.quality = 65
  if (tool === 'rotate') options.rotate = 90
  if (tool === 'resize') options.percent = 75
  if (tool === 'cutout') { options.removeBg = true; options.cutoutAI = true }
  if (tool === 'upscale') options.upscale = 2
  if (tool === 'merge') options.pageLayout = 'a4-portrait'
  if (tool === 'crop' || tool === 'pixel') options.region = tool
  return options
}

export type InputFile = File & { token?: string }
export type NativeFile = { name: string; token: string; size: number; lastModified: number }
export type SourceFile = InputFile | NativeFile
export type JobStatus = 'ready' | 'working' | 'done' | 'error'
export type Job = {
  id: string; file: SourceFile; target: string; status: JobStatus; progress: number
  result?: RecordItem; error?: string; incompatible?: boolean
}
export type RecordItem = {
  id: string; input: string; name: string; bytes: number; date: number; from: string; to: string
  sourceCount?: number; originalSize: number; blob?: Blob; path?: string; undoToken?: string
}
export type WatchFolder = {
  id: string; name: string; target: string; active: boolean; handle?: FileSystemDirectoryHandle
  known: Record<string, string>; issue?: string
}
export const uid = () => crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8, '0')).join('')
export function sizeLabel(bytes: number) {
  const level = Math.min(3, Math.floor(Math.log(Math.max(bytes, 1)) / Math.log(1024)))
  return `${Number((bytes / 1024 ** level).toFixed(level ? 2 : 0))} ${['B', 'KB', 'MB', 'GB'][level]}`
}
export function message(error: unknown, fallback = 'تعذّر إتمام العملية. تحقّق من الملف وحاول مجددًا.') {
  const text = error instanceof Error ? error.message : String(error)
  if (/permission|denied|not allowed|cross.origin/i.test(text)) return 'تعذّر الوصول. اسمح بالوصول إلى المجلد أو استخدم تطبيق Windows.'
  return /[\u0600-\u06ff]/.test(text) ? text : fallback
}
