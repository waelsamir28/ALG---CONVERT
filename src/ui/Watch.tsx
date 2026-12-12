import { useCallback, useEffect, useRef, useState } from 'react'
import { FolderOpen, FolderPlus, FolderSync, Plus, Trash2 } from 'lucide-react'
import { message, standard, uid, type Settings, type RecordItem, type WatchFolder } from '../lib/model'
import { extension, outputChoices, targets } from '../lib/formats'
import { db, grant, writeUnique } from '../lib/storage'
import { desktop, rpc, send } from '../lib/native'
import { convert } from '../lib/convert'
import { Modal, IconButton, Empty, Switch, Select } from './Common'
import { FormatLabel } from './History'

type Notify = (s: string) => void
const stamp = (f: File) => `${f.size}/${f.lastModified}`

async function contents(folder: FileSystemDirectoryHandle) {
  const result: Record<string, string> = Object.create(null)
  for await (const item of folder.values()) if (item.kind === 'file') result[item.name] = stamp(await item.getFile())
  return result
}
async function processFolder(folder: WatchFolder, settings: Settings, finished: (records: RecordItem[]) => void, notify: Notify) {
  const dir = folder.handle!
  await grant(dir)
  const current = await contents(dir)
  const entries = Object.keys(current).filter(name => current[name] !== folder.known[name] && targets(extension(name)).includes(folder.target))
  for (const name of entries) {
    try {
      const handle = await dir.getFileHandle(name)
      const source = await handle.getFile()
      if (stamp(source) !== current[name] || Date.now()-source.lastModified < 2500) {delete current[name]; continue}
      const output = await dir.getDirectoryHandle('Converted', {create: true})
      const item = await convert({files:[source], to:folder.target, tool:'convert', opts:{...standard, strip:settings.strip}, folder:output, progress:() => {}})
      finished([item])
      // Copy, close and check the archive before removing an unchanged source.
      const archive = await dir.getDirectoryHandle('Archive',{create:true})
      await writeUnique(archive, source.name, source)
      if (stamp(await handle.getFile()) === stamp(source)) await dir.removeEntry(name)
      delete current[name]
      notify(`اكتمل تحويل ${name} في المجلد المراقب.`)
    } catch (e) { notify(`${name}: ${message(e)}`) }
  }
  return current
}
export function useWatch(settings: Settings, finished: (records: RecordItem[]) => void, notify: Notify) {
  const [folders, setFolders] = useState<WatchFolder[]>([])
  const busy = useRef(false)
  useEffect(() => {
    db().then(db => db.getAll('folders')).then(rows => {
      setFolders(rows)
      if (desktop) send('watch',{folders:rows})
    }).catch(() => {})
  }, [])
  const save = useCallback(async (folder: WatchFolder, remove = false) => {
    const connection = await db()
    if (remove) await connection.delete('folders', folder.id)
    else await connection.put('folders', folder)
    const rows = await connection.getAll('folders')
    setFolders(rows)
    if (desktop) send('watch',{folders:rows})
  }, [])
  useEffect(() => {
    if (desktop || !folders.some(f => f.active)) return
    let active = true
    const timer = setInterval(async () => {
      if (busy.current) return
      busy.current = true
      try {
        for (const folder of folders) {
          if (!folder.active || !active) continue
          try {
            const known = await processFolder(folder,settings,finished,notify)
            if (active && JSON.stringify(known) !== JSON.stringify(folder.known)) await save({...folder,known})
          } catch (e) { if (active) await save({...folder,active:false,issue:message(e)}) }
        }
      } finally {busy.current = false}
    }, 5000)
    return () => { active = false; clearInterval(timer) }
  }, [folders, settings, finished, notify, save])
  return {folders, save}
}

export function WatchPage({watch, notify}: {watch: ReturnType<typeof useWatch>; notify: Notify}) {
  const [draft, setDraft] = useState<WatchFolder>()
  const [remove, setRemove] = useState<WatchFolder>()
  const {folders, save} = watch
  const add = () => setDraft({id:uid(),name:'',active:true,known:{},target:'jpg'})
  async function choose() {
    try {
      if (desktop) {
        const name = await rpc('folder')
        if (name && draft) setDraft({...draft, name})
      } else {
        if (!window.showDirectoryPicker) throw new Error('تتطلب مراقبة المجلدات Edge أو Chrome أو تطبيق Windows.')
        const handle = await window.showDirectoryPicker({mode:'readwrite'})
        if (draft) setDraft({...draft, name:handle.name,handle})
      }
    } catch (e) { if ((e as Error).name !== 'AbortError') notify(message(e)) }
  }
  async function start(f: WatchFolder) {
    try {
      if (draft && !draft.name) return notify('اختر مجلدًا أولًا.')
      if (draft) for (const item of folders) {
        if (desktop ? item.name.toLowerCase() === f.name.toLowerCase() : item.handle && f.handle && await item.handle.isSameEntry(f.handle)) return notify('هذا المجلد قيد المراقبة بالفعل.')
      }
      if (f.handle) await grant(f.handle, true)
      await save({...f,active:true,issue:undefined,known:draft && f.handle ? await contents(f.handle) : f.known})
      setDraft(undefined)
    } catch (e) { notify(message(e)) }
  }
  return <section>
    <div className="section-heading"><h1>المجلدات المراقبة</h1><button className="primary" onClick={add}><Plus size={18}/>إضافة مجلد</button></div>
    <p className="muted section-note">حوّل الملفات الجديدة تلقائيًا إلى الصيغة المختارة وانقل النسخ الأصلية إلى الأرشيف.</p>
    <div className="surface watch-list">
      {folders.length === 0 ? <Empty icon={<FolderSync size={36}/>} title="لا توجد مجلدات مراقبة">
        <p>{desktop ? 'تستمر المراقبة عند تصغير البرنامج إلى شريط المهام.' : 'اترك التطبيق مفتوحًا لتستمر المراقبة. يتطلب المتصفح إذن القراءة والكتابة.'}</p>
        <button className="text-link" onClick={add}><FolderPlus size={18}/>اختيار مجلد للمراقبة</button>
      </Empty> : folders.map(f => <div className="watch-row" key={f.id}>
        <FolderSync size={24}/><div className="min-w-0 flex-1"><h3 className="truncate" dir="auto">{f.name}</h3><span className={f.active ? 'success' : 'muted'}>{f.issue || (f.active ? 'المراقبة نشطة' : 'متوقفة مؤقتًا')}</span></div>
        <FormatLabel ext={f.target}/>
        <Switch checked={f.active} label={'مراقبة ' + f.name} onChange={active => active ? start(f) : save({...f, active:false})}/>
        <IconButton className="danger" label="إزالة المجلد" onClick={() => setRemove(f)}><Trash2 size={17}/></IconButton>
      </div>)}
    </div>
    {draft && <Modal title="إضافة مجلد للمراقبة" icon={<FolderSync size={22}/>} small onClose={() => setDraft(undefined)} footer={<>
      <button className="primary" onClick={() => start(draft)}>بدء المراقبة</button><button className="secondary" onClick={() => setDraft(undefined)}>إلغاء</button></>}>
      <p className="note">عند وصول ملف متوافق جديد، يُحفظ الناتج في المجلد الفرعي <bdi>Converted</bdi> وينقل الأصل إلى <bdi>Archive</bdi> بعد نجاح التحويل. لن تتأثر الملفات الموجودة حاليًا.</p>
      <button className="secondary w-full mb-4" onClick={choose}><FolderOpen size={18}/><bdi className="truncate">{draft.name || 'اختيار مجلد'}</bdi></button>
      <label className="field">التحويل تلقائيًا إلى<Select options={outputChoices} value={draft.target} onChange={target => setDraft({...draft,target})} label="صيغة الملفات الجديدة"/></label>
    </Modal>}
    {remove && <Modal title="إزالة المجلد من المراقبة؟" small onClose={() => setRemove(undefined)} footer={<>
      <button className="primary danger-bg" onClick={() => {save(remove,true); setRemove(undefined)}}>إزالة المجلد</button>
      <button className="secondary" onClick={() => setRemove(undefined)}>إلغاء</button></>}><p>لن تُحذف الملفات أو المجلد من جهازك.</p></Modal>}
  </section>
}