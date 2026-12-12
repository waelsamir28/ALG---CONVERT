import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { checkWheel } from './wheel-check.mjs'

const server = await preview({preview:{host:'127.0.0.1',port:4182}})
const origin = server.resolvedUrls.local[0]
const browser = await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
const page = await browser.newPage({viewport:{width:1350,height:820}})
const errors = []
const external = []
page.on('pageerror', e => errors.push(e.message))
page.on('request', req => {
  if (/^https?:/.test(req.url()) && !req.url().startsWith(origin)) external.push(req.url())
})
const click = name => page.getByRole('button', {name,exact:true}).last().click()
const input = page.locator('input[type="file"]').first()
const close = () => page.locator('.modal-head button').click()
const run = async () => {
  await page.locator('.modal-actions .primary').click()
  await page.getByText('اكتمل التحويل',{exact:true}).waitFor()
}
async function download(trigger) {
  const pending = page.waitForEvent('download')
  await trigger()
  const file = await pending
  return readFile(await file.path())
}
try {
  await page.goto(origin)
  await page.waitForSelector('.dropzone')
  assert.equal(await page.locator('html').getAttribute('dir'),'rtl')
  assert.equal(await page.locator('.quick-tool').count(),6)
  assert.equal(await page.locator('.history-row').count(),0)
  await click('الوضع الليلي')
  await page.reload()
  await page.waitForSelector('html[data-theme=dark]')
  await click('الوضع النهاري')
  await input.setInputFiles(['public/art/alg.png','public/samples/guide.pdf'])
  await page.locator('.queue-item select').first().selectOption('webp')
  await page.locator('.queue-item select').last().selectOption('txt')
  await run()
  const combined = unzipSync(await download(() => click('تنزيل الكل ZIP')))
  assert.equal(Buffer.from(combined['alg.webp'].slice(8,12)).toString(),'WEBP')
  assert.ok(combined['guide.txt'].length > 30)
  await close()
  await page.reload()
  await page.waitForSelector('.history-row')
  assert.equal(await page.locator('.history-row').count(),2)
  await click('سجل التحويلات')
  await page.locator('.history-filters select').selectOption('txt')
  assert.equal(await page.locator('.history-row').count(),1)
  await click('الرئيسية')
  await click('دمج PDF')
  await input.setInputFiles(['public/samples/guide.pdf','public/art/alg.png'])
  await run()
  const pdf = await download(() => click('تنزيل الملف'))
  assert.equal(pdf.subarray(0,5).toString(),'%PDF-')
  await close()
  await click('جميع الأدوات')
  await click('تقسيم PDF')
  await input.setInputFiles({name:'merged.pdf', mimeType:'application/pdf',buffer:pdf})
  await run()
  const pages = unzipSync(await download(() => click('تنزيل الملف')))
  assert.equal(Object.keys(pages).length,2)
  await close()
  await click('استخراج النصوص')
  await input.setInputFiles('public/samples/guide.pdf')
  await run()
  const recognized = (await download(() => click('تنزيل الملف'))).toString()
  assert.match(recognized,/ALG/i)
  assert.match(recognized,/[\u0600-\u06ff]/)
  await close()
  const wav = Buffer.alloc(16044)
  wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22)
  wav.writeUInt32LE(8000,24); wav.writeUInt32LE(16000,28); wav.writeUInt16LE(2,32)
  wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(16000,40)
  await input.setInputFiles({name:'mono.wav', mimeType:'audio/wav', buffer:wav})
  await page.locator('.queue-item select').selectOption('ogg')
  await run()
  assert.equal((await download(() => click('تنزيل الملف'))).subarray(0,4).toString(), 'OggS')
  await close()
  // Two 17x11 GIF frames exercise the video tool and padding for odd dimensions.
  const gif = Buffer.from('R0lGODlhEQALAIEAABl3+gAAAAAAAAAAACH/C05FVFNDQVBFMi4wAwEAAAAh+QQACgAAACwAAAAAEQALAAAIGAABCBxIsKDBgwgTKlzIsKHDhxAjSoQYEAAh+QQBCgABACwAAAAAEQALAIH/8n0AAAAAAAAAAAAIGAABCBxIsKDBgwgTKlzIsKHDhxAjSoQYEAA7','base64')
  await click('تحويل الفيديو')
  await input.setInputFiles({name:'video.gif', mimeType:'image/gif', buffer:gif})
  await page.locator('.queue-item select').selectOption('mov')
  await run()
  assert.equal((await download(() => click('تنزيل الملف'))).subarray(4,8).toString(), 'ftyp')
  await close()
  await checkWheel(page)
  await page.getByTitle('تجربة القائمة الدائرية').click()
  await page.keyboard.press('Tab')
  await page.getByText('تدوير', {exact:true}).waitFor()
  await page.keyboard.press('Escape')
  const dataTransfer = await page.evaluateHandle(async () => {
    const dt = new DataTransfer()
    dt.items.add(new File([await (await fetch('./art/alg.png')).blob()], 'drag.png', {type:'image/png'}))
    return dt
  })
  // Hold the worker request briefly so a fast conversion's live meter is observable.
  await page.route('**/convert.worker.js', async route => {
    await new Promise(resolve => setTimeout(resolve,450))
    await route.continue()
  }, {times:1})
  await page.dispatchEvent('.dropzone','dragover',{ctrlKey:true,dataTransfer,clientX:456,clientY:320})
  const jpg = await download(async () => {
    await page.dispatchEvent('.sector[aria-label="JPG"] .sector-target','drop',{dataTransfer,ctrlKey:true})
    const meter = page.locator('.wheel-status .wheel-face')
    assert.equal(await meter.getAttribute('data-theme-name'),'aurora')
    assert.equal(await meter.getAttribute('data-work'),'wave')
  })
  assert.equal(jpg.readUInt16BE(0),0xffd8)
  await page.locator('.wheel-status').waitFor({state:'detached'})
  await input.setInputFiles([
    {name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid')},
    {name:'good.png',mimeType:'image/png',buffer:await readFile('public/art/alg.png')},
  ])
  await page.locator('.modal-actions .primary').click()
  await page.locator('.queue-item .job-error').waitFor()
  await page.locator('.queue-item .success').waitFor()
  await close()
  await page.setViewportSize({width:390,height:844})
  assert.equal(await page.evaluate(() => document.body.scrollWidth),390)
  assert.deepEqual(errors,[])
  assert.deepEqual(external,[])
  console.log('Passed: dashboard, history, theme, batch, PDF, OCR, audio, GIF to MOV, ZIP, Ctrl drop, Tab, partial failures, mobile, no external requests.')
} finally {
  await browser.close()
  await server.close()
}