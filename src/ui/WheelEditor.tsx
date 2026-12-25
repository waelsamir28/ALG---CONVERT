import { useEffect, useState, type CSSProperties } from 'react'
import { BoxSelect, Check, Circle, Eye, Grid2X2, Play, RefreshCw, RotateCcw, SlidersHorizontal, Sparkles, Square } from 'lucide-react'
import { useReducedMotion } from 'framer-motion'
import type { Preset, Settings } from '../lib/model'
import { easing, effects, entrances, ranges, shapes, themeKeys, themes, wheelDefaults, wheelGeometry, wheelPalette, wheelPresets, type WheelMetric, type WheelStyle } from '../lib/wheel'
import { Modal, Select, Switch } from './Common'
import { RingIcon } from './Icons'
import { menuItems, ThemeMark, WheelFace } from './WheelFace'
import { GlassMenu } from './GlassMenu'

function Slider({metric, label, suffix, value, change, disabled, replay}: {
  metric: WheelMetric; label: string; suffix: string; value: number; change: (val:number) => void; disabled?: boolean; replay?: () => void
}) {
  const [min,max,step] = ranges[metric]
  const fill = `${100*(value-min)/(max-min)}%`
  return <label className="dial-slider" aria-disabled={disabled}>
    <span>{label}<bdi dir="ltr" className="latin">{value}{suffix}</bdi></span>
    <input type="range" aria-label={label} min={min} max={max} step={step} value={value} disabled={disabled}
      onChange={e => change(+e.target.value)} onPointerUp={replay} onKeyUp={e => { if (e.key !== 'Tab') replay?.() }}
      style={{'--fill':fill} as CSSProperties}/>
  </label>
}
function ShapeIcon({shape}: {shape: WheelStyle['shape']}) {
  const model = wheelGeometry({...wheelDefaults,shape,gap:10,rounding:18},8)
  return <svg width="22" height="22" viewBox="0 0 360 360" aria-hidden="true">
    {model.parts.map(({d},i) => <path key={i} d={d} fill="currentColor"/>)}
  </svg>
}
function CurveIcon({type}: {type: WheelStyle['easing']}) {
  const [x1,y1,x2,y2] = easing[type].curve
  return <svg width="26" height="20" viewBox="0 0 26 20" fill="none" aria-hidden="true">
    <path d={`M2,17 C${2+x1*22},${17-y1*13} ${2+x2*22},${17-y2*13} 24,4`} stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

export function WheelEditor({rank, settings, presets, close, save}: {
  rank: import('../lib/formats').Ranking; settings: Settings; presets: Preset[]; close: () => void; save: (wheel:WheelStyle) => void
}) {
  const [draft, setDraft] = useState(settings.wheel)
  const [tab, setTab] = useState<'shape'|'motion'>('shape')
  const [more, setMore] = useState(false)
  const [sequence, setSequence] = useState(0)
  const [simulation, setSimulation] = useState<{start: number; label: string}>()
  const [percent, setPercent] = useState(0)
  const reduced = useReducedMotion()
  const palette = wheelPalette(draft,settings.dark)
  const update = (partial: Partial<WheelStyle>) => setDraft(prev => ({...prev,...partial}))
  const replay = () => {setSimulation(undefined); setSequence(s => s+1)}
  function demo(label = 'جارٍ التحويل') {
    setPercent(0)
    setSimulation({start:performance.now(), label})
  }
  useEffect(() => {
    if (!simulation) return
    const timer = window.setInterval(() => {
      const next = Math.floor((performance.now()-simulation.start)/48)
      setPercent(Math.min(next,100))
      if (next > 110) setSimulation(undefined)
    }, 48)
    return () => clearInterval(timer)
  }, [simulation])
  function metric(key: WheelMetric, label: string, suffix: string, disabled = false) {
    return <Slider key={key} label={label} metric={key} value={draft[key]} suffix={suffix} disabled={disabled}
      change={val => update({[key]: val})} replay={key === 'duration' ? replay : key === 'speed' && !simulation ? () => demo() : undefined}/>
  }
  const controls = <>
    <button className="text-link reset-wheel" onClick={() => {setDraft(wheelDefaults); setMore(false); replay()}}><RotateCcw size={16}/>استعادة الافتراضي</button>
    <div className="flex items-center gap-3">
      <button className="secondary" onClick={close}>إلغاء</button>
      <button className="primary" onClick={() => save(draft)}><Check size={18}/>حفظ التغييرات</button>
    </div>
  </>
  return <Modal className="wheel-editor" title="تخصيص القائمة الدائرية" icon={<RingIcon size={25}/>} onClose={close} footer={controls}>
    <div className="dial-editor-content">
      <section className="dial-options">
        <div className="dial-display-mode">
          <h3>نمط القائمة السريعة</h3>
          <div className="dial-choice" role="group" aria-label="نمط القائمة السريعة">
            <button aria-pressed={draft.mode==='circle'} onClick={()=>{update({mode:'circle'});replay()}}><Circle size={18}/>قائمة دائرية</button>
            <button aria-pressed={draft.mode==='glass'} onClick={()=>{update({mode:'glass'});replay()}}><Grid2X2 size={18}/>أزرار زجاجية</button>
          </div>
        </div>
        <h3>ثيمات جاهزة للدائرة</h3>
        <div className="dial-presets" role="group" aria-label="ثيمات جاهزة للدائرة">
          {wheelPresets.map(preset => {
            const previewStyle: WheelStyle = { ...wheelDefaults, ...preset.style }
            const active = draft.theme === previewStyle.theme && draft.shape === previewStyle.shape
            return <button key={preset.id} type="button" aria-pressed={active} title={preset.description} onClick={() => { update(preset.style); replay() }}>
              <ThemeMark theme={previewStyle.theme} size={34} appearance={previewStyle}/>
              <span>{preset.name}</span>
            </button>
          })}
        </div>
        <h3>ألوان القائمة</h3>
        <div className="dial-themes" role="group" aria-label="ثيم الدائرة">
          {themeKeys.map(key => <button key={key} aria-pressed={draft.theme === key} onClick={() => {update({theme:key});replay()}}>
            <ThemeMark theme={key}/><span>{themes[key].name}</span>
            {draft.theme === key && <i><Check size={11} strokeWidth={3.5}/></i>}
          </button>)}
        </div>
        <div className="dial-tabs" role="group" aria-label="خيارات الدائرة">
          <button aria-pressed={tab==='shape'} onClick={() => setTab('shape')}><BoxSelect size={17}/>الشكل والانحناءات</button>
          <button aria-pressed={tab==='motion'} onClick={() => setTab('motion')}><Sparkles size={17}/>الحركة والسرعة</button>
        </div>
        {tab === 'shape' ? <div className="dial-panel" key="shape">
          {draft.mode==='circle'?<>
            <div className="dial-choice" role="group" aria-label="شكل القطاعات">
              {(Object.keys(shapes) as WheelStyle['shape'][]).map(shape => <button key={shape} aria-pressed={shape===draft.shape} onClick={() => update({shape})}>
                <ShapeIcon shape={shape}/>{shapes[shape]}
              </button>)}
            </div>
            <div className="dial-grid">
              {metric('size','حجم الدائرة',' px')}{metric('thickness','سماكة الحلقة','%')}
              {metric('rounding','استدارة الزوايا','%')}{metric('gap','تباعد القطاعات',' px')}
              {metric('bend',['tiles','rounded','squircle','capsules'].includes(draft.shape) ? 'ميل القطاعات' : 'انحناء القطاعات','°')}{metric('angle','زاوية البداية','°')}
            </div>
          </>:<>
            <div className="dial-choice glass-shape-choice" role="group" aria-label="شكل الأزرار الزجاجية">
              <button aria-pressed={draft.buttonShape==='rounded'} onClick={()=>update({buttonShape:'rounded'})}><BoxSelect size={20}/>حواف ناعمة</button>
              <button aria-pressed={draft.buttonShape==='pill'} onClick={()=>update({buttonShape:'pill'})}><Circle size={20}/>كبسولة</button>
              <button aria-pressed={draft.buttonShape==='square'} onClick={()=>update({buttonShape:'square'})}><Square size={19}/>مربّع</button>
            </div>
            <div className="dial-grid">
              {metric('size','عرض القائمة',' px')}{metric('buttonHeight','ارتفاع الزر',' px')}
              {metric('gap','المسافة بين الأزرار',' px')}
              <label className="field">عدد الأعمدة<Select label="عدد الأعمدة" value={String(draft.columns)} options={{1:'عمود واحد',2:'عمودان',3:'3 أعمدة',4:'4 أعمدة'}} onChange={columns=>update({columns:+columns})}/></label>
            </div>
          </>}
        </div> : <div className="dial-panel" key="motion">
          <div className="dial-grid motion-grid">
            <label className="field">حركة الظهور<Select label="حركة الظهور" value={draft.entrance} options={entrances}
              onChange={entrance => {update({entrance:entrance as WheelStyle['entrance']}); replay()}}/></label>
            <label className="field">الحركة أثناء العمل<Select label="الحركة أثناء العمل" value={draft.effect} options={effects}
              onChange={effect => {update({effect:effect as WheelStyle['effect']}); demo()}}/></label>
            {metric('duration','مدة الظهور',' ms',draft.entrance === 'none')}{metric('speed','سرعة الحركة','x',draft.effect === 'none')}
          </div>
          <div className="field">منحنى الظهور
            <div className="dial-choice" role="group" aria-label="منحنى الظهور">
              {(Object.keys(easing) as WheelStyle['easing'][]).map(key => <button key={key} aria-pressed={draft.easing === key} disabled={draft.entrance === 'none'} onClick={() => {update({easing:key}); replay()}}>
                <CurveIcon type={key}/>{easing[key].name}
              </button>)}
            </div>
          </div>
          <div className="dial-hover-option"><span>تحريك القطاع عند المرور عليه</span><Switch label="تحريك القطاع عند المرور عليه" checked={draft.hover} onChange={hover => update({hover})}/></div>
          <div className="dial-hover-option"><span>تدرج قوس قزح بين القطاعات</span><Switch label="تدرج قوس قزح بين القطاعات" checked={draft.rainbow} onChange={rainbow => {update({rainbow}); replay()}}/></div>
          <div className="dial-hover-option"><span>سماكة تلقائية حسب عدد الخيارات</span><Switch label="سماكة تلقائية حسب عدد الخيارات" checked={draft.autoFit} onChange={autoFit => {update({autoFit}); replay()}}/></div>
          {reduced && <small className="muted">الحركة متوقفة لأن تقليل الحركة مفعّل في النظام.</small>}
        </div>}
      </section>
      <section className="dial-preview" style={{'--preview-ink':palette.glow,'--preview-scale':draft.size/440} as CSSProperties}>
        <div className="dial-preview-head">
          <h3><Eye size={18}/>معاينة مباشرة</h3>
          <button onClick={() => {setMore(!more); replay()}}><SlidersHorizontal size={15}/>{more ? 'صيغ التحويل' : 'أدوات سريعة'}</button>
        </div>
        <div className="preview-stage">
          <div className="preview-dial">
            {draft.mode==='circle'
              ? <WheelFace key={sequence} preview appearance={draft} dark={settings.dark} more={more} source="PNG" items={menuItems(['png'],more,presets,rank,settings.wheelProfiles)}
                  toggle={() => {setMore(!more);replay()}} onChoose={(_, label) => demo(label)}
                  progress={simulation ? percent : undefined} operation={simulation?.label.slice(0,13)}/>
              : <GlassMenu key={sequence} preview appearance={draft} dark={settings.dark} more={more} source="PNG" items={menuItems(['png'],more,presets,rank,settings.wheelProfiles)}
                  onChoose={(_,label)=>demo(label)} progress={simulation?percent:undefined} operation={simulation?.label.slice(0,18)}/>}
          </div>
        </div>
        <div className="dial-preview-actions">
          <button onClick={replay}><RefreshCw size={15}/>إعادة الظهور</button>
          <button onClick={() => simulation ? setSimulation(undefined) : demo()} aria-pressed={!!simulation}>
            {simulation ? <><Square size={14} fill="currentColor"/>إيقاف التجربة</> : <><Play size={15} fill="currentColor"/>تجربة العمل</>}
          </button>
        </div>
      </section>
    </div>
  </Modal>
}