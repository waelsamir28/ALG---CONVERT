import type { Tool, SourceFile, Job } from './model'
import { tools, uid } from './model'

const words = (s: string) => s.trim().split(/\s+/)
export const raw = words('raw 3fr arw bay cr2 cr3 crw dcr dng erf fff iiq k25 kdc mdc mef mos mrw nef nrw orf pef raf rmf rw2 rwl sr2 srf srw x3f')
export const pictures = words('jpg png webp avif heic heif bmp tiff ico svg psd gif jxl apng tga jp2 jng jps pcx exr hdr cur dds psb xcf mng pnm pbm pgm ppm pam qoi wbmp xbm xpm dcm fits mat ase aseprite art avs cal cals cin cut dcx dpx dxt1 dxt5 farbfeld fts hrz icb icn icon ipl j2c j2k jpc miff mpo mtv otb palm pcd pct pfm pgx pict pix ptif ras rgf rla rle sgi sixel sun vda vicar viff vst wpg xv svgz').concat(raw)
export const videos = words('mp4 mkv avi mov webm m4v mpeg mpg wmv flv f4v 3gp 3g2 ts mts m2ts divx m2v mxf asf vob ogv rm rmvb amv dv mjpeg mjpg h264 hevc h265 av1 ivf y4m nsv nut swf m1v m2p m2t mod tod 264 265 3gpp 3gpp2 mpegts mk3d')
export const audio = words('mp3 wav aac flac ogg m4a opus wma aif aiff alac mka oga ac3 eac3 mp2 amr ape aifc au caf dts dtshd m4b m4r ra snd spx tta voc wv wavpack a52 mpa mpc mp1 mpga adts truehd tak gsm')
export const sheets = words('xlsx xls csv xlsb xlsm xml ods dif dbf slk numbers fods tsv xlt xltx xltm prn')
export const texts = words('txt html md rtf docx pptx odt odp epub mobi azw3 fb2 xhtml xml json log yaml yml tex srt vtt ass ini')
const office = words('doc ppt pps ppsx dot dotx pot potx docm pptm')
const archives = words('zip rar 7z tar tgz bz2 gz xz bzip2 lzma cpio cab arj apk deb rpm wim iso dmg vhd vhdx xar lzh lha z txz tbz tbz2 squashfs jar war aab xpi lzma86 swm esd ar chm zst')
const fonts = words('ttf otf woff woff2 eot')
const drawings = words('dxf dwg stl obj')
const maps = words('gpx kml geojson')
const aliases: Record<string, string> = { jpeg: 'jpg', jfif: 'jpg', jpe: 'jpg', tif: 'tiff', markdown: 'md', htm: 'html', wave: 'wav' }
export const groups: Record<string, string[]> = {
  image: pictures, video: videos, audio, document: ['pdf', ...texts, ...office, ...sheets], archive: archives, font: fonts, drawing: drawings, map: maps,
}
export const groupTitles: Record<string, string> = {
  image: 'الصور والتصميم', video: 'الفيديو', audio: 'الصوت', document: 'المستندات والكتب',
  archive: 'الأرشيفات', font: 'الخطوط', drawing: 'الرسومات والنماذج', map: 'الخرائط',
}
const lookup = new Map(Object.entries(groups).flatMap(([key, list]) => list.map(ext => [ext, key] as const)))
export const group = (ext: string) => lookup.get(ext) || 'other'
export const normalize = (ext: string) => aliases[ext.toLowerCase()] || ext.toLowerCase()
export const extension = (name: string) => normalize(name.includes('.') ? name.split('.').pop()! : '')
export const baseName = (name: string) => name.replace(/\.[^.]+$/, '')
export const sanitize = (name: string) => name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim().slice(0, 170) || 'ALG-Convert'

export const imageTargets = words('jpg png webp pdf svg ico avif bmp tiff gif psd jxl tga jp2 dds exr pcx qoi ppm xpm')
export const audioTargets = words('mp3 wav aac flac ogg m4a opus wma aiff ac3')
export const videoTargets = words('mp4 mkv avi mov webm gif mpeg flv ogv')
export const docTargets = words('pdf txt docx md html rtf epub')
const archiveTargets = words('zip 7z tar')
const tableTargets = words('xlsx xls csv ods xlsb tsv html json pdf txt dbf')
export const outputChoices = Array.from(new Set([...imageTargets, ...audioTargets, ...videoTargets, ...docTargets, ...archiveTargets, ...tableTargets, 'ttf', 'woff', 'woff2', 'dxf', 'obj', 'stl', ...maps]))
export const shortTools: Tool[] = ['compress', 'cutout', 'rotate', 'merge', 'ocr','audio','frame','long','number','archive']

export function targets(ext: string, tool: Tool = 'convert', native = false): string[] {
  const kind = group(ext)
  const pdf = ext === 'pdf'
  const image = kind === 'image'
  const video = kind === 'video'
  const sound = kind === 'audio'
  if (tool === 'archive') return archiveTargets
  if (tool === 'compress') {
    const direct = (image && imageTargets.includes(ext) && ext !== 'svg') || pdf || (video && videoTargets.includes(ext)) || (sound && audioTargets.includes(ext))
    return direct ? [ext, 'zip'] : ['zip']
  }
  if (tool === 'merge') return pdf || image ? ['pdf'] : []
  if (tool === 'ocr') return pdf || image ? ['txt'] : []
  if (tool === 'frame') return video ? ['jpg', 'png'] : []
  if (tool === 'audio') return video || sound ? audioTargets : []
  if (tool === 'trim') return video ? videoTargets : sound ? audioTargets : []
  if (tool === 'video') return video || ext === 'gif' ? videoTargets : []
  if (tools[tool].category === 'pdf') {
    if (!pdf) return []
    if (tool === 'long') return ['jpg', 'png', 'webp']
    return [tool === 'split' ? 'zip' : 'pdf']
  }
  if (tool !== 'convert' && (tools[tool].category === 'images' ? !image : kind !== tool)) return []
  if (image) {
    if (tool === 'trace') return ['svg']
    if (tool === 'cutout') return ['png', 'webp']
    const list = native ? [...imageTargets, 'heic'] : imageTargets
    if (tool !== 'convert' && tool !== 'image') return list.filter(t => !['pdf', 'svg'].includes(t))
    return ext === 'gif' ? [...list, 'mp4', 'webm', 'txt'] : [...list, 'txt']
  }
  if (pdf) return ['jpg', 'png', 'txt', 'docx', 'webp', 'md', 'html', 'pdf']
  if (video) return [...videoTargets, ...audioTargets, 'jpg', 'png']
  if (sound) return audioTargets
  if (sheets.includes(ext)) return tableTargets
  if (ext === 'json') return [...docTargets, 'xlsx', 'csv']
  if (native && (office.includes(ext) || ['pptx', 'docx', 'odt', 'odp'].includes(ext))) {
    if (/^(pp|pot|odp)/.test(ext)) return words('pdf pptx ppt odp')
    return words('pdf docx doc txt rtf odt html epub')
  }
  if (office.includes(ext)) return []
  if (texts.includes(ext)) return docTargets
  if (kind === 'archive') return archiveTargets
  if (kind === 'font') return words('ttf woff woff2 eot')
  if (ext === 'dwg') return ['dxf', 'svg']
  if (ext === 'dxf') return ['svg']
  if (kind === 'drawing') return [ext === 'stl' ? 'obj' : 'stl']
  if (kind === 'map') return maps.filter(t => t !== ext)
  return []
}

export const common = (sets: string[][]) => (sets[0] || []).filter(ext => sets.every(set => set.includes(ext)))
export function newJob(file: SourceFile, tool: Tool, target: string | undefined, native: boolean): Job {
  const ext = extension(file.name)
  const list = targets(ext, tool, native)
  const keep = ['compress', 'trim', 'crop', 'pixel', 'rotate', 'resize'].includes(tool)
  const preferred = target || (keep && list.includes(ext) ? ext : list.find(t => t !== ext) || list[0])
  const supported = list.includes(preferred)
  return {
    id: uid(), file, target: supported ? preferred : list[0] || '', progress: 0, status: supported ? 'ready' : 'error', incompatible: !supported,
    error: supported ? undefined : target && list.length ? 'اختر صيغة متوافقة مع الملف' : office.includes(ext) && !native ? 'يتطلب هذا المستند محرك LibreOffice في تطبيق Windows' : 'صيغة غير مدعومة لهذه العملية',
  }
}

const mime: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml',
  ico: 'image/x-icon', bmp: 'image/bmp', tiff: 'image/tiff', heic: 'image/heic', pdf: 'application/pdf',
  mp3: 'audio/mpeg', aac: 'audio/aac', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', avi: 'video/x-msvideo',
  mkv: 'video/x-matroska', mov: 'video/quicktime', webm: 'video/webm', zip: 'application/zip', txt: 'text/plain', html: 'text/html',
  csv: 'text/csv', md: 'text/markdown', json: 'application/json', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
export const contentType = (target: string) => mime[target] || 'application/octet-stream'
export function fromMime(type: string) {
  return Object.keys(mime).find(key => mime[key] === type) || ({image: 'png', video: 'mp4', audio: 'mp3', text: 'txt'} as Record<string, string>)[type.split('/')[0]] || ''
}
export function mediaArgs(ext: string, to: string, opts: import('./model').Options) {
  const args = ['-v', 'error']
  if (opts.start) args.push('-ss', String(opts.start))
  args.push('-i', `input.${ext}`)
  if (opts.duration) args.push('-t', String(opts.duration))
  if (opts.strip) args.push('-map_metadata', '-1', '-map_chapters', '-1')
  if (['jpg', 'png'].includes(to)) args.push('-frames:v', '1')
  else if (audioTargets.includes(to)) {
    args.push('-vn')
    if (['mp3', 'aac', 'm4a', 'wma'].includes(to)) args.push('-b:a', `${Math.round(64 + opts.quality * 2.56)}k`)
    if (to === 'ogg') args.push('-c:a', 'libvorbis', '-ar', '44100', '-q:a', String(Math.round(opts.quality / 10)))
    if (to === 'opus') args.push('-c:a', 'libopus', '-ar', '48000', '-b:a', `${Math.round(32 + opts.quality * 1.6)}k`)
  } else if (to === 'gif') args.push('-vf', 'fps=12,scale=min(900\\,iw):-1:flags=lanczos', '-an')
  else if (to === 'mpeg') args.push('-r','25','-c:v','mpeg2video')
  else if (['mp4', 'mkv', 'mov', 'webm'].includes(to)) {
    const encoder = to === 'webm' ? 'libvpx-vp9' : opts.codec
    // Keep the even-dimension padding path-free: the Windows bridge rejects '/' in arguments.
    args.push('-vf', 'pad=ceil(iw*0.5)*2:ceil(ih*0.5)*2', '-pix_fmt', 'yuv420p', '-c:v', encoder, '-crf', String(Math.round(46 - opts.quality * 0.3)))
    if (encoder === 'libx264' || encoder === 'libx265') args.push('-preset', 'veryfast')
    if (encoder === 'libx265') args.push('-x265-params', 'pools=none:frame-threads=1:wpp=0')
    if (encoder === 'libaom-av1') args.push('-cpu-used', '8')
    args.push('-c:a', to === 'webm' ? 'libopus' : 'aac')
  }
  args.push(`output.${to}`)
  return args
}