import { Check, Moon, Palette, SlidersHorizontal, Sparkles, Sun } from 'lucide-react'
import { themes, themeKeys, wheelDefaults, wheelPresets, type WheelPreset, type WheelStyle } from '../lib/wheel'
import type { Settings } from '../lib/model'
import { ThemeMark } from './WheelFace'

type Change = (settings: Settings) => void

export function ThemePage({ settings, change, customize }: { settings: Settings; change: Change; customize: () => void }) {
  const preview = settings.wheel.theme
  function updateTheme(theme: WheelStyle['theme']) {
    change({ ...settings, wheel: { ...settings.wheel, theme } })
  }
  function applyPreset(preset: WheelPreset) {
    change({ ...settings, wheel: { ...settings.wheel, ...preset.style } })
  }
  const isPresetActive = (preset: WheelPreset) =>
    preset.style.theme === settings.wheel.theme && preset.style.shape === settings.wheel.shape

  return (
    <section className="theme-page">
      <div className="section-heading">
        <div>
          <h1>المظهر وثيمات الدائرة</h1>
          <p className="muted">اختر وضع التطبيق أو طبّق ثيمًا جاهزًا متكاملًا للدائرة بضغطة واحدة.</p>
        </div>
        <button className="secondary" onClick={customize}>
          <SlidersHorizontal size={16} />
          تخصيص تفاصيل الدائرة
        </button>
      </div>

      <div className="theme-mode-card surface">
        <div>
          <span className="theme-icon"><Palette size={20} /></span>
          <div>
            <h2>مظهر التطبيق</h2>
            <p className="muted">يُحفظ الاختيار على هذا الجهاز فقط.</p>
          </div>
        </div>
        <div className="theme-options">
          <button aria-pressed={!settings.dark} onClick={() => change({ ...settings, dark: false })}>
            <Sun size={17} />نهاري
          </button>
          <button aria-pressed={settings.dark} onClick={() => change({ ...settings, dark: true })}>
            <Moon size={17} />ليلي
          </button>
        </div>
      </div>

      <div className="section-heading theme-wheel-heading">
        <div>
          <h2><Sparkles size={18} className="inline-heading-icon" />ثيمات جاهزة للدائرة (الشكل + الألوان + الحركة)</h2>
          <p className="muted">10 تصاميم متكاملة ومُعدّة مسبقًا لتغيير شكل الدائرة فورًا.</p>
        </div>
        <span className="theme-count-pill">{wheelPresets.length} ثيمات جاهزة</span>
      </div>

      <div className="wheel-preset-grid">
        {wheelPresets.map(preset => {
          const active = isPresetActive(preset)
          const previewStyle: WheelStyle = { ...wheelDefaults, ...preset.style }
          const palette = themes[previewStyle.theme]
          return (
            <button
              key={preset.id}
              type="button"
              className="surface wheel-preset-card"
              aria-pressed={active}
              onClick={() => applyPreset(preset)}
            >
              <ThemeMark theme={previewStyle.theme} size={64} appearance={previewStyle} />
              <div className="wheel-preset-info">
                <strong>{preset.name}</strong>
                <small>{preset.description}</small>
                <div className="theme-swatches" aria-hidden="true">
                  {palette.colors.slice(0, 5).map(color => <b key={color} style={{ background: color }} />)}
                </div>
              </div>
              {active && <i className="wheel-preset-check"><Check size={14} /></i>}
            </button>
          )
        })}
      </div>

      <div className="section-heading theme-wheel-heading">
        <div>
          <h2>لوحات ألوان الدائرة</h2>
          <p className="muted">غيّر الألوان فقط مع الاحتفاظ بشكل وحركة الدائرة الحالية.</p>
        </div>
        <span className="latin">{themes[preview].name}</span>
      </div>

      <div className="theme-card-grid">
        {themeKeys.map(theme => (
          <button
            key={theme}
            className="surface theme-card"
            aria-pressed={settings.wheel.theme === theme}
            onClick={() => updateTheme(theme)}
          >
            <ThemeMark theme={theme} size={64} appearance={settings.wheel} />
            <span>
              <strong>{themes[theme].name}</strong>
              <small>{theme === 'midnight' ? 'تباين مناسب للخلفيات الداكنة' : 'لوحة ألوان متناسقة لقطاعات الدائرة'}</small>
            </span>
            {settings.wheel.theme === theme && <i><Check size={15} /></i>}
            <div className="theme-swatches" aria-hidden="true">
              {themes[theme].colors.slice(0, 6).map(color => <b key={color} style={{ background: color }} />)}
            </div>
          </button>
        ))}
      </div>

      <div className="theme-preview surface">
        <div>
          <h3>تأثيرات الحركة والأشكال المتقدمة</h3>
          <p className="muted">تحكّم في السماكة والزوايا وسرعة الحركة وأكثر من 17 شكلًا مختلفًا للدائرة.</p>
        </div>
        <button className="secondary" onClick={customize}>
          <SlidersHorizontal size={16} />
          فتح محرر الدائرة
        </button>
      </div>
    </section>
  )
}
