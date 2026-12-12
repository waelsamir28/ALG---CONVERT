import { useEffect, useRef, type ReactNode } from 'react'
import { X, Check, ChevronDown } from 'lucide-react'
import { motion } from 'framer-motion'

export function IconButton({ label, children, onClick, className = '', disabled, active }: {
  label: string; children: ReactNode; onClick: () => void; className?: string; disabled?: boolean; active?: boolean
}) {
  return <button type="button" disabled={disabled} className={'icon-btn ' + className} title={label} aria-label={label} aria-pressed={active} onClick={onClick}>{children}</button>
}

export function Modal({ title, icon, children, footer, onClose, wide, small, locked = false, className = '' }: {
  title: string; icon?: ReactNode; children: ReactNode; footer?: ReactNode; onClose: () => void
  wide?: boolean; small?: boolean; locked?: boolean; className?: string
}) {
  const ref = useRef<HTMLElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const before = document.activeElement as HTMLElement
    const node = ref.current!
    const focusable = () => [...node.querySelectorAll<HTMLElement>('button:enabled, input:not([type=hidden]):enabled, a[href], select:enabled, textarea:enabled, [tabindex="0"]')].filter(el => el.offsetParent)
    node.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (node !== [...document.querySelectorAll('[role=dialog]')].pop()) return
      if (e.key === 'Escape' && !locked) { e.stopPropagation(); close.current() }
      if (e.key !== 'Tab') return
      const els = focusable()
      const i = els.indexOf(document.activeElement as HTMLElement)
      if (e.shiftKey && i <= 0) { e.preventDefault(); els[els.length - 1]?.focus() }
      else if (!e.shiftKey && i >= els.length - 1) { e.preventDefault(); els[0]?.focus() }
    }
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', onKey)
      before?.focus({ preventScroll: true })
    }
  }, [locked])
  return <motion.div className="backdrop" initial={{opacity: 0}} animate={{opacity: 1}} transition={{duration: .14}}
    onMouseDown={e => { if (e.target === e.currentTarget && !locked) onClose() }}>
    <motion.section ref={ref} role="dialog" tabIndex={-1} aria-modal="true" aria-label={title}
      initial={{y: 18, scale: .982}} animate={{y: 0, scale: 1}} transition={{type: 'spring', stiffness: 410, damping: 32}}
      className={'modal ' + className + ' ' + (wide ? 'modal-wide' : small ? 'modal-small' : '')}>
      <header className="modal-head"><h2 className="flex items-center gap-3">{icon}{title}</h2>
        <IconButton label="إغلاق" disabled={locked} onClick={onClose}><X size={20}/></IconButton></header>
      <div className="modal-body">{children}</div>
      {footer && <div className="modal-actions">{footer}</div>}
    </motion.section>
  </motion.div>
}

export function Select({value, onChange, options, label, className = '', placeholder, disabled, latin = false}: {
  value: string; onChange: (val: string) => void; options: string[] | Record<string, string>; label: string
  className?: string; placeholder?: string; disabled?: boolean; latin?: boolean
}) {
  return <div className={'select-wrap ' + className}>
    <select className={latin ? 'latin' : ''} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} aria-label={label}>
      {placeholder && <option value="" disabled>{placeholder}</option>}
      {Array.isArray(options) ? options.map(o => <option value={o} key={o}>{o.toUpperCase()}</option>)
        : Object.entries(options).map(([o, name]) => <option value={o} key={o}>{name}</option>)}
    </select><ChevronDown size={15} aria-hidden="true"/>
  </div>
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (value: boolean) => void; label: string }) {
  return <button role="switch" aria-checked={checked} aria-label={label} className="switch" type="button" onClick={() => onChange(!checked)}><span/></button>
}

export function Checkbox({ checked, onChange, children }: {checked: boolean; onChange: (on: boolean) => void; children: ReactNode}) {
  return <label className="checkbox"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/><span>{checked && <Check size={14}/>}</span>{children}</label>
}

export function Empty({icon, title, children}: {icon: ReactNode; title: string; children?: ReactNode}) {
  return <div className="empty"><div>{icon}</div><h3>{title}</h3>{children}</div>
}