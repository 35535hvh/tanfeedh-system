/**
 * تشغيل نسخة الويب: يربط طلبات /api بالخادم الداخلي، ويهيئ الحفظ والطباعة عبر إمكانات الصفحة،
 * ثم يشغّل نفس تطبيق النظام (js/app.js) دون أي تغيير.
 */
import { initBackend, handleApi, resetBackend } from './backend.js';

const { persistent } = initBackend();

const realFetch = window.fetch.bind(window);
window.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url, location.href);
  if (!url.pathname.startsWith('/api/')) return realFetch(input, init);
  await new Promise((r) => setTimeout(r, 0));
  return handleApi((init.method || 'GET').toUpperCase(), url, init.body);
};

// الحفظ: إمكانية «downloads» للصفحة المستضافة، أو التنزيل العادي عند فتح الملف خارجها
let downloadsP = null;
const downloads = () => {
  if (!downloadsP) downloadsP = window.claude?.use ? window.claude.use('downloads').catch(() => null) : Promise.resolve(null);
  return downloadsP;
};
const DOWNLOAD_ERRORS = {
  rejected_extension: 'صيغة الملف غير مسموحة هنا.',
  too_large: 'الملف أكبر من المسموح.',
  rate_limited: 'هناك نافذة حفظ مفتوحة بالفعل. حاول بعد لحظات.',
  host_unavailable: 'هذا التطبيق لا يدعم حفظ الملفات. افتح الصفحة من متصفح على الحاسوب.',
};

globalThis.tanfeedhPlatform = {
  async saveFile(name, blob) {
    const d = await downloads();
    if (d) {
      try { await d.save({ filename: name, data: blob }); } catch (err) {
        if (err?.code === 'declined') return;
        throw new Error(DOWNLOAD_ERRORS[err?.code] || 'تعذّر حفظ الملف في هذا العرض.');
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.append(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  },
  /** داخل عارض claude.ai (حيث تُمنع نافذة الطباعة): يحفظ التقرير كملف HTML جاهز للطباعة أو PDF */
  async printReport(reportHtml, title) {
    const css = (await Promise.all(['css/tokens.css', 'css/components.css'].map((p) => realFetch(p).then((r) => r.text()).catch(() => '')))).join('\n');
    const doc = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>${title.replace(/[<>&"]/g, '')}</title>
<style>${css}
body{background:#fff;margin:0;padding:24px;font-family:"IBM Plex Sans Arabic","Noto Sans Arabic","Segoe UI",Tahoma,sans-serif}
.report-doc{max-width:1200px;margin:0 auto}
@media print{body{padding:0}}</style></head><body>${reportHtml}</body></html>`;
    await this.saveFile(`${title}.html`, new Blob([doc], { type: 'text/html' }));
  },
};

// على موقع مستقل تعمل نافذة الطباعة العادية، فلا حاجة لبديل الحفظ
if (!window.claude?.use) delete globalThis.tanfeedhPlatform.printReport;

// شريط نسخة الويب
const bar = document.createElement('div');
bar.className = 'web-bar';
bar.setAttribute('role', 'note');
bar.innerHTML = `<span><b>نسخة الويب التجريبية</b> — ${persistent
  ? 'البيانات محفوظة في هذا المتصفح فقط ولا تُشارك مع مستخدمين آخرين.'
  : 'هذا المتصفح لا يسمح بالتخزين الدائم: ستُفقد البيانات عند تحديث الصفحة.'}</span>
  <button type="button" id="webReset">مسح بيانات التجربة</button>`;
document.body.prepend(bar);
document.documentElement.classList.add('has-web-bar');
bar.querySelector('#webReset').addEventListener('click', async () => {
  const { confirmDialog } = await import('../ui/components/dialog.js');
  const ok = await confirmDialog({
    title: 'مسح بيانات التجربة',
    message: 'سيُحذف كل ما أدخلته في نسخة الويب من هذا المتصفح (الملفات، المستخدمون، السجل، الإعدادات) ويعود النظام لحالته الأولى.',
    confirmLabel: 'مسح البيانات', danger: true,
  });
  if (!ok) return;
  resetBackend();
  location.hash = '#login';
  location.reload();
});

await import('../app.js');
