import type { CSSProperties } from 'react'
import { ChevronLeft } from 'lucide-react'
import { easing, themes, wheelPalette, type WheelStyle } from '../lib/wheel'
import { wheelIcons } from '../lib/wheelIcons'
import type { WheelItem } from './WheelFace'

type Props = {
  items: WheelItem[]
  appearance: WheelStyle
  dark: boolean
  more?: boolean
  source?: string
  preview?: boolean
  progress?: number
  operation?: string
  onChoose?: (action: WheelItem['action'], label: string) => void
}

export function GlassMenu({items,appearance,dark,more,source,preview,progress,operation,onChoose}:Props) {
  const palette=wheelPalette(appearance,dark)
  const columns=Math.min(Math.max(1,appearance.columns),Math.max(1,items.length))
  const shapeRadius=appearance.buttonShape==='pill'?'999px':appearance.buttonShape==='square'?'7px':'17px'
  const style={
    '--menu-width':`${appearance.size}px`,
    '--menu-height':`${appearance.buttonHeight}px`,
    '--menu-gap':`${appearance.gap}px`,
    '--menu-columns':columns,
    '--menu-radius':shapeRadius,
    '--menu-bg':palette.surface,
    '--menu-ink':palette.ink,
    '--menu-muted':palette.muted,
    '--menu-accent':palette.accent,
    '--menu-border':palette.glow,
    '--menu-glass':appearance.theme==='midnight'?themes.midnight.colors[2]:palette.colors[0],
    '--duration':`${appearance.duration}ms`,
    '--cycle':`${1.6/appearance.speed}s`,
    '--curve':`cubic-bezier(${easing[appearance.easing].curve.join(',')})`,
  } as CSSProperties
  const busy=progress!==undefined
  return <div className={`glass-menu enter-${appearance.entrance} effect-${busy?appearance.effect:'none'}${appearance.hover?' lift':''}${preview?' is-preview':''}${busy?' is-working':''}`} style={style} data-work={busy?appearance.effect:undefined} role="group" aria-label={more?'أدوات سريعة':'صيغ التحويل'}>
    {!preview&&<header className="glass-menu-head"><b>{more?'إجراءات سريعة':'صيغ التحويل'}</b><span>{source||'ALG-CONVERT'}</span></header>}
    <div className="glass-menu-grid">
      {items.map((item,index)=>{
        const path=wheelIcons[item.icon]||wheelIcons.other
        return <button type="button" key={`${item.action.tool}-${item.action.target||item.action.preset?.id||item.label}-${index}`}
          className="glass-menu-action" title={item.label} aria-label={item.label}
          data-wheel={!preview?JSON.stringify(item.action):undefined}
          style={{'--item-color':palette.colors[index%palette.colors.length],'--stagger':`${Math.round(appearance.duration*.34*index/items.length)}ms`} as CSSProperties}
          onClick={()=>onChoose?.(item.action,item.label)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg>
          <span>{item.label}</span><ChevronLeft className="glass-menu-chevron" size={15}/>
        </button>
      })}
    </div>
    {busy&&<footer className="glass-menu-progress"><span>{operation||'جارٍ التحويل'}</span><bdi>{progress}%</bdi><i><b style={{width:`${progress}%`}}/></i></footer>}
    {!preview&&<footer className="glass-menu-foot"><i/>{items.length} خيارات متوافقة <span>Tab للتبديل</span></footer>}
  </div>
}
