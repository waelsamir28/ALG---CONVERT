import { zip } from 'fflate'
import { baseName, contentType, emailFormats, extension, group, mediaArgs, modelFormats, sanitize, sheets, structuredFormats, structuredTargets, subtitleFormats, targets } from './formats'
import type { Options, RecordItem, Tool, SourceFile } from './model'
import { uid } from './model'
import { desktop, readNative, rpc, saveNative, type NativeFile } from './native'
import { db, grant, writeUnique } from './storage'
import { processImage, runWorker, type Progress } from './processing'
import { extractPdfImages, modifyPDF, pdfPicture, pdfSourceKey, recognize } from './pdf'
import { pdfWord } from './word'
import { convertDocument } from './documents'
import { mapFile } from './geometry'
import { mediaDuration } from './media'
import { structuredFile } from './structured'
import { subtitleFile } from './subtitles'
import { convertEmail } from './email'
import { pdfSlides } from './presentation'

async function engine(sources: SourceFile[], to: string, tool: Tool, opts: Options, progress: Progress, signal?: AbortSignal) {
  const [first] = sources
  const ext = extension(first.name)
  const kind = group(ext)
  if (sources.some(f => !targets(extension(f.name), tool, desktop).includes(to))) throw new Error('صيغة غير متوافقة مع هذا الملف.')
  const repack = tool === 'archive' || (to === 'zip' && tool === 'compress') || (kind === 'archive' && tool !== 'map')
  const mapConversion = tool === 'map' || kind === 'map'
  const media = kind === 'video' || kind === 'audio' || (ext === 'gif' && (tool === 'video' || ['mp4','webm'].includes(to)))
  // Hand off native-to-native jobs by token, without making copies in the WebView heap.
  if (desktop && first.token && !repack) {
    if (kind === 'video' && ['srt','ass','vtt'].includes(to)) {
      const codec=to==='vtt'?'webvtt':to
      const args=['-v','error',...(opts.start?['-ss',String(opts.start)]:[]),'-i',`input.${ext}`,...(opts.duration?['-t',String(opts.duration)]:[]),'-map','0:s:0','-c:s',codec,`output.${to}`]
      return rpc<NativeFile>('engine',{token:first.token,engine:'ffmpeg',args,to},undefined,signal)
    }
    if (media && to === 'txt') return rpc<NativeFile>('engine', {token:first.token, engine:'transcribe', to, language:opts.speech},undefined,signal)
    if (media && (first.size > 100 * 1024 * 1024 || opts.codec !== 'libx264' || opts.maxMB > 0 || opts.gpu !== 'cpu')) {
      return rpc<NativeFile>('engine', {token:first.token, engine:'ffmpeg', args:mediaArgs(ext,to,opts), fallbackArgs:mediaArgs(ext,to,{...opts,gpu:'cpu'}), maxMB:opts.maxMB, to},undefined,signal)
    }
    if (kind === 'document' && (opts.layout || !targets(ext).includes(to)) && ext !== 'pdf') {
      return rpc<NativeFile>('engine', {token: first.token, engine: 'office', to})
    }
    if (media && (first.size > 100 * 1024 * 1024 || opts.codec !== 'libx264')) {
      return rpc<NativeFile>('engine', {token: first.token, engine: 'ffmpeg', args:mediaArgs(ext,to,opts), to})
    }
  }
  const files = await Promise.all(sources.map(readNative))
  const [file] = files
  if(tool==='pdfImages')return extractPdfImages(files.map((blob,index)=>({blob,sourceKey:pdfSourceKey(sources[index]),name:sources[index].name})),opts.imageSelection,progress,signal)
  if (repack) {
    return runWorker('archive', {files, ext, to, repack: kind === 'archive' && tool !== 'archive' && tool !== 'compress'}, progress, signal)
  }
  if (!file.size) throw new Error('الملف فارغ.')
  if (tool === 'rename') return file
  if (mapConversion) return mapFile(file,ext,to)
  if (emailFormats.includes(ext)) return convertEmail(file,to,signal)
  if (subtitleFormats.includes(ext)) return subtitleFile(file,ext,to)
  if (modelFormats.includes(ext)) return runWorker('model3d',{file,ext,to},progress,signal)
  if (structuredFormats.includes(ext)||sheets.includes(ext)) {
    if (structuredTargets.includes(to)) return structuredFile(file,ext,to,signal)
    if (structuredFormats.includes(ext)) return convertDocument(file,to,opts.pages,progress,signal)
  }
  if (tool === 'ocr' || (kind === 'image' && to === 'txt')) return recognize(file, opts, progress, signal)
  if (tool === 'merge' || (ext === 'pdf' && ['zip','pdf'].includes(to)) || (kind === 'image' && to === 'pdf')) return modifyPDF(files, tool, opts, progress, signal, to)
  if (ext === 'pdf' && ['jpg','png','webp'].includes(to)) return pdfPicture(file, to, opts, progress, signal)
  if (ext === 'pdf' && to === 'pptx') return pdfSlides(file,opts,progress,signal)
  if (media) {
    const duration = opts.maxMB > 0 ? await mediaDuration(file, first.name) : 0
    const args = mediaArgs(ext, to, opts, duration)
    if (opts.codec !== 'libx264' && ['mp4','mkv','mov'].includes(to)) throw new Error('يتطلب هذا الترميز محرك FFmpeg في تطبيق Windows.')
    return runWorker('media', {file, ext, to, args}, progress, signal)
  }
  if (kind === 'image') {
    if (to === 'heic' && file.token) {
      const png = await processImage(file, 'png', opts, false, progress, signal)
      const temp = await saveNative(file,'input.png',png,false,true)
      const token = typeof temp === 'string' ? temp : temp.path
      return rpc<NativeFile>('engine', {token, engine: 'heic', to, quality:opts.quality})
    }
    return processImage(file, to, opts, tool === 'compress', progress, signal)
  }
  if (ext === 'pdf' && to === 'docx' && opts.wordMode !== 'plain') return pdfWord(file, opts, progress, signal)
  if (ext === 'pdf' && ['txt','docx','epub','md','html','rtf'].includes(to)) return convertDocument(file,to,opts.pages,progress,signal)
  if (kind === 'document') return convertDocument(file, to, opts.pages, progress, signal)
  if (kind === 'drawing' || kind === 'font') return runWorker(kind, {file, ext, to}, progress, signal)
  throw new Error('هذا الملف غير مدعوم.')
}

export async function convert({files, to, tool, opts, progress, watch, folder, signal, index = 0}: {
  files: SourceFile[]; to: string; tool: Tool; opts: Options; progress: Progress; watch?: boolean
  folder?: string | FileSystemDirectoryHandle; signal?: AbortSignal; index?: number
}): Promise<RecordItem> {
  signal?.throwIfAborted()
  const file = files[0]
  const from = extension(file.name)
  const rawName = opts.name.trim()
  const baseNameInput = tool === 'rename' && extension(rawName) === to ? baseName(rawName) : rawName
  const title = baseNameInput ? baseNameInput + (index ? `-${index+1}` : '') : baseName(file.name) + (tool === 'merge' ? '-merged' : tool==='pdfImages' ? '-images' : '')
  let name = `${sanitize(title)}.${to}`
  progress(5)
  if (tool === 'rename' && desktop && file.token) {
    const path = await rpc<string>('rename',{token:file.token,name})
    signal?.throwIfAborted(); progress(100)
    return {id:uid(),name:path.split('\\').pop() || name,input:file.name,bytes:file.size,sourceCount:1,originalSize:file.size,date:Date.now(),from,to,path}
  }
  const result = await engine(files, to, tool, opts, progress, signal)
  if (!result.size) throw new Error('لم ينتج التحويل بيانات صالحة.')
  signal?.throwIfAborted()
  progress(97)
  const blob = result instanceof Blob ? result.slice(0, result.size, contentType(to)) : undefined
  let path: string | undefined, undoToken: string | undefined
  if (desktop && file.token) {
    const saved = await saveNative(file, name, result, !!watch)
    if (typeof saved === 'string') path = saved
    else {path = saved.path; undoToken = saved.undoToken}
    name = path.split('\\').pop() || name
  } else if (!desktop && folder && blob) {
    const dir = typeof folder === 'string' ? await (await db()).get('location', 'save') : folder
    if (!dir) throw new Error('أعد تحديد مجلد الحفظ في الإعدادات.')
    await grant(dir)
    name = await writeUnique(dir, name, blob)
  }
  progress(100)
  return { id: uid(), name, input: files.length > 1 ? `${file.name} +${files.length-1}` : file.name, bytes: result.size, sourceCount:files.length, originalSize: files.reduce((s,f) => s + f.size, 0), date: Date.now(), from, to, path, undoToken, blob: path ? undefined : blob }
}

export async function resultsZip(records: RecordItem[]) {
  const zipData: Record<string, Uint8Array> = Object.create(null)
  for (const item of records) {
    if (!item.blob) continue
    let name = item.name
    let i = 2
    while (name in zipData) name = `${baseName(item.name)} (${i++}).${item.to}`
    zipData[name] = new Uint8Array(await item.blob.arrayBuffer())
  }
  return new Promise<Blob>((resolve, reject) => zip(zipData, {level: 1}, (e, bytes) => {
    if (e) reject(e); else resolve(new Blob([new Uint8Array(bytes)], {type: 'application/zip'}))
  }))
}

// Watch notifications and simultaneous radial drops share the dashboard's worker limit.
let running = 0
const waiting: (() => void)[] = []
export type BatchControl = {
  readonly paused: boolean
  pause: () => void
  resume: () => void
  wait: (signal?: AbortSignal) => Promise<void>
}
export function createBatchControl(): BatchControl {
  let paused = false
  const waiting = new Set<() => void>()
  return {
    get paused() {return paused},
    pause() {paused = true},
    resume() {paused = false; for (const wake of waiting) wake(); waiting.clear()},
    wait(signal) {
      if (!paused || signal?.aborted) return Promise.resolve()
      return new Promise(resolve => {
        const wake = () => {waiting.delete(wake); signal?.removeEventListener('abort',wake); resolve()}
        waiting.add(wake); signal?.addEventListener('abort',wake,{once:true})
      })
    },
  }
}
export async function pool<T>(jobs: T[], limit: number, run: (item: T, index: number) => Promise<void>, signal?: AbortSignal, control?: BatchControl) {
  let next = 0
  await Promise.all(Array.from({length: Math.min(jobs.length, limit)}, async () => {
    while (!signal?.aborted) {
      await control?.wait(signal)
      if (signal?.aborted || next >= jobs.length) break
      const index = next++
      if (running >= limit) await new Promise<void>(resolve => waiting.push(resolve))
      else running++
      try { if (!signal?.aborted) await run(jobs[index], index) }
      finally {
        const resume = waiting.shift()
        if (resume) resume(); else running--
      }
    }
  }))
}