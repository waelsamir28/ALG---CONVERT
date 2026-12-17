import type { InputFile, SourceFile, NativeFile, Settings, Preset, Tool } from './model'
import { uid } from './model'
import { contentType, extension, group, groups, targets, outputChoices, shortTools, type Ranking } from './formats'
import { wheelGeometry, wheelPalette } from './wheel'
import { emblem, wheelIcons } from './wheelIcons'

type WebView = {
  postMessage: (message: unknown) => void
  postMessageWithAdditionalObjects: (message: unknown, objects: File[]) => void
  addEventListener: (name: 'message', handler: (event: MessageEvent) => void) => void
  removeEventListener: (name: 'message', handler: (event: MessageEvent) => void) => void
}
const view = (window as Window & { chrome?: {webview?: WebView} }).chrome?.webview
export const desktop = !!view && location.hostname === 'alg-convert.local'
export type { NativeFile } from './model'
export type NativeEvent = { kind: string; id?: string; files?: NativeFile[]; target?: string; preset?: string; tool?: Tool; text?: string; batch?: string; watch?: boolean; radial?: boolean }

export function listen(handler: (event: NativeEvent) => void) {
  const receive = (event: MessageEvent) => { if (event.data.kind) handler(event.data) }
  if (desktop) view?.addEventListener('message', receive)
  return () => view?.removeEventListener('message', receive)
}
export function send(action: string, values: object = {}) {
  if (desktop) view?.postMessage({action, ...values})
}
export function rpc<T = string>(action: string, values: object = {}, files?: File[], signal?: AbortSignal): Promise<T> {
  if (!desktop || !view) return Promise.reject(new Error('متاح في تطبيق Windows'))
  const id = uid()
  return new Promise((resolve, reject) => {
    function cleanup() {view!.removeEventListener('message', receive);signal?.removeEventListener('abort',abort)}
    function abort() {
      cleanup();send('cancelEngine',{requestId:id})
      reject(signal?.reason || new DOMException('تم إلغاء العملية','AbortError'))
    }
    function receive(event: MessageEvent) {
      if (event.data.id !== id) return
      cleanup()
      if (event.data.error) reject(new Error(event.data.error))
      else resolve(event.data.value)
    }
    view.addEventListener('message', receive)
    if(signal?.aborted){abort();return}
    signal?.addEventListener('abort',abort,{once:true})
    if (files) view.postMessageWithAdditionalObjects({action, id, ...values}, files)
    else send(action, {id, ...values})
  })
}
export function syncSettings(settings: Settings, presets: Preset[], rank: Ranking) {
  if (!desktop) return
  const formats = Object.fromEntries(Object.values(groups).flat().map(ext => [ext, rank([ext],targets(ext, 'convert', true))]))
  const actions = Object.fromEntries(Object.keys(formats).map(ext => [ext, shortTools.filter(t => targets(ext,t,true).length)]))
  const layouts = Array.from({length:7},(_,i) => wheelGeometry(settings.wheel,i+2))
  const palette = wheelPalette(settings.wheel, settings.dark)
  const icons = Object.fromEntries(Object.keys(formats).map(ext => [ext, wheelIcons[ext] ? ext : group(ext)]))
  const formatGroups = Object.fromEntries(Object.entries(groups).flatMap(([name,list]) => list.map(ext => [ext,name])))
  send('settings', {settings, presets: presets.filter(p => p.pinned), formats, actions, formatGroups, layouts, palette, icons, wheelIcons, emblem,
    outputChoices: [...new Set([...outputChoices,...Object.values(formats).flat()])]})
}

const io = 'https://io.alg-convert.local/'
export async function registerDrops(files: InputFile[]) {
  if (!desktop || !files.length) return
  const tokens = await rpc<string[]>('dropped', {}, files)
  files.forEach((f,i) => { if (tokens[i]) f.token = tokens[i] })
}
export async function readNative(entry: SourceFile): Promise<InputFile> {
  if (entry instanceof File) return entry
  const res = await fetch(io + entry.token, {cache: 'no-store'})
  if (!res.ok) throw new Error('تعذّر فتح الملف المحلي.')
  return Object.assign(new File([await res.blob()], entry.name, {type: contentType(extension(entry.name)), lastModified: entry.lastModified}), {token: entry.token})
}
export type NativeSaveResult = {path:string;undoToken?:string}
export async function saveNative(file: SourceFile, name: string, data: Blob | NativeFile, watch: boolean, temp = false): Promise<NativeSaveResult | string> {
  const dest = {source:file.token, name, watch, length:data.size, temp}
  if (!(data instanceof Blob)) return rpc<NativeSaveResult | string>('commit', {...dest, token:data.token})
  const token = await rpc('reserve', dest)
  const result = await fetch(io + token, {method: 'POST', headers:{'Content-Type':'text/plain'}, body:await data.arrayBuffer()})
  if (!result.ok) throw new Error('لم يتم حفظ الملف، تحقّق من مساحة التخزين وأذونات المجلد.')
  return result.json() as Promise<NativeSaveResult | string>
}