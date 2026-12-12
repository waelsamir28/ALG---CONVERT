import type { Options, InputFile } from './model'
import { extension, raw } from './formats'

export const engineRoot = new URL('./engines/', document.baseURI).href
export const load = <T,>(name: string): Promise<T> => import(/* @vite-ignore */ engineRoot + name)
export type Progress = (fraction: number) => void

export function runWorker(engine: string, data: object, onProgress: Progress, signal?: AbortSignal) {
  return new Promise<Blob>((resolve, reject) => {
    signal?.throwIfAborted()
    const worker = new Worker('./convert.worker.js', {type: 'module'})
    function abort() { finish(); reject(new DOMException('تم إلغاء التحويل', 'AbortError')) }
    function finish() { worker.terminate(); signal?.removeEventListener('abort', abort) }
    signal?.addEventListener('abort', abort, {once: true})
    worker.onmessage = ({data}) => {
      if (data.progress !== undefined) { onProgress(data.progress); return }
      finish()
      if (data.error) reject(new Error(data.error))
      else resolve(data.blob)
    }
    worker.onerror = () => { finish(); reject(new Error('تعذّر تحميل المحرك المحلي. تأكّد من وجود حزمة المحركات.')) }
    worker.postMessage({engine, ...data})
  })
}
export function canvas(width: number, height: number) {
  if (!width || !height || width > 32767 || height > 32767 || width * height > 96000000) throw new Error('تجاوزت الصورة الحد الأقصى للأبعاد. اختر عدد صفحات أقل.')
  const el = document.createElement('canvas')
  el.width = width; el.height = height
  return el
}
export function canvasBlob(el: HTMLCanvasElement, mime = 'image/png', quality = 90) {
  return new Promise<Blob>((resolve, reject) => el.toBlob(blob => blob ? resolve(blob) : reject(new Error('تعذّر تصدير الصورة.')), mime, quality / 100))
}
export function blobOf(data: Uint8Array, type?: string) { return new Blob([new Uint8Array(data)], {type}) }

export async function processImage(file: InputFile, to: string, opts: Options, compress: boolean, progress: Progress, signal?: AbortSignal) {
  const ext = extension(file.name)
  let source: Blob = file
  if (ext === 'svg') {
    const image = new Image()
    const url = URL.createObjectURL(file.slice(0, file.size, 'image/svg+xml'))
    try {
      image.src = url
      await image.decode()
      const el = canvas(image.naturalWidth || 1024, image.naturalHeight || 1024)
      el.getContext('2d')!.drawImage(image, 0, 0, el.width, el.height)
      source = await canvasBlob(el)
    } finally { URL.revokeObjectURL(url) }
  }
  return runWorker('picture', {file: source, ext, to, opts, isRaw: raw.includes(ext), compress}, progress, signal)
}