# wheel-check.mjs

import assert from 'node:assert/strict'
export async function checkWheel(page) {
  const editor = page.locator('.wheel-editor')
  const button = (name, parent = editor) => parent.getByRole('button', {name,exact:true})
  const click = name => button(name).click()
  const navigate = async name => {
    const menu=page.locator('.topbar .mobile-menu')
    if(await menu.getAttribute('aria-expanded')!=='true')await menu.click()
    await page.getByRole('button',{name,exact:true}).click()
  }
  const slide = (label, value) => editor.getByRole('slider',{name:label,exact:true}).fill(String(value))
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('alg.preferences')))
  const face = editor.locator('.wheel-face')
  const path = () => face.locator('.sector-target').first().getAttribute('d')
  const animation = selector => editor.locator(selector).first().evaluate(el => getComputedStyle(el).animationName)

  // Migrate an untouched previous default wheel, preserving its surrounding settings.
  const previousDefaultWheel = {theme:'ocean',shape:'ring',size:360,thickness:25,gap:5,rounding:32,bend:0,angle:0,
    entrance:'spin',effect:'orbit',easing:'smooth',duration:400,speed:1,hover:true}
  await page.evaluate(wheel => {
    const value = JSON.parse(localStorage.getItem('alg.preferences'))
    localStorage.setItem('alg.preferences',JSON.stringify({...value,concurrency:2,wheel}))
  }, previousDefaultWheel)
  await page.reload()
  await page.waitForFunction(() => {
    const value = JSON.parse(localStorage.getItem('alg.preferences'))
    return value?.wheel?.theme === 'colorful' && value?.wheel?.shape === 'petals'
  })
  // Older settings without a wheel also receive the new design without losing other preferences.
  await page.evaluate(() => {
    const value = JSON.parse(localStorage.getItem('alg.preferences'))
    delete value.wheel
    localStorage.setItem('alg.preferences',JSON.stringify(value))
  })
  await page.reload()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('alg.preferences'))?.wheel?.theme === 'colorful')
  await button('تخصيص الدائرة',page).click()
  const original = await stored()
  assert.equal(original.concurrency,2)
  assert.equal(original.wheel.theme,'colorful')
  assert.equal(original.wheel.shape,'petals')
  const themes = editor.locator('.dial-themes button')
  assert.equal(await themes.count(),8)
  const colors = new Set()
  for (const theme of await themes.all()) {
    await theme.click()
    colors.add(await face.locator('stop').first().getAttribute('stop-color'))
  }
  assert.equal(colors.size,8)
  const layouts = new Set()
  for (const name of ['مربعات','حلقة','بتلات']) {
    await click(name); layouts.add(await path())
  }
  assert.equal(layouts.size,3)
  await click('الشفق')
  for (const [label,val] of [['استدارة الزوايا',68],['انحناء القطاعات',14],['تباعد القطاعات',9],['زاوية البداية',-12],['سماكة الحلقة',24]]) {
    const before = await path()
    await slide(label,val)
    assert.notEqual(await path(),before)
  }
  await slide('حجم الدائرة',400)
  const expected = await path()
  await click('أزرار زجاجية')
  const glassPreview=editor.locator('.glass-menu.is-preview')
  await glassPreview.waitFor()
  await click('كبسولة')
  await slide('ارتفاع الزر',70)
  await editor.getByRole('combobox',{name:'عدد الأعمدة'}).selectOption('3')
  assert.equal(await glassPreview.evaluate(el=>getComputedStyle(el).getPropertyValue('--menu-columns').trim()),'3')
  await click('قائمة دائرية')
  await click('الحركة والسرعة')
  const entrance = editor.getByRole('combobox',{name:'حركة الظهور'})
  const work = editor.getByRole('combobox',{name:'الحركة أثناء العمل'})
  for (const [value,animationName] of [['grow','dial-open'],['fade','dial-fade'],['none','none'],['spin','dial-spin']]) {
    await entrance.selectOption(value)
    assert.equal(await animation('.dial-motion'),animationName)
  }
  await entrance.selectOption('cascade')
  await click('مرن')
  await slide('مدة الظهور',600)
  await click('إعادة الظهور')
  assert.equal(await animation('.sector-motion'),'dial-open')
  await slide('سرعة الحركة',1.5)
  for (const [value,selector,animationName] of [['pulse','.dial-parts','dial-pulse'],['orbit','.hub-orbit','dial-orbit'],['none','.dial-parts','none'],['wave','.sector-motion','dial-wave']]) {
    await work.selectOption(value)
    assert.equal(await animation(selector),animationName)
  }
  await click('إيقاف التجربة')
  await click('أدوات سريعة')
  await button('تدوير وقلب الصور').waitFor()
  await click('صيغ التحويل')
  assert.deepEqual(await stored(),original)
  await click('حفظ التغييرات')
  await page.reload()
  await page.getByTitle('تجربة القائمة الدائرية').click()
  const actual = page.locator('.wheel-anchor .wheel-face')
  assert.equal(await actual.getAttribute('data-theme-name'),'aurora')
  assert.equal(await actual.locator('.sector-target').first().getAttribute('d'),expected)
  assert.equal(await actual.evaluate(el => el.clientWidth),400)
  const after = await stored()
  assert.deepEqual(after.wheel,{theme:'aurora',shape:'petals',size:400,thickness:24,gap:9,rounding:68,bend:14,angle:-12,entrance:'cascade',effect:'wave',easing:'spring',duration:600,speed:1.5,hover:true,rainbow:false,autoFit:false,mode:'circle',buttonShape:'pill',columns:3,buttonHeight:70})
  await page.locator('.customize-wheel').click()
  await click('استعادة الافتراضي')
  await click('إلغاء')
  assert.equal(await actual.getAttribute('data-shape'),'petals')
  await page.keyboard.press('Escape')
  await page.evaluate(value=>localStorage.setItem('alg.preferences',JSON.stringify({...value,wheel:{...value.wheel,mode:'glass'}})),after)
  await page.reload()
  await page.getByTitle('تجربة القائمة الدائرية').click()
  await page.locator('.wheel-anchor-glass .glass-menu').waitFor()
  assert.equal(await page.locator('.glass-menu-action').count(),8)
  await page.keyboard.press('Escape')
  await page.evaluate(value=>localStorage.setItem('alg.preferences',JSON.stringify(value)),after)
  await page.reload()
  await navigate('الإعدادات')
  await page.locator('.wheel-preference').click()
  await page.setViewportSize({width:390,height:844})
  assert.equal(await editor.evaluate(el => el.scrollWidth <= el.clientWidth),true)
  await click('تجربة العمل')
  assert.equal(await face.getAttribute('data-work'),'wave')
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await animation('.sector-motion'),'none')
  await page.emulateMedia({reducedMotion:'no-preference'})
  await click('إلغاء')
  await page.setViewportSize({width:1350,height:820})
  await navigate('الرئيسية')
  assert.deepEqual(await stored(),after)
  console.log('Passed: 8 wheel themes, 3 layouts, curvature, animations, desktop/mobile preview, migration, persistence and cancellation.')
}


