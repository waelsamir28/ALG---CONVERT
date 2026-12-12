import { zip } from 'fflate'
import { baseName, contentType, extension, group, mediaArgs, sanitize, targets } from './formats'
import type { Options, RecordItem, Tool, SourceFile } from './model'
import { uid } from './model'
import { desktop, readNative, rpc, saveNative, type NativeFile } from './native'
import { db, grant, writeUnique } from './storage'
import { processImage, runWorker, type Progress } from './processing'
import { modifyPDF, pdfPicture, recognize } from './pdf'
import { convertDocument } from './documents'
import { mapFile, modelFile } from './geometry'

async function engine(sources: SourceFile[], to: string, tool: Tool, opts: Options, progress: Progress, signal?: AbortSignal) {
  const [first] = sources
  const ext = extension(first.name)
  const kind = group(ext)
  if (sources.some(f => !targets(extension(f.name), tool, desktop).includes(to))) throw new Error('صيغة غير متوافقة مع هذا الملف.')
  const repack = tool === 'archive' || (to === 'zip' && tool === 'compress') || kind === 'archive'
  const media = kind === 'video' || kind === 'audio' || (ext === 'gif' && (tool === 'video' || ['mp4','webm'].includes(to)))
  // Hand off native-to-native jobs by token, without making copies in the WebView heap.
  if (desktop && first.token && !repack) {
    if (kind === 'document' && (opts.layout || !targets(ext).includes(to)) && ext !== 'pdf') {
      return rpc<NativeFile>('engine', {token: first.token, engine: 'office', to})
    }
    if (media && (first.size > 100 * 1024 * 1024 || opts.codec !== 'libx264')) {
      return rpc<NativeFile>('engine', {token: first.token, engine: 'ffmpeg', args:mediaArgs(ext,to,opts), to})
    }
  }
  const files = await Promise.all(sources.map(readNative))
  const [file] = files
  if (repack) {
    return runWorker('archive', {files, ext, to, repack: kind === 'archive' && tool !== 'archive' && tool !== 'compress'}, progress, signal)
  }
  if (!file.size) throw new Error('الملف فارغ.')
  if (tool === 'ocr' || (kind === 'image' && to === 'txt')) return recognize(file, opts, progress, signal)
  if (tool === 'merge' || (ext === 'pdf' && ['zip','pdf'].includes(to)) || (kind === 'image' && to === 'pdf')) return modifyPDF(files, tool, opts, progress, signal)
  if (ext === 'pdf' && ['jpg','png','webp'].includes(to)) return pdfPicture(file, to, opts, progress, signal)
  if (media) {
    const args = mediaArgs(ext, to, opts)
    if (opts.codec !== 'libx264' && ['mp4','mkv','mov'].includes(to)) throw new Error('يتطلب هذا الترميز محرك FFmpeg في تطبيق Windows.')
    return runWorker('media', {file, ext, to, args}, progress, signal)
  }
  if (kind === 'image') {
    if (to === 'heic' && file.token) {
      const png = await processImage(file, 'png', opts, false, progress, signal)
      const token = await saveNative(file,'input.png',png,false,true)
      return rpc<NativeFile>('engine', {token, engine: 'heic', to, quality:opts.quality})
    }
    return processImage(file, to, opts, tool === 'compress', progress, signal)
  }
  if (kind === 'document') return convertDocument(file, to, opts.pages, progress, signal)
  if (kind === 'map') return mapFile(file, ext, to)
  if (ext === 'obj' || ext === 'stl') return modelFile(file, to)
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
  progress(5)
  const result = await engine(files, to, tool, opts, progress, signal)
  if (!result.size) throw new Error('لم ينتج التحويل بيانات صالحة.')
  signal?.throwIfAborted()
  progress(97)
  const blob = result instanceof Blob ? result.slice(0, result.size, contentType(to)) : undefined
  const title = opts.name.trim() ? opts.name.trim() + (index ? `-${index+1}` : '') : baseName(file.name) + (tool === 'merge' ? '-merged' : '')
  let name = `${sanitize(title)}.${to}`
  let path: string | undefined
  if (desktop && file.token) {
    path = await saveNative(file, name, result, !!watch)
    name = path.split('\\').pop() || name
  } else if (!desktop && folder && blob) {
    const dir = typeof folder === 'string' ? await (await db()).get('location', 'save') : folder
    if (!dir) throw new Error('أعد تحديد مجلد الحفظ في الإعدادات.')
    await grant(dir)
    name = await writeUnique(dir, name, blob)
  }
  progress(100)
  return { id: uid(), name, input: files.length > 1 ? `${file.name} +${files.length-1}` : file.name, bytes: result.size, originalSize: files.reduce((s,f) => s + f.size, 0), date: Date.now(), from, to, path, blob: path ? undefined : blob }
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
export async function pool<T>(jobs: T[], limit: number, run: (item: T, index: number) => Promise<void>, signal?: AbortSignal) {
  let next = 0
  await Promise.all(Array.from({length: Math.min(jobs.length, limit)}, async () => {
    while (next < jobs.length && !signal?.aborted) {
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