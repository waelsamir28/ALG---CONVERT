export type EngineSection = 'image' | 'pdf' | 'media' | 'documents' | 'archive' | 'design' | 'data' | 'native'
export type EngineStatusKey = 'office' | 'ffmpeg' | 'whisper'
export type EngineRecord = {
  id: string
  section: EngineSection
  name: string
  packages: string[]
  versionPackages?: string[]
  versionLabel?: string
  runtime: 'web' | 'windows' | 'shared'
  mode: 'bundled' | 'optional'
  statusKey?: EngineStatusKey
  role: string
  inputs: string[]
  outputs: string[]
  license: string
  files?: string[]
  prefixes?: string[]
  note?: string
}

export const engineSections: Record<EngineSection, string> = {
  image: 'الصور والتصميم', pdf: 'PDF والكتب', media: 'الصوت والفيديو', documents: 'المستندات والجداول',
  archive: 'الأرشيفات والخطوط', design: 'الهندسة والنماذج والخرائط', data: 'البيانات والبريد', native: 'محركات Windows الاختيارية',
}

// This is an implementation inventory, not a marketing list: every entry maps to a
// package/file path used by the conversion code. Formats are examples of the actual
// conversion routes, not a promise that every variant of a format is supported.
export const engineInventory: EngineRecord[] = [
  {id:'canvas',section:'image',name:'Canvas وواجهات المتصفح',packages:['Web APIs'],runtime:'shared',mode:'bundled',role:'التحجيم والتدوير والقص والمعاينة والتصدير الأساسي للصور، ورسم صفحات PDF والنصوص.',inputs:['PNG','JPEG','GIF','WebP','SVG','PDF'],outputs:['PNG','JPEG','WebP','PDF'],license:'جزء من المتصفح'},
  {id:'imagemagick-wasm',section:'image',name:'ImageMagick WebAssembly',packages:['@imagemagick/magick-wasm'],runtime:'web',mode:'bundled',role:'فك وترميز الصور المتخصصة وضبط DPI والبيانات الوصفية وضغط PNG.',inputs:['أكثر من 100 امتداد صورة مسجل','PSD','TIFF','EXR','JP2','TGA'],outputs:['PNG','JPEG','WebP','TIFF','BMP','SVG','صيغ صور إضافية'],license:'Apache-2.0',files:['magick.js','magick.wasm'],note:'يُحمّل عند الحاجة؛ ملفات WASM موجودة محليًا ولا يُستخدم CDN.'},
  {id:'libheif',section:'image',name:'libheif-js',packages:['libheif-js'],runtime:'web',mode:'bundled',role:'فك صور HEIC وHEIF داخل المتصفح عند تعذّر فكها بواجهات النظام.',inputs:['HEIC','HEIF'],outputs:['تُحوّل إلى صيغ الصور الشائعة'],license:'LGPL-3.0',files:['heif.js'],note:'مكتبة LGPL مرفقة؛ راجع الإشعارات المصدرية قبل إعادة التوزيع.'},
  {id:'libraw',section:'image',name:'LibRaw WebAssembly',packages:['libraw-wasm'],runtime:'web',mode:'bundled',role:'قراءة صور الكاميرات الخام وتحويل بياناتها إلى صورة قابلة للمعالجة.',inputs:['CR2','CR3','NEF','ARW','DNG','RAW وصيغ كاميرات أخرى'],outputs:['PNG','JPEG','WebP'],license:'ISC',prefixes:['libraw/']},
  {id:'vision',section:'image',name:'ONNX Runtime Web · نماذج محلية',packages:['onnxruntime-web','@rmbg/model-u2netp','webgpu-video-upscaler'],runtime:'web',mode:'bundled',role:'عزل العنصر لإزالة الخلفية وتحسين دقة الصورة محليًا ×2 أو ×4.',inputs:['PNG','JPEG','WebP'],outputs:['PNG','JPEG','WebP'],license:'ONNX Runtime: MIT · U²-Netp: Apache-2.0 · نموذج ESRGAN: راجع إشعار النموذج المرفق',files:['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','u2netp.onnx','general-x4v3.fp32.onnx'],note:'ملفات النماذج كبيرة نسبيًا وتُحمّل عند تفعيل إزالة الخلفية الذكية أو تحسين الدقة.'},
  {id:'imagetracer',section:'image',name:'ImageTracerJS',packages:['imagetracerjs'],runtime:'web',mode:'bundled',role:'تتبّع ألوان الصورة النقطية وإنشاء مسارات SVG.',inputs:['PNG','JPEG','WebP'],outputs:['SVG'],license:'Unlicense',files:['trace.js']},
  {id:'pdfjs',section:'pdf',name:'PDF.js',packages:['pdfjs-dist'],runtime:'web',mode:'bundled',role:'قراءة النص القابل للنسخ وعرض الصفحات وتحويل صفحات PDF إلى صور تمهيدًا لـ OCR.',inputs:['PDF'],outputs:['TXT','JPG','PNG','WebP','صور صفحات لـ OCR'],license:'Apache-2.0',files:['pdf.min.mjs','pdf.worker.min.mjs'],prefixes:['cmaps/','standard_fonts/']},
  {id:'pdflib',section:'pdf',name:'pdf-lib',packages:['pdf-lib'],runtime:'web',mode:'bundled',role:'إنشاء PDF ودمج الصفحات وترتيبها وإضافة العلامة المائية والأرقام ودمج الصور.',inputs:['PDF','JPG','PNG','WebP'],outputs:['PDF'],license:'MIT',files:['pdf-lib.js']},
  {id:'qpdf',section:'pdf',name:'qpdf WebAssembly',packages:['@mssio/qpdf-wasm'],runtime:'web',mode:'bundled',role:'ضغط PDF دون فقد بنيوي، تشفير AES-256، وتقسيم الصفحات إلى ZIP.',inputs:['PDF'],outputs:['PDF','ZIP'],license:'Apache-2.0',prefixes:['qpdf/']},
  {id:'tesseract',section:'pdf',name:'Tesseract.js · OCR',packages:['tesseract.js','tesseract.js-core','@tesseract.js-data/ara','@tesseract.js-data/eng'],runtime:'web',mode:'bundled',role:'استخراج النصوص محليًا من الصور والصفحات الممسوحة؛ بيانات العربية والإنجليزية مضمنة.',inputs:['صور','PDF ممسوح'],outputs:['TXT'],license:'المحرك: Apache-2.0 · بيانات اللغات: MIT',files:['worker.min.js','tesseract-core.wasm.js','tesseract-core-simd.wasm.js','tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js','ara.traineddata.gz','eng.traineddata.gz']},
  {id:'ffmpeg-wasm',section:'media',name:'FFmpeg WebAssembly',packages:['@ffmpeg/core'],runtime:'web',mode:'bundled',role:'تحويل الصوت والفيديو والقص واستخراج الصوت والإطارات في المتصفح.',inputs:['MP4','MKV','MOV','WebM','AVI','MP3','WAV','صيغ وسائط أخرى'],outputs:['MP4','MKV','WebM','MP3','WAV','OGG','AAC','صور وإطارات'],license:'GPL-2.0-or-later (حزمة @ffmpeg/core)',files:['ffmpeg/ffmpeg-core.js','ffmpeg/ffmpeg-core.wasm'],note:'نحو 31 MB من ملفات المحرك، تُحمّل محليًا عند تشغيل أول تحويل وسائط في الجلسة.'},
  {id:'ffmpeg-native',section:'media',name:'FFmpeg الأصلي 9.1',packages:['Gyan FFmpeg essentials build'],runtime:'windows',mode:'optional',statusKey:'ffmpeg',role:'ترميز الوسائط الكبيرة ومرمّزات GPU واستخراج مسارات الترجمة وتجهيز الصوت لـ Whisper.',inputs:['صوت وفيديو','فيديو لاستخراج SRT/ASS/VTT'],outputs:['صوت وفيديو','SRT','ASS','VTT','TXT عبر Whisper'],license:'بناء GPL؛ تتضمن الحزمة LICENSE من الموزّع',note:'تنزيل اختياري من إعدادات التطبيق مرة واحدة؛ حجمه يختلف حسب إصدار حزمة Windows.'},
  {id:'whisper-runtime',section:'media',name:'Whisper.net + runtime x64',packages:['Whisper.net','Whisper.net.Runtime.NoAvx'],versionLabel:'1.9.1',runtime:'windows',mode:'bundled',role:'تشغيل تفريغ الكلام محليًا دون رفع التسجيلات؛ يدعم العربية والإنجليزية.',inputs:['صوت','فيديو'],outputs:['TXT'],license:'MIT',note:'المشغّل مضمّن في تطبيق Windows؛ يحتاج ملف النموذج الاختياري أدناه.'},
  {id:'whisper-model',section:'media',name:'Whisper tiny · نموذج محلي',packages:['whisper.cpp ggml-tiny'],runtime:'windows',mode:'optional',statusKey:'whisper',role:'أوزان التعرف على الكلام للتفريغ المحلي، مع اكتشاف اللغة أو اختيار العربية/الإنجليزية.',inputs:['صوت','فيديو'],outputs:['TXT'],license:'MIT (نموذج OpenAI Whisper)',note:'تنزيل يقارب 75 MB، مع التحقق من بصمة الملف قبل التثبيت.'},
  {id:'xlsx',section:'documents',name:'SheetJS · قراءة وكتابة الجداول',packages:['@e965/xlsx'],runtime:'web',mode:'bundled',role:'قراءة الورقة الأولى وتحويل الجداول والبيانات المنظمة بين الصيغ.',inputs:['XLS','XLSX','XLSB','XLSM','ODS','CSV','TSV','JSON'],outputs:['XLSX','XLS','ODS','CSV','TSV','JSON','PDF','HTML','TXT'],license:'Apache-2.0',files:['xlsx.mjs','cpexcel.full.mjs'],note:'يغطي وظيفة مشابهة لـ ExcelDataReader؛ لا يضيف محرك .NET آخر ولا ينفّذ وحدات ماكرو.'},
  {id:'markdown',section:'documents',name:'Marked · Markdown',packages:['marked'],runtime:'web',mode:'bundled',role:'تحويل Markdown إلى HTML مع عناوين وقوائم وجداول وروابط GFM، مع تعطيل HTML الخام والصور الخارجية.',inputs:['MD','Markdown'],outputs:['HTML'],license:'MIT',files:['marked.js'],note:'أُضيف بدل محرك Markdig ثقيل أو تكراري: حزمة JavaScript صغيرة تلائم مسار المتصفح الحالي.'},
  {id:'7zip',section:'archive',name:'7-Zip WebAssembly',packages:['7z-wasm'],runtime:'web',mode:'bundled',role:'إنشاء ZIP و7Z وTAR وفتح الأرشيفات المدعومة لإعادة تغليفها.',inputs:['ZIP','7Z','RAR للقراءة','TAR','GZ','BZ2','XZ وصيغ أرشيف مدعومة'],outputs:['ZIP','7Z','TAR'],license:'LGPL-2.1-or-later مع قيد unRAR على ملفات فك RAR',files:['7zz.js','7zz.wasm'],note:'فك RAR للقراءة فقط؛ لا توجد كتابة أرشيف RAR. يلزم احترام قيد unRAR ومرفق الرخصة.'},
  {id:'fonts',section:'archive',name:'fonteditor-core + WOFF2',packages:['fonteditor-core'],runtime:'web',mode:'bundled',role:'تحويل الخطوط بين TTF وWOFF وWOFF2 وEOT؛ قراءة OTF والتحويل إلى TTF.',inputs:['TTF','OTF','WOFF','WOFF2','EOT'],outputs:['TTF','WOFF','WOFF2','EOT'],license:'MIT',files:['fonts.js','woff2.wasm']},
  {id:'libredwg',section:'design',name:'LibreDWG WebAssembly',packages:['@mlightcad/libredwg-web'],runtime:'web',mode:'bundled',role:'قراءة DWG وتحويله إلى DXF أو SVG.',inputs:['DWG'],outputs:['DXF','SVG'],license:'GPL-3.0',files:['cad/dwg.js','wasm/libredwg-web.js','libredwg-web.wasm'],note:'مرخّص GPL-3.0؛ راجع واجبات المصدر المقابل قبل إعادة توزيع التطبيق.'},
  {id:'dxf',section:'design',name:'dxf parser',packages:['dxf'],runtime:'web',mode:'bundled',role:'قراءة DXF النصي ورسمه بصيغة SVG.',inputs:['DXF'],outputs:['SVG'],license:'MIT',files:['dxf.js']},
  {id:'three',section:'design',name:'Three.js loaders/exporters',packages:['three'],runtime:'web',mode:'bundled',role:'تحويل نماذج 3D وقراءة OBJ/STL/PLY/3MF/FBX/glTF/GLB وكتابة صيغ التصدير.',inputs:['OBJ','STL','PLY','3MF','FBX','GLTF','GLB'],outputs:['OBJ','STL','PLY','3MF','GLTF','GLB'],license:'MIT',files:['model3d.js']},
  {id:'maps',section:'design',name:'محولات الخرائط وShapefile',packages:['@tmcw/togeojson','@placemarkio/tokml','shapefile'],runtime:'web',mode:'bundled',role:'قراءة وكتابة GeoJSON وGPX وKML وKMZ وCSV وShapefile داخل ZIP مع تحقق WGS 84.',inputs:['GeoJSON','GPX','KML','KMZ','CSV','ZIP/SHP'],outputs:['GeoJSON','JSON','GPX','KML','KMZ','CSV','XLSX','ZIP/SHP'],license:'BSD-2-Clause · MIT · BSD-3-Clause (حسب الحزمة)',note:'إعادة الإسقاط غير متاحة؛ Shapefile الإدخال يتطلب ملف PRJ بإسقاط WGS 84.'},
  {id:'structured',section:'data',name:'محللات البيانات والبريد',packages:['yaml','smol-toml','postal-mime','@xmldom/xmldom'],runtime:'shared',mode:'bundled',role:'تحويل YAML/TOML/XML/JSON/JSONL/CSV/TSV/vCard وقراءة EML واستخراج مرفقاته.',inputs:['JSON','JSONL','YAML','TOML','XML','CSV','TSV','VCF','EML'],outputs:['JSON','JSONL','YAML','TOML','XML','CSV','TSV','VCF','PDF','HTML','TXT','ZIP'],license:'تراخيص مفتوحة متعددة؛ راجع licenses.txt لكل تبعية',note:'يستخدم التطبيق محللات متخصصة بدل تشغيل محرك ExcelDataReader أو MailKit مكرر.'},
  {id:'magick-net',section:'native',name:'Magick.NET-Q8-x64',packages:['Magick.NET-Q8-x64'],versionLabel:'15.1.2',runtime:'windows',mode:'bundled',role:'كتابة HEIC على Windows عند توفر ملف أصلي محلي.',inputs:['PNG وسيط'],outputs:['HEIC'],license:'Apache-2.0',note:'مكتبة .NET مضمنة؛ لا يظهر لها تنزيل اختياري منفصل.'},
  {id:'libreoffice',section:'native',name:'LibreOffice 26.8.3',packages:['LibreOffice'],runtime:'windows',mode:'optional',statusKey:'office',role:'تحويل مستندات Office القديمة والحفاظ على التخطيط عند طلب ذلك.',inputs:['DOC','PPT','PPS','DOT','DOCM','PPTM','XLS','XLSX','ODT','ODS'],outputs:['PDF','DOCX','DOC','PPTX','ODT','ODS','HTML','TXT','EPUB'],license:'MPL-2.0 / LGPL-3.0-or-later حسب المكوّن',note:'تنزيل اختياري باستخراج إداري محلي دون تثبيت النظام؛ تظهر الصيغ غير المتاحة على المتصفح كغير مدعومة.'},
]

export type EngineManifest = {totalBytes: number; assets: Record<string, number>; versions: Record<string, string>}
export function engineBytes(engine: EngineRecord, manifest?: EngineManifest) {
  if (!manifest) return 0
  const direct = engine.files || []
  const prefixes = engine.prefixes || []
  return Object.entries(manifest.assets).reduce((sum,[file,size]) => sum + (direct.includes(file) || prefixes.some(prefix => file.startsWith(prefix)) ? size : 0),0)
}
