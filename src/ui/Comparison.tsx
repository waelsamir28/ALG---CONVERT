import { useEffect, useState } from 'react'
import { ChevronsLeftRight, Columns2, Loader2 } from 'lucide-react'
import { message, sizeLabel, type Job, type Options } from '../lib/model'
import { contentType, extension } from '../lib/formats'
import { readNative } from '../lib/native'
import { processImage } from '../lib/processing'
import { Modal } from './Common'

// Preview the real encoder output without calling convert(), reserving a file or writing history.
export function Comparison({job, options, compress, onChange, close}: {
  job: Job; options: Options; compress: boolean; onChange: (next: Options) => void; close: () => void
}) {
  const [position, setPosition] = useState(50)
  const [preview, setPreview] = useState<{before:string; after:string; bytes:number}>()
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const [zoom, setZoom] = useState(false)
  const {file, target} = job
  useEffect(() => {
    const controller = new AbortController()
    const urls: string[] = []
    setError(''); setProgress(0); setPreview(undefined)
    const timer = setTimeout(async () => {
      try {
        const {signal} = controller
        const input = await readNative(file)
        signal.throwIfAborted()
        const output = await processImage(input, target, options, compress, setProgress, signal)
        signal.throwIfAborted()
        urls.push(URL.createObjectURL(input.slice(0, input.size, contentType(extension(input.name)))),
          URL.createObjectURL(output.slice(0, output.size, contentType(target))))
        setPreview({before: urls[0], after: urls[1], bytes:output.size})
      } catch (err) { if (!controller.signal.aborted) setError(message(err)) }
    }, 270)
    return () => { clearTimeout(timer); controller.abort(); urls.forEach(url => URL.revokeObjectURL(url)) }
  }, [file, target, options, compress])
  const editable = ['jpg','webp','avif'].includes(target) && !options.maxMB
  return <Modal title="مقارنة قبل وبعد" icon={<Columns2 size={22}/>} wide onClose={close}
    footer={<button className="primary" onClick={close}>العودة للتحويل</button>}>
    <div className="compare-caption">
      <div>قبل <bdi className="latin">{extension(file.name).toUpperCase()} · {sizeLabel(file.size)}</bdi></div>
      <div>بعد <bdi className="latin">{target.toUpperCase()} · {preview ? sizeLabel(preview.bytes) : '…'}</bdi></div>
    </div>
    <div className={'comparison' + (zoom ? ' magnified' : '')} dir="ltr">
      {error ? <p className="job-error">{error}</p> : !preview ? <span className="flex gap-2"><Loader2 className="animate-spin"/>{progress}%</span> : <>
        <img alt="قبل" src={preview.before}/>
        <div className="comparison-mask" style={{clipPath:`inset(0 ${100-position}% 0 0)`}}><img alt="بعد" src={preview.after}/></div>
        <div className="compare-edge" style={{left:position+'%'}}><ChevronsLeftRight/></div>
        <input aria-label="موضع المقارنة" type="range" min={0} max={100} value={position} onChange={event => setPosition(+event.target.value)}/>
      </>}
    </div>
    <div className="queue-toolbar mt-3"><span className="muted">اسحب الفاصل لمقارنة الصورتين</span>
      <button className="text-link" onClick={() => setZoom(!zoom)}>{zoom ? 'عرض الصورة كاملة' : 'تكبير المركز ×2'}</button></div>
    {editable && <label className="field range-field"><span>الجودة <bdi>{options.quality}%</bdi></span>
      <input aria-label="جودة المعاينة" dir="ltr" type="range" min="1" max="100" value={options.quality} onChange={e => onChange({...options,quality:+e.target.value})}/></label>}
  </Modal>
}
