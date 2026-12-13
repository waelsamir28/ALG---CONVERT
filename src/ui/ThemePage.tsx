import { Check, Moon, Palette, SlidersHorizontal, Sun } from 'lucide-react'
import { themes, themeKeys } from '../lib/wheel'
import type { Settings } from '../lib/model'
import type { WheelStyle } from '../lib/wheel'
import { ThemeMark } from './WheelFace'

type Change=(settings:Settings)=>void
export function ThemePage({settings,change,customize}:{settings:Settings;change:Change;customize:()=>void}){
  const preview=settings.wheel.theme
  function updateTheme(theme:WheelStyle['theme']){
    change({...settings,wheel:{...settings.wheel,theme}})
  }
  return <section className="theme-page">
    <div className="section-heading"><div><h1>المظهر</h1><p className="muted">اضبط ألوان مساحة العمل وثيم القائمة الدائرية.</p></div><button className="secondary" onClick={customize}><SlidersHorizontal size={16}/>تخصيص تفاصيل الدائرة</button></div>
    <div className="theme-mode-card surface">
      <div><span className="theme-icon"><Palette size={20}/></span><div><h2>مظهر التطبيق</h2><p className="muted">يُحفظ الاختيار على هذا الجهاز فقط.</p></div></div>
      <div className="theme-options">
        <button aria-pressed={!settings.dark} onClick={()=>change({...settings,dark:false})}><Sun size={17}/>نهاري</button>
        <button aria-pressed={settings.dark} onClick={()=>change({...settings,dark:true})}><Moon size={17}/>ليلي</button>
      </div>
    </div>
    <div className="section-heading theme-wheel-heading"><div><h2>ثيم القائمة الدائرية</h2><p className="muted">اختر لوحة الألوان؛ الشكل والحركة قابلان للتخصيص بشكل مستقل.</p></div><span className="latin">{themes[preview].name}</span></div>
    <div className="theme-card-grid">
      {themeKeys.map(theme=><button key={theme} className="surface theme-card" aria-pressed={settings.wheel.theme===theme} onClick={()=>updateTheme(theme)}>
        <ThemeMark theme={theme} size={66}/><span><strong>{themes[theme].name}</strong><small>{theme==='midnight'?'تباين مناسب للخلفيات الداكنة':'لوحة ألوان متناسقة لقطاعات الدائرة'}</small></span>
        {settings.wheel.theme===theme&&<i><Check size={15}/></i>}
        <div className="theme-swatches" aria-hidden="true">{themes[theme].colors.slice(0,6).map(color=><b key={color} style={{background:color}}/>)}</div>
      </button>)}
    </div>
    <div className="theme-preview surface">
      <div><h3>تأثيرات الحركة</h3><p className="muted">الحركة والسرعة والاستدارة وإعدادات القطاعات المتقدمة في محرر الدائرة.</p></div>
      <button className="secondary" onClick={customize}><SlidersHorizontal size={16}/>فتح محرر الدائرة</button>
    </div>
  </section>
}
