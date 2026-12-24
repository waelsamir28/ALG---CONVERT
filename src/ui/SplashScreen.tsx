import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Box, FileText, Film, FolderArchive, Image, Music, ShieldCheck, Sparkles } from 'lucide-react'
import { Logo } from './Icons'
import { APP_VERSION } from '../lib/update'

const splashDuration = 5000

const highlights = [
  { icon: Image, label: 'صور وRAW' },
  { icon: Film, label: 'فيديو' },
  { icon: Music, label: 'صوت وتفريغ' },
  { icon: FileText, label: 'PDF ومستندات' },
  { icon: Box, label: '3D وخرائط' },
  { icon: FolderArchive, label: 'أرشيف وخطوط' },
] as const

export function SplashScreen({ visible, onSkip }: { visible: boolean; onSkip?: () => void }) {
  const [remaining, setRemaining] = useState(splashDuration)
  useEffect(() => {
    if (!visible) return
    const started = performance.now()
    setRemaining(splashDuration)
    const timer = window.setInterval(() => {
      setRemaining(Math.max(0, splashDuration - (performance.now() - started)))
    }, 50)
    return () => window.clearInterval(timer)
  }, [visible])

  const progress = Math.min(1, Math.max(0, 1 - remaining / splashDuration))
  const percent = Math.round(progress * 100)
  const seconds = Math.ceil(remaining / 1000)
  const ringRadius = 74
  const ringCircumference = 2 * Math.PI * ringRadius

  return (
    <AnimatePresence>
      {visible && (
        <motion.section
          className="launch-screen"
          data-splash
          role="status"
          aria-label="جارٍ تشغيل ALG-CONVERT"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.34, ease: [0.2, 0.75, 0.25, 1] }}
        >
          <img className="launch-bg-art" src="./art/home-banner.png" alt="" aria-hidden="true" />
          <div className="launch-scrim" aria-hidden="true" />
          <div className="launch-glow launch-glow-one" aria-hidden="true" />
          <div className="launch-glow launch-glow-two" aria-hidden="true" />

          <motion.div
            className="launch-card"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.45, ease: [0.2, 0.75, 0.25, 1] }}
          >
            <div className="launch-main">
              <div className="launch-copy">
                <div className="launch-top-row">
                  <span className="launch-logo"><Logo /></span>
                  <span className="launch-edition latin" dir="ltr">v{APP_VERSION} · Local Studio</span>
                </div>

                <h1>
                  مساحة التحويل الاحترافية
                  <span>لكل صيغ ملفاتك</span>
                </h1>
                <p>
                  حوّل أكثر من 250 صيغة للصور والفيديو والصوت والمستندات والبيانات والنماذج ثلاثية الأبعاد — بسرعة عالية ومعالجة محلية كاملة على جهازك.
                </p>

                <div className="launch-capabilities" aria-label="أنواع التحويل المدعومة">
                  {highlights.map(({ icon: Icon, label }) => (
                    <span className="launch-cap" key={label}>
                      <Icon size={14} />
                      {label}
                    </span>
                  ))}
                </div>
              </div>

              <div className="launch-dial-col" aria-hidden="true">
                <div className="launch-dial">
                  <svg viewBox="0 0 180 180" className="launch-dial-svg">
                    <circle className="launch-dial-track" cx="90" cy="90" r={ringRadius} />
                    <circle
                      className="launch-dial-arc"
                      cx="90"
                      cy="90"
                      r={ringRadius}
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringCircumference * (1 - progress)}
                    />
                    <g className="launch-dial-ticks">
                      {Array.from({ length: 12 }, (_, i) => (
                        <line key={i} x1="90" y1="6" x2="90" y2="12" transform={`rotate(${i * 30} 90 90)`} />
                      ))}
                    </g>
                  </svg>
                  <div className="launch-dial-core">
                    <span className="launch-dial-percent latin" dir="ltr">{percent}%</span>
                    <span className="launch-dial-label">جاهزية</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="launch-status-row">
              <div className="launch-status-meta">
                <span className="launch-loading-label">
                  <Sparkles size={14} />
                  جارٍ تهيئة محركات التحويل المحلية
                </span>
                <bdi className="launch-countdown latin" dir="ltr">00:{String(seconds).padStart(2, '0')}</bdi>
              </div>
              <div
                className="launch-progress"
                role="progressbar"
                aria-label="تهيئة مساحة العمل"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <i style={{ transform: `scaleX(${progress})` }} />
              </div>
            </div>

            <div className="launch-bottom-row">
              <div className="launch-privacy">
                <ShieldCheck size={16} />
                خصوصيتك أولًا — ملفاتك لا تغادر جهازك
              </div>
              {onSkip && (
                <button type="button" className="launch-skip" onClick={onSkip}>
                  دخول الآن
                  <ArrowLeft size={15} />
                </button>
              )}
            </div>

            <footer className="launch-footer">
              تصميم وتنفيذ م/وائل الجمال | الدعم الفني: <bdi dir="ltr">01222355769</bdi>
            </footer>
          </motion.div>
        </motion.section>
      )}
    </AnimatePresence>
  )
}
