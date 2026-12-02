/**
 * التقارير والإحصائيات
 * ------------------------------------------------------------
 * - تسعة تقارير إدارية، مع نطاق زمني (تاريخ تسجيل الملف في النظام).
 * - معاينة رسمية بترويسة الجهة، قابلة للطباعة والحفظ PDF (من نافذة الطباعة بنفس التنسيق).
 * - تصدير Excel حقيقي (.xlsx) يُنشأ في الخادم باتجاه من اليمين لليسار.
 */
import { get, download } from '../../api/client.js';
import { REPORT_TYPES, findReportType } from '../../config/reports.js';
import {
  esc, num, caseRefHtml, caseTypeLabel, docTypeLabel, subtypeLabel, fmtDate, fmtDateTime, dayStartIso, dayEndIso,
} from '../format.js';
import { svg } from '../icons.js';

function reportHtml(r) {
  const range = r.from || r.to
    ? `من ${r.from ? fmtDate(r.from) : 'البداية'} إلى ${r.to ? fmtDate(r.to) : 'تاريخه'}`
    : 'جميع الفترات';
  const rowsHtml = (rows, offset = 0) => rows.map((f, i) => `<tr>
    <td class="col-serial">${num(offset + i + 1)}</td><td>${esc(f.ownerName)}</td><td class="col-ref">${caseRefHtml(f)}</td>
    <td>${esc(caseTypeLabel(f.caseType))}</td><td>${esc(docTypeLabel(f.documentType))}</td>
    <td>${esc(subtypeLabel(f.documentType, f.documentSubtype))}</td><td>${esc(f.fileLocation)}</td><td class="nowrap">${esc(fmtDate(f.createdAt))}</td></tr>`).join('');
  const head = `<thead><tr><th>م</th><th>اسم صاحب القضية</th><th>رقم القضية</th><th>نوع القضية</th><th>نوع المستند التنفيذي</th><th>التصنيف الفرعي</th><th>موقع الملف</th><th>تاريخ التسجيل</th></tr></thead>`;

  let tableBody;
  if (r.groups) {
    let offset = 0;
    tableBody = r.groups.map((g) => {
      const rows = r.rows.filter((f) => f.fileLocation === g.location);
      const html = `<tr class="group-row"><td colspan="8">${svg('pin')} ${esc(g.location)} <span>— ${num(g.count)} ملف</span></td></tr>${rowsHtml(rows, offset)}`;
      offset += rows.length;
      return html;
    }).join('');
  } else {
    tableBody = rowsHtml(r.rows);
  }

  return `
  <article class="report-doc" id="reportDoc">
    <header class="rd-head">
      <div class="rd-org">
        <p>الجمهورية اليمنية</p>
        <p>النيابة العامة</p>
        ${r.orgName ? `<p>${esc(r.orgName)}</p>` : ''}
        <p>قسم التنفيذ</p>
      </div>
      <span class="rd-seal" aria-hidden="true">${svg('scales')}</span>
      <div class="rd-meta">
        <p><span>تاريخ الإصدار:</span> ${esc(fmtDateTime(r.generatedAt))}</p>
        <p><span>أصدره:</span> ${esc(r.generatedBy.name || '')} (<bdi>${esc(r.generatedBy.userId)}</bdi>)</p>
      </div>
    </header>
    <h2 class="rd-title">${esc(r.title)}</h2>
    <div class="rd-summary">
      <span><b>الفترة:</b> ${esc(range)}</span>
      <span><b>عدد الملفات:</b> ${num(r.total)}</span>
      ${r.groups ? `<span><b>عدد المواقع:</b> ${num(r.groups.length)}</span>` : ''}
    </div>
    ${r.total ? `<table class="rd-table">${head}<tbody>${tableBody}</tbody></table>`
    : '<p class="rd-empty">لا توجد ملفات مطابقة لهذا التقرير في الفترة المحددة.</p>'}
    <footer class="rd-foot">نظام إدارة ملفات قسم التنفيذ — تقرير مستخرج آلياً من قاعدة البيانات</footer>
  </article>`;
}

export function renderReports(main, ctx) {
  main.innerHTML = `
    <div class="reports-layout">
      <section class="panel report-form">
        <header class="panel-head"><h2>إعداد التقرير</h2></header>
        <form id="repForm" novalidate>
          <fieldset class="field">
            <legend>نوع التقرير</legend>
            <div class="report-types">${REPORT_TYPES.map((t, i) => `
              <label class="rt"><input type="radio" name="type" value="${t.value}" ${i === 0 ? 'checked' : ''}><span>${esc(t.title)}</span></label>`).join('')}
            </div>
          </fieldset>
          <fieldset class="field">
            <legend>النطاق الزمني <span class="muted">(تاريخ تسجيل الملف — اختياري)</span></legend>
            <div class="date-range">
              <label>من<input type="date" name="from"></label>
              <label>إلى<input type="date" name="to"></label>
            </div>
            <p class="err" id="rangeErr"></p>
          </fieldset>
          <button type="submit" class="btn btn-primary btn-block">${svg('chart')}<span>عرض التقرير</span></button>
        </form>
      </section>
      <section class="report-preview">
        <div class="report-actions" id="repActions" hidden>
          <button type="button" class="btn btn-ghost btn-sm" id="printBtn">${svg('print')}<span>طباعة</span></button>
          <button type="button" class="btn btn-ghost btn-sm" id="pdfBtn">${svg('pdf')}<span>تصدير PDF</span></button>
          <button type="button" class="btn btn-ghost btn-sm" id="xlsxBtn">${svg('sheet')}<span>تصدير Excel</span></button>
        </div>
        <div id="repBody"><div class="blank-state">${svg('chart')}<h2>اختر نوع التقرير</h2><p>حدد التقرير والفترة ثم اضغط «عرض التقرير».</p></div></div>
      </section>
    </div>`;

  const form = main.querySelector('#repForm');
  const body = main.querySelector('#repBody');
  const actions = main.querySelector('#repActions');
  let current = null;

  const params = () => ({
    from: dayStartIso(form.elements.from.value) || undefined,
    to: dayEndIso(form.elements.to.value) || undefined,
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = main.querySelector('#rangeErr');
    err.textContent = '';
    if (form.elements.from.value && form.elements.to.value && form.elements.from.value > form.elements.to.value) {
      err.textContent = 'تاريخ البداية يجب أن يكون قبل تاريخ النهاية.';
      return;
    }
    const type = form.elements.type.value;
    body.innerHTML = '<div class="state state-loading"><span class="spinner"></span><span>جارٍ إعداد التقرير…</span></div>';
    actions.hidden = true;
    try {
      current = { type, params: params(), data: await get(`/api/reports/${type}`, params()) };
      body.innerHTML = reportHtml(current.data);
      actions.hidden = false;
    } catch (error) {
      body.innerHTML = `<div class="state state-error">${svg('alert')}<span>${esc(error.message)}</span></div>`;
    }
  });

  // نسخة الويب لا تسمح بنافذة الطباعة داخل الصفحة: يُحفظ التقرير كملف جاهز للطباعة/PDF
  const platformPrint = async () => {
    const doc = main.querySelector('#reportDoc');
    if (!doc) return;
    try {
      await globalThis.tanfeedhPlatform.printReport(doc.outerHTML, current.data.title);
      ctx.toast.show('info', 'تم حفظ التقرير', ['افتح الملف المحفوظ ثم اطبعه أو احفظه PDF (Ctrl+P ← حفظ بصيغة PDF).']);
    } catch (err) { ctx.toast.show('error', 'تعذّر حفظ التقرير', [err.message]); }
  };
  main.querySelector('#printBtn').addEventListener('click', () => (globalThis.tanfeedhPlatform?.printReport ? platformPrint() : window.print()));
  main.querySelector('#pdfBtn').addEventListener('click', () => {
    if (globalThis.tanfeedhPlatform?.printReport) return platformPrint();
    ctx.toast.show('info', 'تصدير PDF', ['اختر «حفظ بصيغة PDF» (Save as PDF) كوجهة في نافذة الطباعة.']);
    setTimeout(() => window.print(), 400);
    return undefined;
  });
  main.querySelector('#xlsxBtn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (!current) return;
    btn.disabled = true;
    try {
      await download(`/api/reports/${current.type}/xlsx`, current.params, `${findReportType(current.type).title}.xlsx`);
    } catch (err) {
      ctx.toast.show('error', 'تعذّر التصدير', [err.message]);
    } finally {
      btn.disabled = false;
    }
  });
}
