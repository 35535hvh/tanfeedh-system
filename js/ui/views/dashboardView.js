/**
 * لوحة التحكم الرئيسية — إحصائيات حية من قاعدة البيانات
 * تتحدث تلقائياً عند أي إضافة أو تعديل أو حذف (في هذه النافذة أو غيرها) وكل 20 ثانية.
 */
import { get, post, onDataChanged, notifyDataChanged } from '../../api/client.js';
import { can } from '../../config/permissions.js';
import { CASE_TYPES, DOCUMENT_TYPES } from '../../config/caseFile.schema.js';
import { STORAGE_KEYS } from '../../config/app.config.js';
import { esc, num, pct, applyWidths, fmtDateTime } from '../format.js';
import { svg } from '../icons.js';

const CARDS = {
  hero: [
    { key: 'total', label: 'إجمالي الملفات المسجلة', icon: 'folder', q: '' },
    { key: 'grave', label: 'عدد القضايا الجسيمة', icon: 'alert', q: 'caseType=grave' },
    { key: 'non_grave', label: 'عدد القضايا غير الجسيمة', icon: 'file', q: 'caseType=non_grave' },
  ],
  groups: [
    { title: 'الأحكام', icon: 'scales', items: [
      { key: 'primary', label: 'الأحكام الابتدائية', q: 'judgment=primary' },
      { key: 'appeal', label: 'الأحكام الاستئنافية', q: 'judgment=appeal' },
      { key: 'supreme', label: 'الأحكام العليا', q: 'judgment=supreme' },
    ] },
    { title: 'القرارات', icon: 'file', items: [
      { key: 'no_grounds_final', label: 'القرارات بالا وجه النهائي', q: 'decision=no_grounds_final' },
      { key: 'no_grounds_temporary', label: 'القرارات بالا وجه المؤقت', q: 'decision=no_grounds_temporary' },
    ] },
    { title: 'الأوامر الإدارية', icon: 'archive', items: [
      { key: 'archive_final', label: 'الأوامر الإدارية بحفظ الأوراق نهائياً', q: 'adminOrder=archive_final' },
      { key: 'archive_temporary', label: 'الأوامر الإدارية بحفظ الأوراق مؤقتاً', q: 'adminOrder=archive_temporary' },
    ] },
  ],
};

function valueOf(stats, key) {
  if (key === 'total') return stats.total;
  if (key in stats.byCaseType) return stats.byCaseType[key];
  return stats.bySubtype[key] ?? 0;
}

function barRows(rows, total) {
  return rows.map((r) => {
    const w = total ? (r.value / total) * 100 : 0;
    return `<div class="bar-row" title="${esc(r.label)}: ${num(r.value)} (${pct(r.value, total)})">
      <span class="bar-label">${esc(r.label)}</span>
      <span class="bar-track"><span class="bar-fill" data-w="${w.toFixed(2)}"></span></span>
      <span class="bar-value"><b>${num(r.value)}</b><span>${pct(r.value, total)}</span></span>
    </div>`;
  }).join('');
}

function render(main, stats, ctx) {
  const link = (q) => (q ? `#search/${q}` : '#files');
  const hero = CARDS.hero.map((c, i) => `
    <a class="kpi ${i === 0 ? 'kpi-primary' : ''}" href="${link(c.q)}">
      <span class="kpi-icon">${svg(c.icon)}</span>
      <span class="kpi-label">${esc(c.label)}</span>
      <span class="kpi-value">${num(valueOf(stats, c.key))}</span>
      ${i ? `<span class="kpi-share">${pct(valueOf(stats, c.key), stats.total)} من الإجمالي</span>` : `<span class="kpi-share">${stats.trash ? `${num(stats.trash)} في سلة المحذوفات` : 'ملفات قائمة في النظام'}</span>`}
    </a>`).join('');

  const groups = CARDS.groups.map((g) => `
    <section class="stat-group">
      <h2 class="stat-group-title">${svg(g.icon)}${esc(g.title)}</h2>
      <div class="stat-group-cards">${g.items.map((c) => `
        <a class="kpi kpi-sm" href="${link(c.q)}">
          <span class="kpi-label">${esc(c.label)}</span>
          <span class="kpi-value">${num(valueOf(stats, c.key))}</span>
        </a>`).join('')}</div>
    </section>`).join('');

  const byCase = CASE_TYPES.map((c) => ({ label: c.label, value: stats.byCaseType[c.value] }));
  const byDoc = DOCUMENT_TYPES.map((d) => ({ label: d.label, value: stats.byDocumentType[d.value] }));
  const bySub = DOCUMENT_TYPES.map((d) => `<div class="bar-group"><span class="bar-group-title">${esc(d.label)}</span>${
    barRows(d.subtypes.map((s) => ({ label: s.label, value: stats.bySubtype[s.value] })), stats.total)}</div>`).join('');

  const empty = !stats.total
    ? `<div class="chart-empty">${svg('chart')}<span>لا توجد ملفات مسجلة بعد. ستظهر الرسوم البيانية بمجرد إضافة الملفات.</span>
       ${can(ctx.user, 'files.create') ? '<a class="btn btn-primary btn-sm" href="#new-file">إضافة ملف جديد</a>' : ''}</div>`
    : '';

  main.querySelector('#dashBody').innerHTML = `
    <div class="kpi-hero">${hero}</div>
    <div class="stat-groups">${groups}</div>
    <div class="charts">
      <section class="panel chart-panel">
        <header class="panel-head"><h2>توزيع الملفات حسب نوع القضية</h2></header>
        ${empty || `<div class="bars">${barRows(byCase, stats.total)}</div>`}
      </section>
      <section class="panel chart-panel">
        <header class="panel-head"><h2>توزيع الملفات حسب نوع المستند التنفيذي</h2></header>
        ${empty || `<div class="bars">${barRows(byDoc, stats.total)}</div>`}
      </section>
      <section class="panel chart-panel chart-wide">
        <header class="panel-head"><h2>توزيع الملفات حسب التصنيف الفرعي</h2><span class="muted">النسبة من إجمالي الملفات المسجلة</span></header>
        ${empty || `<div class="bars">${bySub}</div>`}
      </section>
    </div>`;
  applyWidths(main);
  main.querySelector('#lastUpdate').textContent = `آخر تحديث: ${fmtDateTime(new Date().toISOString())}`;
}

/** شريط استيراد الملفات المحفوظة في المتصفح من النسخة السابقة (قبل ربط قاعدة البيانات) */
function legacyBanner(main, ctx, refresh) {
  if (!can(ctx.user, 'files.create')) return;
  let items = [];
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEYS.caseFiles) || 'null');
    items = Array.isArray(data?.items) ? data.items : [];
    if (localStorage.getItem(`${STORAGE_KEYS.caseFiles}.imported`) === 'done') items = [];
  } catch { items = []; }
  if (!items.length) return;
  const box = main.querySelector('#legacy');
  box.hidden = false;
  box.innerHTML = `${svg('database')}<div><b>يوجد ${num(items.length)} ملف محفوظ في هذا المتصفح من النسخة السابقة للنظام.</b>
    <span>انقلها إلى قاعدة البيانات الموحّدة حتى تظهر لجميع المستخدمين. لا تُحذف النسخة المحلية، ولا تتكرر الملفات المستوردة مسبقاً.</span></div>
    <button type="button" class="btn btn-primary btn-sm" id="doImport">${svg('upload')}<span>استيراد إلى قاعدة البيانات</span></button>`;
  box.querySelector('#doImport').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const r = await post('/api/files/import-legacy', { items });
      localStorage.setItem(`${STORAGE_KEYS.caseFiles}.imported`, 'done');
      box.hidden = true;
      ctx.toast.show('success', 'تم الاستيراد', [`استُورد ${r.imported} ملف${r.skipped ? `، وتُجوهل ${r.skipped} مستورد مسبقاً` : ''}${r.invalid ? `، و${r.invalid} غير مكتمل` : ''}.`]);
      notifyDataChanged();
      refresh();
    } catch (err) {
      btn.disabled = false;
      ctx.toast.show('error', 'تعذّر الاستيراد', [err.message]);
    }
  });
}

export async function renderDashboard(main, ctx) {
  main.innerHTML = `
    <div class="page-intro">
      <p>إحصائيات حية من قاعدة البيانات الموحّدة. اضغط أي بطاقة لعرض الملفات المطابقة.</p>
      <span class="live-dot"><span class="dot"></span><span id="lastUpdate">جارٍ التحميل…</span></span>
    </div>
    <div class="notice notice-info legacy" id="legacy" hidden></div>
    <div id="dashBody"><div class="state state-loading"><span class="spinner"></span><span>جارٍ تحميل الإحصائيات…</span></div></div>`;

  let alive = true;
  const refresh = async () => {
    try {
      const stats = await get('/api/stats');
      if (alive) render(main, stats, ctx);
    } catch (err) {
      if (alive) main.querySelector('#dashBody').innerHTML = `<div class="state state-error">${svg('alert')}<span>${esc(err.message)}</span></div>`;
    }
  };
  await refresh();
  legacyBanner(main, ctx, refresh);
  const off = onDataChanged(refresh);
  const timer = setInterval(refresh, 20000);
  return () => { alive = false; off(); clearInterval(timer); };
}
