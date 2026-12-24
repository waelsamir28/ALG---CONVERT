export const themes = {
  royal: { name: 'ملكي عصري', accent: '#1f56d6', colors: ['#1546b8', '#2261e2', '#177bd6', '#0a94c7', '#1d6cc9', '#2b54d8', '#3d4fd4', '#1658b5'] },
  arctic: { name: 'قطبي زجاجي', accent: '#0b8fb5', colors: ['#0e9ec4', '#1187b8', '#1f74b2', '#0b93aa', '#14a7b5', '#2a8dc9', '#3b7fc4', '#0d8da8'] },
  graphite: { name: 'جرافيت معدني', accent: '#40536d', colors: ['#303f54', '#3b4e68', '#485d79', '#526882', '#394b63', '#2e4057', '#445973', '#36485f'] },
  coral: { name: 'مرجاني', accent: '#d9534f', colors: ['#e45a52', '#e86f4c', '#dc4c63', '#c84b70', '#ef7d48', '#d9534f', '#e6645a', '#cc4a5e'] },
  colorful: { name: 'ألوان لطيفة', accent: '#6248c8', colors: ['#087f7d', '#176bb6', '#6242b1', '#b53a60', '#117953', '#985906', '#2059a3', '#ab2f6d'] },
  ocean: { name: 'المحيط', accent: '#2361e8', colors: ['#2486f8', '#3e64ef', '#584ee6', '#385de7', '#226fec', '#107fd7', '#0496c9', '#0d8ceb'] },
  aurora: { name: 'الشفق', accent: '#8d40de', colors: ['#8855f2', '#7242df', '#8c33cf', '#be30bb', '#e03287', '#d135a4', '#be49cd', '#9b52ed'] },
  jade: { name: 'الزمرد', accent: '#058269', colors: ['#04a87a', '#099b67', '#008361', '#00786d', '#007f87', '#008ea0', '#00a09e', '#06a98d'] },
  sunset: { name: 'الغروب', accent: '#d24438', colors: ['#f07321', '#ee5923', '#e54136', '#d92e50', '#cd3068', '#e63b56', '#ec4d37', '#ee6e20'] },
  sandy: { name: 'رملي', accent: '#a06b2f', colors: ['#d9a05b', '#c98a3e', '#b6762f', '#d4a168', '#e0b072', '#c2873b', '#aa6a2a', '#d39a4f'] },
  neon: { name: 'نيون', accent: '#3dffa0', colors: ['#39ff88', '#2bf5e5', '#27c8ff', '#2f7bff', '#f5e13b', '#ff9d2b', '#ff4d6b', '#7dff4f'] },
  midnight: { name: 'الليل', accent: '#75e5ff', colors: ['#25395f', '#263059', '#29234d', '#201e43', '#16203a', '#102741', '#133452', '#1b3f5f'] },
} as const
export const shapes = {
  squircle: 'سكويركل', capsules: 'كبسولات', octagon: 'مثمّنات', fan: 'مروحة',
  ring: 'حلقة', petals: 'بتلات', 'glass-petals': 'بتلات زجاجية', circles: 'دوائر', rounded: 'مربعات مستديرة', hexagon: 'أشكال سداسية', tiles: 'مربعات',
  triangle: 'مثلثات', diamond: 'معيّنات', star: 'نجوم', scallops: 'أصداف', hearts: 'قلوب', clover: 'ورق شجر',
}
export const entrances = { grow: 'تمدد', spring: 'توسع مرن', spiral: 'ازدهار حلزوني', spin: 'دوران', cascade: 'موجة متتابعة', fade: 'تلاشٍ', none: 'بدون حركة' }
export const effects = { orbit: 'مدار ضوئي', pulse: 'نبض', glow: 'نبض ضوئي', wave: 'موجة', none: 'بدون حركة' }
export const easing = {
  smooth: {name: 'سلس', curve: [0.2, 0.75, 0.25, 1]},
  linear: {name: 'خطي', curve: [0, 0, 1, 1]},
  spring: {name: 'مرن', curve: [0.3, 1.5, 0.5, 1]},
}

// Ranges are shared by the sliders and by migration of locally saved settings.
export const ranges = {
  size: [280, 440, 10], thickness: [19, 28, 1], gap: [0, 14, 1],
  rounding: [0, 100, 1], bend: [-22, 22, 1], angle: [-180, 180, 1],
  duration: [150, 1000, 50], speed: [0.5, 2, 0.25], buttonHeight: [48, 88, 2],
} as const
export type WheelMetric = keyof typeof ranges
export type WheelStyle = Record<WheelMetric, number> & {
  theme: keyof typeof themes; shape: keyof typeof shapes; entrance: keyof typeof entrances
  effect: keyof typeof effects; easing: keyof typeof easing; hover: boolean; rainbow: boolean; autoFit: boolean
  mode: 'circle' | 'glass'; buttonShape: 'rounded' | 'pill' | 'square'; columns: number
}
export type WheelPreset = {
  id: string; name: string; description: string; style: Partial<WheelStyle>
}
export const wheelPresets: WheelPreset[] = [
  { id: 'studio-royal', name: 'استوديو ملكي', description: 'سكويركل عصري بأزرق ملكي', style: { theme: 'royal', shape: 'squircle', thickness: 25, gap: 6, rounding: 68, bend: 0, angle: 0, entrance: 'spring', effect: 'orbit', rainbow: false } },
  { id: 'crystal-glass', name: 'كريستال زجاجي', description: 'بتلات شفافة بتدرج قطبي', style: { theme: 'arctic', shape: 'glass-petals', thickness: 25, gap: 6, rounding: 64, bend: 0, angle: 0, entrance: 'spiral', effect: 'glow', rainbow: false } },
  { id: 'capsule-clean', name: 'كبسولات هادئة', description: 'أقراص دائرية مريحة للعين', style: { theme: 'ocean', shape: 'capsules', thickness: 24, gap: 7, rounding: 85, bend: 0, angle: 0, entrance: 'cascade', effect: 'orbit', rainbow: false } },
  { id: 'graphite-pro', name: 'جرافيت احترافي', description: 'مثمّنات هندسية دقيقة', style: { theme: 'graphite', shape: 'octagon', thickness: 24, gap: 7, rounding: 18, bend: 0, angle: 0, entrance: 'grow', effect: 'pulse', rainbow: false } },
  { id: 'emerald-ring', name: 'حلقة زمردية', description: 'حلقة متصلة بأخضر زمردي', style: { theme: 'jade', shape: 'ring', thickness: 24, gap: 5, rounding: 40, bend: 0, angle: 0, entrance: 'spin', effect: 'orbit', rainbow: false } },
  { id: 'coral-bloom', name: 'تفتح مرجاني', description: 'بتلات دافئة بحركة مرنة', style: { theme: 'coral', shape: 'petals', thickness: 26, gap: 7, rounding: 66, bend: 6, angle: 0, entrance: 'spring', effect: 'wave', rainbow: false } },
  { id: 'aurora-fan', name: 'مروحة الشفق', description: 'شفرات منحنية مفعمة بالحيوية', style: { theme: 'aurora', shape: 'fan', thickness: 25, gap: 5, rounding: 35, bend: 12, angle: 0, entrance: 'spin', effect: 'glow', rainbow: false } },
  { id: 'midnight-pro', name: 'ليل سينمائي', description: 'تباين داكن مع لمعة سماوية', style: { theme: 'midnight', shape: 'octagon', thickness: 25, gap: 6, rounding: 22, bend: 0, angle: 0, entrance: 'spiral', effect: 'glow', rainbow: false } },
  { id: 'cyber-neon', name: 'نيون تقني', description: 'أشكال سداسية مضيئة وجريئة', style: { theme: 'neon', shape: 'hexagon', thickness: 24, gap: 8, rounding: 14, bend: 0, angle: 0, entrance: 'spin', effect: 'pulse', rainbow: false } },
  { id: 'sunset-warm', name: 'غروب دافئ', description: 'دوائر متناسقة بألوان دافئة', style: { theme: 'sunset', shape: 'circles', thickness: 24, gap: 8, rounding: 50, bend: 0, angle: 0, entrance: 'cascade', effect: 'wave', rainbow: false } },
]
export const wheelDefaults: WheelStyle = {
  theme: 'royal', shape: 'squircle', size: 370, thickness: 25, gap: 6, rounding: 68, bend: 0, angle: 0,
  entrance: 'spring', effect: 'orbit', easing: 'smooth', duration: 380, speed: 1, hover: true, rainbow: false, autoFit: false,
  mode: 'circle', buttonShape: 'rounded', columns: 2, buttonHeight: 62,
}
const previousWheelDefaults = {
  theme: 'ocean', shape: 'ring', size: 360, thickness: 25, gap: 5, rounding: 32, bend: 0, angle: 0,
  entrance: 'spin', effect: 'orbit', easing: 'smooth', duration: 400, speed: 1, hover: true,
}
const colorfulWheelDefaults = {
  theme: 'colorful', shape: 'petals', size: 360, thickness: 25, gap: 7, rounding: 64, bend: 0, angle: 0,
  entrance: 'spin', effect: 'orbit', easing: 'smooth', duration: 400, speed: 1, hover: true,
}
export const themeKeys = Object.keys(themes) as WheelStyle['theme'][]
export function wheelPreferences(saved?: Partial<WheelStyle>): WheelStyle {
  const style = {...wheelDefaults}
  if (!saved) return style
  // Upgrade an untouched default wheel to the newly selected colorful petal design,
  // while keeping every preference that the user has customized.
  const keys = Object.keys(previousWheelDefaults) as (keyof typeof previousWheelDefaults)[]
  if (keys.every(key => saved[key] === previousWheelDefaults[key])) return style
  if (keys.every(key => saved[key] === colorfulWheelDefaults[key])) return style
  const pick = <T extends string>(key: T | undefined, values: Record<T,unknown>, fallback: T) =>
    key && Object.prototype.hasOwnProperty.call(values,key) ? key : fallback
  style.theme = pick(saved.theme, themes, style.theme)
  style.shape = pick(saved.shape, shapes, style.shape)
  style.entrance = pick(saved.entrance, entrances, style.entrance)
  style.effect = pick(saved.effect, effects, style.effect)
  style.easing = pick(saved.easing, easing, style.easing)
  if (typeof saved.hover === 'boolean') style.hover = saved.hover
  if (typeof saved.rainbow === 'boolean') style.rainbow = saved.rainbow
  if (typeof saved.autoFit === 'boolean') style.autoFit = saved.autoFit
  style.mode = pick(saved.mode, {circle: true, glass: true}, style.mode)
  style.buttonShape = pick(saved.buttonShape, {rounded: true, pill: true, square: true}, style.buttonShape)
  if (typeof saved.columns === 'number' && Number.isFinite(saved.columns)) style.columns = Math.max(1, Math.min(4, Math.round(saved.columns)))
  for (const key of Object.keys(ranges) as WheelMetric[]) {
    const [min,max] = ranges[key]
    const value = saved[key]
    if (typeof value === 'number' && Number.isFinite(value)) style[key] = Math.max(min, Math.min(max,value))
  }
  return style
}

export function wheelPalette(style: WheelStyle, dark: boolean) {
  const theme = themes[style.theme]
  const night = style.theme === 'midnight'
  return {
    accent: night ? theme.accent : dark ? '#ffffff' : theme.accent,
    surface: night ? '#0c162d' : dark ? '#172439' : '#ffffff',
    ink: night || dark ? '#f4f8ff' : '#162544',
    muted: night || dark ? '#afc3dc' : '#65748e',
    label: night ? '#c9f3ff' : '#ffffff',
    hoverInk: night ? '#102440' : theme.accent,
    highlight: night ? '#77eaff' : '#ffffff',
    glow: night ? '#478fea' : theme.accent,
    colors: theme.colors,
  }
}

const radians = Math.PI / 180
const tidy = (n: number) => +n.toFixed(2)
const point = (angle: number, radius: number) => [tidy(180 + Math.sin(angle) * radius), tidy(180 - Math.cos(angle) * radius)]

// SVG and WPF both accept these path commands. Build the geometry only once,
// including the true clickable contour of each rounded or swept sector.
function outline(style: WheelStyle, angle: number, count: number, inner: number, outer: number, gap: number) {
  const round = style.rounding / 100
  const bend = style.bend * radians
  const mid = (inner + outer) / 2
  if (style.shape === 'tiles' || style.shape === 'rounded' || style.shape === 'squircle' || style.shape === 'capsules') {
    const [x, y] = point(angle, mid)
    const isCapsule = style.shape === 'capsules'
    const isSquircle = style.shape === 'squircle'
    const h = (outer - inner) / 2
    const w = isCapsule ? h * 1.18 : isSquircle ? h * 1.06 : h
    const corner = isCapsule
      ? h * 0.92
      : isSquircle
        ? h * (0.48 + 0.34 * round)
        : h * (style.shape === 'rounded' ? Math.max(.38,round) : round)
    const rot = isCapsule || isSquircle ? angle + bend : bend
    const cosR = Math.cos(rot), sinR = Math.sin(rot)
    const tile = (u: number, v: number) => [tidy(x + u*cosR - v*sinR), tidy(y + v*cosR + u*sinR)]
    const a = Math.max(0, w - corner)
    const b = Math.max(0, h - corner)
    return `M${tile(-a,-h)} L${tile(a,-h)} Q${tile(w,-h)} ${tile(w,-b)} L${tile(w,b)} Q${tile(w,h)} ${tile(a,h)} L${tile(-a,h)} Q${tile(-w,h)} ${tile(-w,b)} L${tile(-w,-b)} Q${tile(-w,-h)} ${tile(-a,-h)} Z`
  }
  const petal = style.shape === 'petals' || style.shape === 'glass-petals'
  const half = Math.min(Math.PI/count, petal ? .62 : Math.PI)
  const at = (t: number, side: number) => {
    const radius = inner + (outer-inner)*t
    return point(angle + (t-.5)*bend + side*(half-gap/(2*radius)), radius)
  }
  if (style.shape === 'fan') {
    const sweep = bend + 0.19
    const fat = (t: number, side: number) => {
      const radius = inner + (outer-inner)*t
      return point(angle + (t-.35)*sweep + side*(half-gap/(2*radius)), radius)
    }
    return `M${fat(0,-0.88)} Q${fat(0.5,-1.05)} ${fat(1,-0.92)} Q${fat(1.12,0)} ${fat(1,0.92)} Q${fat(0.5,1.02)} ${fat(0,0.88)} A${inner},${inner} 0 0 0 ${fat(0,-0.88)} Z`
  }
  if (style.shape === 'scallops') {
    const bumps = 3, depth = .14
    let path = `M${at(0,-1)} L${at(1,-1)}`
    for (let k = 0; k < bumps; k++) {
      const s0 = -1 + 2*k/bumps, s1 = -1 + 2*(k+1)/bumps
      path += ` Q${at(1+depth,(s0+s1)/2)} ${at(1,s1)}`
    }
    return path + ` L${at(0,1)} A${inner},${inner} 0 0 0 ${at(0,-1)} Z`
  }
  if (style.shape === 'hearts' || style.shape === 'clover') {
    const leaf = style.shape === 'clover'
    const lobe = leaf ? .5 : .62, tip = leaf ? .42 : .56
    return `M${at(0,1)} C${at(1,tip)} ${at(1,1)} ${at(.5,1)} C${at(1+lobe,1)} ${at(1+lobe,-1)} ${at(.5,-1)} C${at(.5-lobe,-1)} ${at(0-lobe,1)} ${at(-.5,1)} C${at(-1+lobe,1)} ${at(1-lobe,-1)} ${at(0,-1)} C${at(-1+lobe,-1)} ${at(1-lobe,1)} ${at(0,1)} Z`
  }
  if (petal) {
    const side = .09 + .35 * round
    const end = .32 + .49 * round
    return `M${at(1,0)} C${at(1,end)} ${at(.5+side,1)} ${at(.5,1)} C${at(.5-side,1)} ${at(0,end)} ${at(0,0)} C${at(0,-end)} ${at(.5-side,-1)} ${at(.5,-1)} C${at(.5+side,-1)} ${at(1,-end)} ${at(1,0)} Z`
  }
  const cut = round * (outer-inner) * .47
  const a = 1 - Math.min(.95,cut/(outer*half-gap/2))
  const b = 1 - Math.min(.95,cut/(inner*half-gap/2))
  const s = cut/(outer-inner)
  const c = s + (1-2*s)/3
  return `M${at(1,-a)} A${outer},${outer} 0 0 1 ${at(1,a)} Q${at(1,1)} ${at(1-s,1)} C${at(1-c,1)} ${at(c,1)} ${at(s,1)} Q${at(0,1)} ${at(0,b)} A${inner},${inner} 0 0 0 ${at(0,-b)} Q${at(0,-1)} ${at(s,-1)} C${at(c,-1)} ${at(1-c,-1)} ${at(1-s,-1)} Q${at(1,-1)} ${at(1,-a)} Z`
}

export function wheelGeometry(style: WheelStyle, count: number) {
  const tileShape = style.shape === 'tiles' || style.shape === 'rounded' || style.shape === 'squircle' || style.shape === 'capsules'
  const circleShape = style.shape === 'circles'
  const polygonSides = style.shape === 'triangle' ? 3 : style.shape === 'diamond' ? 4 : style.shape === 'star' ? 10 : style.shape === 'hexagon' ? 6 : style.shape === 'octagon' ? 8 : 0
  const gap = style.gap * 360 / style.size
  // With many options, slim the ring so sectors stay readable instead of crowding.
  const thickness = style.autoFit && count > 6 ? Math.max(19,style.thickness-(count-6)*1.5) : style.thickness
  const middle = tileShape ? 128 : 172 - thickness*1.8
  const baseWidth = Math.min(2*middle*Math.sin(Math.PI/count)/Math.SQRT2,74)-gap*.64-(28-thickness)*1.55
  const width = tileShape ? baseWidth : circleShape || polygonSides ? Math.min(76,baseWidth) : thickness*3.6
  const hub = tileShape ? Math.min(82,middle-width*.71-4) : middle-width/2-6
  const parts = Array.from({length:count}, (_, i) => {
    const angle = i * 2*Math.PI/count + style.angle*radians
    const [x,y] = point(angle,middle)
    // Changed from `const` to `let` so circle and polygon shapes can override the default outline path
    let d = outline(style,angle,count,tidy(middle-width/2),tidy(middle+width/2),gap)
    if(circleShape){
      const radius=tidy(width*.47)
      d=`M${tidy(x-radius)} ${tidy(y)} A${radius} ${radius} 0 1 0 ${tidy(x+radius)} ${tidy(y)} A${radius} ${radius} 0 1 0 ${tidy(x-radius)} ${tidy(y)} Z`
    }else if(polygonSides){
      const radius=width*(style.shape==='triangle'?.74:style.shape==='diamond'?.66:style.shape==='star'?.62:style.shape==='octagon'?.57:.55)
      const corners=Array.from({length:polygonSides},(_,corner)=>{
        const step=2*Math.PI/polygonSides
        const reach=style.shape==='star'&&corner%2?radius*.48:radius
        const theta=angle-Math.PI/2+(style.shape==='star'?.32:style.shape==='octagon'?Math.PI/8:0)+corner*step
        return [tidy(x+Math.cos(theta)*reach),tidy(y+Math.sin(theta)*reach)]
      })
      d=`M${corners[0].join(' ')} ${corners.slice(1).map(([cx,cy])=>`L${cx} ${cy}`).join(' ')} Z`
    }
    return {d,x,y,dx:tidy(Math.sin(angle)*4),dy:tidy(-Math.cos(angle)*4),color:Math.floor(i*8/count)}
  })
  return {hub:tidy(hub), parts, scale:tidy(tileShape ? Math.min(1,width/62) : Math.min(1, width/80))}
}
