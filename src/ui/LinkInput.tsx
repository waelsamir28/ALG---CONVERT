import { useState } from 'react'
import { Link, Loader2 } from 'lucide-react'
import { contentType, extension, fromMime, sanitize } from '../lib/formats'
import { desktop, rpc, type NativeFile } from '../lib/native'
import { Modal } from './Common'
import type { SourceFile } from '../lib/model'

export function LinkInput({initial, close, accept}: {initial: string; close: () => void; accept: (file: SourceFile) => void}) {
  const [url, setUrl] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function get() {
    let parsed: URL
    try {
      parsed = new URL(url)
      if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error()
    } catch { setError('أدخل رابط تنزيل مباشرًا يبدأ بـ https:// أو http://'); return }
    setError(''); setBusy(true)
    try {
      if (desktop) {
        accept(await rpc<NativeFile>('url', {url: parsed.href}))
        return
      }
      const res = await fetch(parsed, {credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(90000)})
      if (!res.ok) throw new Error()
      const blob = await res.blob()
      let name = sanitize(decodeURIComponent(parsed.pathname.split('/').pop() || 'download'))
      if (!extension(name) && fromMime(blob.type)) name += '.' + fromMime(blob.type)
      accept(new File([blob],name,{type:blob.type || contentType(extension(name))}))
    } catch {setError('تعذّر تنزيل الملف. تحقّق من الرابط وسماح الموقع بالتنزيل، أو اختر الملف من جهازك.'); setBusy(false)}
  }
  return <Modal title="إضافة من رابط" icon={<Link size={20}/>} onClose={close} locked={busy} footer={<>
    <button className="primary" onClick={get} disabled={busy || !url.trim()}>{busy && <Loader2 className="animate-spin" size={16}/>}تنزيل الملف</button>
    <button className="secondary" onClick={close} disabled={busy}>إلغاء</button>
  </>}>
    <p className="note">يتطلب التنزيل فقط اتصالًا بالموقع المحدد. تتم معالجة الملف بعد ذلك على جهازك دون رفعه إلى أي خادم.</p>
    <label className="field">رابط الملف<input type="url" dir="ltr" placeholder="https://" value={url} onChange={e => setUrl(e.target.value)} onKeyDown={e => {if (e.key === 'Enter' && !busy) get()}}/></label>
    {error && <p className="job-error mt-3" role="alert">{error}</p>}
  </Modal>
}