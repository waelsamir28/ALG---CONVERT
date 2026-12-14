import { useEffect, useRef, type CSSProperties } from 'react'
import { ChevronLeft, Palette, X } from 'lucide-react'
import { extension, targets, type Ranking } from '../lib/formats'
import { desktop } from '../lib/native'
import { type InputFile, type Preset, type Settings } from '../lib/model'
import { menuItems, WheelFace, type RadialAction } from './WheelFace'
import { GlassMenu } from './GlassMenu'

export type { RadialAction }
export type Wheel = {x: number; y: number; types: string[]; files?: InputFile[]; drag?: boolean; more?: boolean}
export function openWheel(x = window.innerWidth / 2, y = window.innerHeight / 2, types: string[] = ['png'], files?: InputFile[], drag = false, more = false): Wheel {
  return {x, y, types, files, drag, more}
}

export function Radial({wheel, rank, presets, settings, close, toggle, choose, customize}: {
  wheel: Wheel; rank: Ranking; presets: Preset[]; settings: Settings; close: () => void; toggle: () => void
  choose: (action: RadialAction) => void; customize: () => void
}) {
  const anchor = useRef<HTMLDivElement>(null)
  const known = wheel.types.length && wheel.types.every(Boolean)
  const items = menuItems(wheel.types, !!wheel.more, presets, rank, settings.wheelProfiles)
  const source = wheel.files?.length ? `الملفات: ${wheel.files.length}` : wheel.drag ? `${wheel.types.length} ملف` : 'تجربة الصور'
  const glass=settings.wheel.mode==='glass'
  const columns=Math.min(Math.max(1,settings.wheel.columns),Math.max(1,items.length))
  const rows=Math.ceil(items.length/columns)
  const menuHeight=83+rows*settings.wheel.buttonHeight+Math.max(0,rows-1)*settings.wheel.gap
  useEffect(() => {
    const before = document.activeElement as HTMLElement
    if (!wheel.drag) anchor.current?.focus({preventScroll:true})
    return () => { if (!wheel.drag) before?.focus({preventScroll:true}) }
  }, [wheel.drag])
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
      if (e.key === 'Tab') { e.preventDefault(); if (!e.repeat) toggle() }
      if (e.key.startsWith('Arrow') && anchor.current) {
        const sectors = Array.from(anchor.current.querySelectorAll<SVGGElement>('.sector'))
        const i = sectors.indexOf(document.activeElement as SVGGElement)
        const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1
        e.preventDefault()
        sectors[i < 0 ? 0 : (i+dir+sectors.length)%sectors.length]?.focus({preventScroll:true})
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [close, toggle])
  function act(action: RadialAction) {
    if (wheel.files?.length && action.target && !wheel.files.every(f => targets(extension(f.name),action.tool,desktop).includes(action.target!))) return
    choose(action)
  }
  const position = {'--x':`${wheel.x}px`, '--y':`${wheel.y}px`, '--dial-size':`${settings.wheel.size}px`, '--menu-height':`${menuHeight}px`} as CSSProperties
  return <div className="radial-mask" onClick={e => { if (e.target === e.currentTarget) close() }}>
    <div ref={anchor} tabIndex={-1} className={'wheel-anchor'+(glass?' wheel-anchor-glass':'')} style={position} role="dialog" aria-modal="true" aria-label="القائمة الدائرية">
      {glass
        ? <GlassMenu key={wheel.more?'tools':'formats'} appearance={settings.wheel} dark={settings.dark} items={items} more={wheel.more}
            source={known?source:'أفلت هنا'} onChoose={act}/>
        : <WheelFace key={wheel.more ? 'tools' : 'formats'} appearance={settings.wheel} dark={settings.dark} items={items}
            more={wheel.more} source={known ? source : 'أفلت هنا'} toggle={toggle} onChoose={act}/>}
      <button className="switch-wheel" onDragEnter={toggle} onClick={toggle}><kbd>Tab</kbd>{wheel.more ? 'صيغ التحويل' : 'أدوات سريعة'}<ChevronLeft size={15}/></button>
      <button className="close-wheel icon-btn" aria-label="إغلاق القائمة" onClick={close}><X size={19}/></button>
      {!wheel.drag && !wheel.files && <button className="customize-wheel icon-btn" title="تخصيص القائمة الدائرية" aria-label="تخصيص القائمة الدائرية" onClick={customize}><Palette size={19}/></button>}
    </div>
  </div>
}