import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ShieldCheck, Sparkles } from 'lucide-react'
import { Logo } from './Icons'

const splashDuration=5000

export function SplashScreen({visible}:{visible:boolean}){
  const [remaining,setRemaining]=useState(splashDuration)
  useEffect(()=>{
    if(!visible)return
    const started=performance.now()
    setRemaining(splashDuration)
    const timer=window.setInterval(()=>setRemaining(Math.max(0,splashDuration-(performance.now()-started))),70)
    return()=>window.clearInterval(timer)
  },[visible])
  const seconds=Math.ceil(remaining/1000)
  return <AnimatePresence>
    {visible&&<motion.section className="launch-screen" data-splash role="status" aria-label="جارٍ تشغيل ALG-CONVERT"
      initial={{opacity:0,scale:1.015}} animate={{opacity:1,scale:1}} exit={{opacity:0,scale:.97}} transition={{duration:.38,ease:[.2,.75,.25,1]}}>
      <div className="launch-glow launch-glow-one"/><div className="launch-glow launch-glow-two"/>
      <motion.div className="launch-card" initial={{opacity:0,y:18,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-6,scale:.98}} transition={{duration:.46,ease:[.2,.75,.25,1]}}>
        <div className="launch-brand">
          <span className="launch-logo-wrap">
            <span className="launch-orbit launch-orbit-one"/><span className="launch-orbit launch-orbit-two"/>
            <span className="launch-logo"><Logo/></span>
          </span>
          <span className="launch-edition">مساحة تحويل محلية آمنة</span>
        </div>
        <div className="launch-spark launch-spark-one"><Sparkles size={20}/></div>
        <div className="launch-spark launch-spark-two"><Sparkles size={14}/></div>
        <h1>كل ملفاتك… في مكان واحد</h1>
        <p>صور ومستندات وصوت وفيديو — معالجة محلية على جهازك</p>
        <div className="launch-loading"><span>جارٍ تهيئة محركات التحويل المحلية</span><bdi className="launch-countdown latin" dir="ltr">00:{String(seconds).padStart(2,'0')}</bdi></div>
        <div className="launch-progress" role="progressbar" aria-label="تهيئة مساحة العمل" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(100*(1-remaining/splashDuration))}>
          <motion.i initial={{scaleX:0}} animate={{scaleX:1}} transition={{duration:splashDuration/1000,ease:'linear'}}/>
        </div>
        <div className="launch-privacy"><ShieldCheck size={17}/>خصوصيتك أولًا — ملفاتك لا تغادر جهازك</div>
        <footer className="launch-footer">تصميم وتنفيذ م/وائل الجمال | الدعم الفني: <bdi dir="ltr">01222355769</bdi></footer>
      </motion.div>
    </motion.section>}
  </AnimatePresence>
}
