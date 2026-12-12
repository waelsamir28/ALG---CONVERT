// Read only container metadata; decode/transcode still happens in the local FFmpeg worker.
export function mediaDuration(file: Blob, name: string) {
  return new Promise<number>((resolve,reject) => {
    const element = document.createElement(/\.(mp3|wav|aac|flac|ogg|m4a|opus|wma|aif|aiff|alac|oga|ac3|amr|ape|caf|dts|mka|mp2|mpc|tta|voc|wv)$/i.test(name) ? 'audio' : 'video')
    const url = URL.createObjectURL(file)
    const timer = window.setTimeout(() => finish(new Error('انتهت مهلة قراءة مدة الوسائط.')), 15000)
    function finish(error?: Error) {
      const duration=element.duration
      clearTimeout(timer)
      element.removeAttribute('src')
      element.load()
      URL.revokeObjectURL(url)
      error ? reject(error) : Number.isFinite(duration) && duration > 0 ? resolve(duration) : reject(new Error('تعذّر تحديد مدة الملف لضبط الحجم المستهدف.'))
    }
    element.preload = 'metadata'
    element.onloadedmetadata = () => finish()
    element.onerror = () => finish(new Error('تعذّر قراءة مدة الملف.'))
    element.src = url
  })
}
