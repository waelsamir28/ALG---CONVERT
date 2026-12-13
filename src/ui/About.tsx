import { useState } from 'react'
import { ExternalLink, FileText, Heart, ShieldCheck, Sparkles } from 'lucide-react'
import { APP_VERSION } from '../lib/update'
import { desktop, send } from '../lib/native'
import { Modal } from './Common'

export function About(){
  const [licenses,setLicenses]=useState(false)
  function releases(){
    if(desktop)send('openReleases')
    else window.open('https://github.com/waelsamir28/ALG---CONVERT/releases','_blank','noopener,noreferrer')
  }
  return <section className="about-page">
    <div className="section-heading"><div><h1>حول التطبيق</h1><p className="muted">معلومات الإصدار والخصوصية والمصادر المفتوحة.</p></div></div>
    <article className="surface about-hero"><img src="./art/brand.png" alt=""/><div><h2>ALG-CONVERT</h2><span className="latin" dir="ltr">v{APP_VERSION}</span><p>محول ملفات محلي للصور والمستندات والصوت والفيديو والبيانات والملفات الهندسية.</p></div></article>
    <div className="about-cards">
      <article className="surface"><ShieldCheck size={21}/><h3>الخصوصية أولًا</h3><p>تُعالج ملفاتك محليًا. لا تُرسل إلى خادم تحويل؛ بعض المحركات الاختيارية تُنزّل إلى جهازك عند موافقتك.</p></article>
      <article className="surface"><Sparkles size={21}/><h3>تغطية قابلة للتحقق</h3><p>قائمة الصيغ مرتبطة بالتوافق الفعلي، وصفحة المحركات توضح المسارات والتراخيص بدل احتساب امتدادات غير مدعومة.</p></article>
      <article className="surface"><Heart size={21}/><h3>مشروع مفتوح المصدر</h3><p>راجع المصدر وإصدارات Windows المنشورة من صفحة المشروع الرسمية.</p><button className="text-link" onClick={releases}>صفحة الإصدارات الرسمية<ExternalLink size={15}/></button></article>
    </div>
    <div className="surface about-legal"><div><FileText size={20}/><div><h3>التراخيص والإشعارات</h3><p>تتضمن الحزمة إشعارات التبعيات والمحركات. بعض المكونات موزعة وفق GPL أو LGPL وتحتاج إلى مراجعة التزامات التوزيع.</p></div></div>
      <button className="secondary" onClick={()=>setLicenses(true)}>قراءة ملخص التراخيص</button></div>
    {licenses&&<Modal title="ملخص التراخيص" onClose={()=>setLicenses(false)} footer={<button className="secondary" onClick={()=>setLicenses(false)}>إغلاق</button>}>
      <ul className="license-summary">
        <li>ImageMagick WebAssembly وPDF.js وqpdf وTesseract: Apache-2.0.</li>
        <li>Marked وpdf-lib وThree.js وfonteditor-core: MIT؛ بيانات Tesseract للعربية والإنجليزية: MIT.</li>
        <li>FFmpeg WebAssembly: GPL-2.0-or-later؛ LibreDWG: GPL-3.0.</li>
        <li>libheif-js: LGPL-3.0؛ ملفات 7-Zip للقراءة تشمل قيد unRAR إضافةً إلى LGPL.</li>
        <li>يرجى الرجوع إلى إشعارات الحزم وملفات المصدر المرفقة؛ هذا الملخص ليس استشارة قانونية.</li>
      </ul>
    </Modal>}
  </section>
}
