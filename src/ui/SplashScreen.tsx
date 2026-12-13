import { AnimatePresence, motion } from 'framer-motion'
import { ShieldCheck, Sparkles } from 'lucide-react'
import { Logo } from './Icons'

export function SplashScreen({visible}:{visible:boolean}){
  return <AnimatePresence>
    {visible&&<motion.section className="launch-screen" data-splash role="status" aria-label="جارٍ تشغيل ALG-CONVERT"
      initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0,scale:1.02}} transition={{duration:.32}}>
      <div className="launch-glow launch-glow-one"/><div className="launch-glow launch-glow-two"/>
      <motion.div className="launch-card" initial={{opacity:0,y:18,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-8,scale:.98}} transition={{duration:.48,ease:[.2,.75,.25,1]}}>
        <div className="launch-brand"><span className="launch-logo"><Logo/></span><span className="launch-edition">مساحة تحويل محلية آمنة</span></div>
        <div className="launch-spark launch-spark-one"><Sparkles size={20}/></div>
        <div className="launch-spark launch-spark-two"><Sparkles size={14}/></div>
        <h1>كل ملفاتك… في مكان واحد</h1>
        <p>صور ومستندات وصوت وفيديو — معالجة محلية على جهازك</p>
        <div className="launch-loading"><span>جارٍ تجهيز مساحة العمل</span><b className="latin" dir="ltr">ALG-CONVERT</b></div>
        <div className="launch-progress" aria-label="جارٍ التحميل"><motion.i initial={{scaleX:0}} animate={{scaleX:1}} transition={{duration:1.58,ease:'easeInOut'}}/></div>
        <div className="launch-privacy"><ShieldCheck size={17}/>خصوصيتك أولًا — ملفاتك لا تغادر جهازك</div>
        <footer className="launch-footer"><span>الدعم الفني</span><b>م/ وائل الجمال · <bdi dir="ltr">01222355769</bdi></b></footer>
      </motion.div>
    </motion.section>}
  </AnimatePresence>
}
