import { useId, useMemo, useState, type CSSProperties } from 'react'
import { common, group, shortTools, targets, type Ranking } from '../lib/formats'
import { desktop } from '../lib/native'
import { tools, wheelProfileDefaults, type Preset, type Tool, type WheelProfile } from '../lib/model'
import { easing, themes, wheelDefaults, wheelGeometry, wheelPalette, type WheelStyle } from '../lib/wheel'
import { emblem, wheelIcons } from '../lib/wheelIcons'

export type RadialAction = {tool: Tool; target?: string; preset?: Preset}
export type WheelItem = {action: RadialAction; label: string; short: string; icon: string}
const toolLabels: Partial<Record<Tool,string>> = {
  cutout:'تفريغ', rotate:'تدوير', compress:'ضغط', ocr:'OCR', audio:'صوت', frame:'لقطة', archive:'ZIP', long:'صورة', number:'ترقيم', merge:'دمج صور',
  pdfImages:'استخراج صور', split:'تقسيم PDF',
  upscale:'تكبير', word:'Word', transcribe:'نص صوتي', rename:'تسمية', data:'بيانات', subtitle:'ترجمة', model:'3D',
}

function profileFor(types: string[], profiles: WheelProfile[]) {
  const kinds = [...new Set(types.filter(Boolean).map(group))]
  return profiles.find(profile => profile.enabled && kinds.length && kinds.every(kind => profile.groups.includes(kind)))
    || profiles.find(profile => profile.enabled) || wheelProfileDefaults[0]
}
function prioritized<T extends string>(items: T[], order: string[]) {
  const rank = new Map(order.map((item,index) => [item,index]))
  return [...items].sort((a,b) => (rank.get(a) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b) ?? Number.MAX_SAFE_INTEGER))
}
export function menuItems(types: string[], more: boolean, presets: Preset[], rank?: Ranking, profiles: WheelProfile[] = wheelProfileDefaults) {
  const known = types.length > 0 && types.every(Boolean)
  const profile = profileFor(types,profiles)
  const compatible = known ? common(types.map(ext => targets(ext, 'convert', desktop))) : []
  const ranked = rank ? rank([...new Set(types)],compatible) : compatible
  const formats = prioritized(ranked,profile.formatOrder)
  const pins = presets.filter(p => p.pinned && formats.includes(p.target) && (!p.inputGroup || types.every(ext => group(ext) === p.inputGroup))).slice(0,3)
  const entries: WheelItem[] = []
  if (more || !formats.length) {
    const allImages=types.length>0&&types.every(ext=>group(ext)==='image')
    const allPdfs=types.length>0&&types.every(ext=>ext==='pdf')
    const smartOrder=allPdfs?['pdfImages','split','merge']:allImages&&types.length>1?['merge']:[]
    const actions = prioritized(shortTools.filter(t => known && (t!=='merge'||types.length>1) && types.every(ext => targets(ext, t, desktop).length)),[...smartOrder,...profile.actions])
    for (const tool of actions.slice(0,8)) {
      const label=tool==='merge'?(allPdfs?'دمج ملفات PDF':'دمج الصور'):tools[tool].title
      entries.push({action: {tool}, label, short: toolLabels[tool] || label, icon:tool})
    }
  } else {
    for (const target of formats.filter(t => types.length > 1 || t !== types[0]).slice(0, 8 - pins.length)) {
      const label = target.toUpperCase()
      entries.push({action:{tool:'convert', target}, label, short:label, icon:wheelIcons[target] ? target : group(target)})
    }
    for (const preset of pins) entries.push({action:{tool:preset.tool || 'convert',target:preset.target,preset},label:preset.title,short:preset.title.slice(0,8),icon:'pin'})
  }
  if (!entries.length) entries.push({label:'اختيار الصيغة', short:'المزيد', action:{tool:'convert'}, icon:'other'})
  if (entries.length === 1) entries.push({label:'الملفات', short:'الملفات', action:{tool:'convert'}, icon:'pdf'})
  return entries
}

const thumbnail = wheelGeometry({...wheelDefaults, gap: 9, rounding: 38}, 8)
export function ThemeMark({theme, size = 52, appearance}: {theme: WheelStyle['theme']; size?: number; appearance?: WheelStyle}) {
  const {colors} = themes[theme]
  const model = useMemo(() => appearance ? wheelGeometry(appearance,8) : thumbnail,[appearance])
  return <svg className="theme-mark" width={size} height={size} viewBox="0 0 360 360" aria-hidden="true">
    {model.parts.map((part,i) => <path key={i} d={part.d} fill={colors[i]}/>)}
    <circle cx="180" cy="180" r={model.hub*.8} fill={theme === 'midnight' ? '#142141' : '#fff'}/>
    <circle cx="180" cy="180" r="32" fill={themes[theme].accent}/>
  </svg>
}

// Rainbow mode rotates each sector's base color around the color wheel by its position,
// so adjacent sectors sweep through the full spectrum around the dial.
function mixHue(hex: string, t: number) {
  const value = hex.replace('#','')
  const full = value.length === 3 ? value.split('').map(ch => ch+ch).join('') : value
  const [r,g,b] = [0,2,4].map(i => parseInt(full.slice(i,i+2),16)/255)
  const max = Math.max(r,g,b), min = Math.min(r,g,b), delta = max-min
  const hue = delta ? max===r ? ((g-b)/delta)%6 : max===g ? (b-r)/delta+2 : (r-g)/delta+4 : 0
  const sat = delta ? delta/(1-Math.abs(max+min-1)) : 0
  return `hsl(${Math.round(((hue+t*6)%6)*60)} ${Math.round(sat*100)}% ${Math.round((max+min)/2*100)}%)`
}

type FaceProps = {
  appearance: WheelStyle; dark: boolean; items?: WheelItem[]; more?: boolean; source?: string
  onChoose?: (action: RadialAction, label: string) => void; toggle?: () => void; preview?: boolean
  progress?: number; operation?: string; compact?: boolean
}

export function WheelFace({appearance: v, dark, items, more, source, onChoose, toggle, preview, progress, operation, compact}: FaceProps) {
  const id = useId().replace(/:/g,'')
  const [hover, setHover] = useState<number>()
  const count = items?.length || 8
  const {hub, parts, scale} = useMemo(() => wheelGeometry(v, count), [v,count])
  const palette = wheelPalette(v, dark)
  const working = progress !== undefined
  const active = !working && hover !== undefined ? items?.[hover] : undefined
  const center = active?.label || (more ? 'أدوات سريعة' : 'تحويل إلى')
  const variables = {
    '--duration': `${v.duration}ms`, '--cycle': `${1.6/v.speed}s`, '--curve': `cubic-bezier(${easing[v.easing].curve.join(',')})`,
    '--dial-halo': palette.glow, '--dial-highlight': palette.highlight, '--dial-hover-ink': palette.hoverInk,
  } as CSSProperties
  const appearanceClass = working ? `dial-working effect-${v.effect}` : `enter-${v.entrance}`
  return <svg viewBox="0 0 360 360" className={`wheel-face ${appearanceClass}${v.hover ? ' lift' : ''}${compact ? ' compact' : ''}`}
    style={variables} data-theme-name={v.theme} data-shape={v.shape} data-work={working ? v.effect : undefined}
    role={compact ? 'img' : 'group'} aria-label={working ? `جارٍ التحويل ${progress}%` : more ? 'أدوات سريعة' : 'صيغ التحويل'}>
    <defs>
      {palette.colors.map((color, i) => <linearGradient key={color+i} id={`${id}-s${i}`} x1=".22" y1="0" x2=".78" y2="1">
        <stop stopColor={v.rainbow ? mixHue(color, i/count) : color}/><stop offset="1" stopColor={palette.colors[(i+1)%8]}/>
      </linearGradient>)}
      <linearGradient id={`${id}-logo`} x2=".9" y2=".4">
        <stop stopColor={palette.colors[6]}/><stop offset="1" stopColor={palette.accent}/>
      </linearGradient>
    </defs>
    <g className="dial-motion">
      {!compact && <circle className="dial-aura-ring" cx="180" cy="180" r="168" fill="none" stroke={palette.accent} strokeOpacity=".12" strokeWidth="1.2" strokeDasharray="3 7"/>}
      <g className="dial-parts">
        {parts.map(({d,x,y,dx,dy,color}, i) => {
          const item = items?.[i]
          const interactive = !!item && !working && !!onChoose
          const label = item?.short || ''
          const fire = () => { if (interactive) {setHover(undefined); onChoose(item.action,item.label)} }
          const sectorStyle = {
            '--delay': `${v.duration*.48*i/count}ms`, '--phase': `${-1.6/v.speed*(1-i/count)}s`,
            '--sx':`${dx}px`, '--sy':`${dy}px`,
          } as CSSProperties
          return <g key={i} role={interactive ? 'button' : undefined} aria-label={interactive ? item.label : undefined}
            data-wheel={interactive && !preview ? JSON.stringify(item.action) : undefined} tabIndex={interactive ? 0 : undefined}
            className={'sector' + (item && item === active ? ' active' : '')} style={sectorStyle}
            onMouseMove={() => interactive && hover !== i && setHover(i)} onMouseLeave={() => setHover(undefined)}
            onDragEnter={() => interactive && setHover(i)} onDragLeave={() => setHover(undefined)}
            onFocus={() => setHover(i)} onBlur={() => setHover(undefined)} onClick={fire}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') {e.preventDefault(); fire()} }}>
            {interactive && <path className="sector-target" d={d} fill="transparent"/>}
            <g className="sector-motion" pointerEvents="none">
              <g className="sector-content" color={palette.label}>
                <path d={d} className="sector-fill" fill={`url(#${id}-s${color})`} stroke={palette.label} strokeOpacity=".34" strokeWidth=".9"/>
                {item && !compact && <g transform={`translate(${x} ${y}) scale(${scale})`}>
                  <path d={wheelIcons[item.icon] || wheelIcons.other} transform="translate(-10.8 -21.2) scale(.9)" stroke="currentColor" fill="none" strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round"/>
                  <text x="0" y="17" textAnchor="middle" fill="currentColor" fontSize={label.length > 5 ? 12 : 14} direction={/[\u0600-\u06ff]/.test(label) ? 'rtl' : 'ltr'}>{label}</text>
                </g>}
              </g>
            </g>
          </g>
        })}
      </g>
      <g className="dial-hub" role={!working && toggle ? 'button' : undefined} tabIndex={!working && toggle ? 0 : undefined}
        aria-label={!working && toggle ? 'تبديل الصيغ والأدوات' : undefined} onDragEnter={() => setHover(undefined)}
        onClick={working ? undefined : toggle} onKeyDown={e => { if (!working && (e.key === 'Enter' || e.key === ' ')) {e.preventDefault(); toggle?.()} }}>
        <circle className="hub-surface" cx="180" cy="180" r={hub} fill={palette.surface} stroke={palette.accent} strokeOpacity=".22" strokeWidth="1.5"/>
        {!compact && <circle cx="180" cy="180" r={Math.max(12, hub-5)} fill="none" stroke={palette.highlight} strokeOpacity=".25" strokeWidth="1"/>}
        {working ? <g pointerEvents="none">
          <circle cx="180" cy="180" r={hub-6} fill="none" stroke={palette.accent} strokeOpacity=".13" strokeWidth="5"/>
          <circle cx="180" cy="180" r={hub-6} pathLength="100" className="hub-progress" transform="rotate(-90 180 180)" fill="none" stroke={palette.accent} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${progress} 100`}/>
          {v.effect === 'orbit' && <g className="hub-orbit">
            <circle cx="180" cy={180-hub+6} r="7" fill={palette.accent} stroke={palette.surface} strokeWidth="2"/>
          </g>}
          <text x="180" y={compact ? 193 : 182} textAnchor="middle" className="hub-percent" fontSize={compact ? 40 : 30} fill={palette.ink} direction="ltr">{progress}%</text>
          {!compact && <text x="180" y="207" textAnchor="middle" fill={palette.accent} fontSize="14" fontWeight="700">{operation || 'جارٍ التحويل'}</text>}
        </g> : <g pointerEvents="none" transform={`translate(180,180) scale(${Math.min(1.13,hub/74)})`}>
          <g transform="translate(-18,-47) scale(.75)">
            <path d={emblem} fill={`url(#${id}-logo)`}/><path d={emblem} transform="rotate(180 24 24)" fill={palette.accent}/>
          </g>
          <text x="0" y="14" textAnchor="middle" fill={palette.ink} fontSize={center.length > 13 ? 13 : 17} fontWeight="780">{center.length > 17 ? center.slice(0,16)+'…' : center}</text>
          <text x="0" y="38" textAnchor="middle" fill={palette.muted} fontSize="13" fontWeight="620">{source}</text>
        </g>}
      </g>
    </g>
  </svg>
}