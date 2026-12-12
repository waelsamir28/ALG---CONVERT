import { openDB, type DBSchema } from 'idb'
import { useEffect, useState } from 'react'
import type { RecordItem, WatchFolder, Options } from './model'
import { baseName, extension } from './formats'

interface Database extends DBSchema {
  history: { key: string; value: RecordItem }
  folders: { key: string; value: WatchFolder }
  location: { key: string; value: FileSystemDirectoryHandle }
  recovery: { key: string; value: {id:'current'; tool:string; fileIds:string[]; targets:string[]; options:Partial<Options>} }
  recoveryFiles: { key: string; value: {id:string; file:File} }
}
let database: ReturnType<typeof openDB<Database>> | undefined
export function db() {
  database ??= openDB<Database>('alg-convert', 3, {
    upgrade(conn, version, _newVersion, transaction) {
      if (version < 1) {
        conn.createObjectStore('history', { keyPath: 'id' })
        conn.createObjectStore('folders', { keyPath: 'id' })
        conn.createObjectStore('location')
      }
      if (version < 2) conn.createObjectStore('recovery', {keyPath:'id'})
      if (version < 3) {
        conn.createObjectStore('recoveryFiles', {keyPath:'id'})
        if(version>=2)transaction.objectStore('recovery').clear()
      }
    },
  })
  return database
}
export type RecoveryState = {id:'current'; tool:string; fileIds:string[]; files:File[]; targets:string[]; options:Partial<Options>}
export async function getRecovery(): Promise<RecoveryState | undefined> {
  const connection=await db(), state=await connection.get('recovery','current')
  if(!state)return undefined
  const saved=await Promise.all(state.fileIds.map(id=>connection.get('recoveryFiles',id)))
  if(saved.some(item=>!item)){await clearRecovery();return undefined}
  return {...state,files:saved.map(item=>item!.file)}
}
export async function saveRecovery(record: RecoveryState) {
  const connection=await db(), prior=await connection.get('recovery','current')
  const ids=record.fileIds.slice(0,200)
  for(let i=0;i<ids.length;i++) {
    const old=await connection.get('recoveryFiles',ids[i]),file=record.files[i]
    if(!old || old.file.name!==file.name || old.file.size!==file.size || old.file.lastModified!==file.lastModified)
      await connection.put('recoveryFiles',{id:ids[i],file})
  }
  for(const id of prior?.fileIds||[])if(!ids.includes(id))await connection.delete('recoveryFiles',id)
  await connection.put('recovery',{id:'current',tool:record.tool,fileIds:ids,targets:record.targets.slice(0,ids.length),options:record.options})
}
export async function clearRecovery() {
  const connection=await db(), state=await connection.get('recovery','current')
  for(const id of state?.fileIds||[])await connection.delete('recoveryFiles',id)
  await connection.delete('recovery','current')
}
export function useStored<T>(key: string, initial: T, hydrate?: (value: T) => T) {
  const [state, setState] = useState<T>(() => {
    try {
      const value = localStorage.getItem('alg.' + key)
      if (!value) return initial
      const saved = JSON.parse(value)
      return hydrate ? hydrate(saved) : saved
    } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem('alg.' + key, JSON.stringify(state)) } catch { /* Private browsing */ }
  }, [state, key])
  return [state, setState] as const
}
export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 60000)
}
export async function grant(handle: FileSystemDirectoryHandle, request = false) {
  const mode = {mode: 'readwrite'} as const
  if (await handle.queryPermission(mode) === 'granted') return
  if (!request || await handle.requestPermission(mode) !== 'granted') throw new Error('يلزم منح إذن الوصول للمجلد مجددًا.')
}

// Serialize name allocation within this page so parallel jobs don't pick the same name.
const pending = new Set<string>()
export async function writeUnique(handle: FileSystemDirectoryHandle, name: string, blob: Blob) {
  let candidate = name
  for (let suffix = 2; ; suffix++) {
    const key = handle.name + '/' + candidate.toLowerCase()
    if (!pending.has(key)) {
      pending.add(key)
      try {
        try { await handle.getFileHandle(candidate) } catch (error) {
          if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error
          const file = await handle.getFileHandle(candidate, { create: true })
          const writer = await file.createWritable()
          await writer.write(blob)
          await writer.close()
          if ((await file.getFile()).size !== blob.size) throw new Error('لم يكتمل حفظ الملف')
          return candidate
        }
      } finally { pending.delete(key) }
    }
    candidate = `${baseName(name)} (${suffix}).${extension(name)}`
  }
}