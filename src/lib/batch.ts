import { convert, pool, type BatchControl } from './convert'
import type { Job, Options, Settings, Tool } from './model'
import { message } from './model'
import { desktop } from './native'
import { db, grant } from './storage'

export async function runBatch(jobs: Job[], tool: Tool, opts: Options, settings: Settings,
  patch: (ids: string[], changes: Partial<Job>) => void, signal?: AbortSignal, watch = false, control?: BatchControl) {
  const usable = jobs.filter(job => job.status !== 'done' && !!job.target && !job.incompatible)
  if (!usable.length) return []
  const merged = tool === 'merge' || tool === 'archive' || tool === 'pdfImages' || (tool === 'compress' && usable.every(job => job.target === 'zip'))
  const tasks = merged ? [usable] : usable.map(j => [j])
  if (settings.folder && !desktop) {
    const dir = await (await db()).get('location', 'save')
    if (dir) await grant(dir, true)
  }
  const results: Awaited<ReturnType<typeof convert>>[] = []
  const hardware = Math.max(1,navigator.hardwareConcurrency || 2)
  const peakMB = Math.max(1,...usable.map(j => j.file.size/1024**2))
  const deviceMemory = Number((navigator as Navigator & {deviceMemory?: number}).deviceMemory) || 4
  const adaptive = settings.adaptive ? Math.max(1,Math.floor(deviceMemory*1024/Math.max(512,256+peakMB*16))) : settings.concurrency
  const concurrency = Math.max(1,Math.min(tasks.length,hardware,settings.concurrency,adaptive))
  await pool(tasks, concurrency, async (task, index) => {
    const ids = task.map(j => j.id)
    patch(ids, {status: 'working', error: undefined, progress: 1})
    let last = 0
    try {
      const result = await convert({files: task.map(j => j.file), to: task[0].target, tool, opts, index, watch, folder: settings.folder, signal,
        progress: value => {
          const p = Math.round(value)
          if (p > last) patch(ids, {progress: p})
          last = Math.max(p, last)
        }})
      patch(ids, {status: 'done', result, progress: 100})
      results.push(result)
    } catch (error) {
      if (signal?.aborted) patch(ids, {status: 'ready', progress: 0})
      else patch(ids, {status: 'error', error: message(error, 'تعذّر تحويل الملف. تحقّق من سلامته وصيغته.'), progress: 0})
    }
  }, signal, control)
  return results
}