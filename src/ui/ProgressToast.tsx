import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { AlertCircle, CheckCircle2, LoaderCircle, X } from 'lucide-react'
import type { CSSProperties } from 'react'
import { IconButton } from './Common'

export type ProgressState='working'|'success'|'error'
export type ProgressNotice={id:string;fileName:string;target:string;percent:number;state:ProgressState;message?:string}

export function ProgressToast({notice,dismiss}:{notice?:ProgressNotice;dismiss:()=>void}){
  const reduced=useReducedMotion()
  return <AnimatePresence>
    {notice&&<motion.section key={notice.id} className={`progress-toast is-${notice.state}`} role="status" aria-live="polite"
      initial={reduced?{opacity:0}:{opacity:0,y:16,scale:.97}} animate={{opacity:1,y:0,scale:1}}
      exit={reduced?{opacity:0}:{opacity:0,y:12,scale:.98}} transition={{duration:reduced?.12:.24,ease:[.2,.75,.25,1]}}
      style={{'--progress-value':`${Math.max(0,Math.min(100,notice.percent))}%`} as CSSProperties}>
      <div className="progress-toast-icon" aria-hidden="true">
        {notice.state==='working'?<LoaderCircle className="progress-spinner" size={21}/>:notice.state==='success'?<CheckCircle2 size={21}/>:<AlertCircle size={21}/>}
      </div>
      <div className="progress-toast-main">
        <div className="progress-toast-heading">
          <div className="progress-toast-file" title={notice.fileName}>{notice.fileName}</div>
          <span className="progress-toast-target" dir="ltr">{notice.target.toUpperCase()}</span>
          <IconButton label="إخفاء إشعار التقدم" className="progress-toast-close" onClick={dismiss}><X size={16}/></IconButton>
        </div>
        <div className="progress-toast-meta">
          <span className="progress-toast-state" title={notice.message}>{notice.state==='working'?'جارٍ المعالجة':notice.state==='success'?'تم الحفظ بنجاح':notice.message||'فشل التحويل'}</span>
          <bdi className="latin" dir="ltr">{notice.state==='working'?`${Math.max(0,Math.min(100,notice.percent))}%`:notice.state==='success'?'✓':'!'}</bdi>
        </div>
        <div className="progress-toast-track" role="progressbar" aria-label="نسبة تقدم التحويل" aria-valuemin={0} aria-valuemax={100}
          aria-valuenow={notice.state==='working'?Math.max(0,Math.min(100,notice.percent)):notice.state==='success'?100:0}>
          <i className="progress-toast-fill"/>
        </div>
      </div>
    </motion.section>}
  </AnimatePresence>
}
