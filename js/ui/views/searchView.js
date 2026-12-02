/**
 * البحث والاستعلام — معايير متعددة معاً، بحث جزئي في الأسماء، نتائج مرقّمة من الخادم.
 * يقبل معايير جاهزة من الرابط: #search/caseType=grave (تستخدمها بطاقات لوحة التحكم).
 */
import { get } from '../../api/client.js';
import { CASE_TYPES, DOCUMENT_TYPES, YEAR_CALENDARS } from '../../config/caseFile.schema.js';
import { renderTable, tableMessage } from '../components/table.js';
import { renderPagination } from '../components/pagination.js';
import { FILE_COLUMNS, fileActions, handleFileAction } from '../components/files.js';
import { esc, num, debounce } from '../format.js';
import { digitsOnly } from '../../core/text.js';
import { svg } from '../icons.js';
import { prefs } from '../prefs.js';

const subOptions = (doc) => DOCUMENT_TYPES.find((d) => d.value === doc).subtypes
  .map((s) => `<option value="${s.value}">${esc(s.label)}</option>`).join('');

const FIELDS = ['name', 'caseNumber', 'caseYear', 'calendar', 'caseType', 'judgment', 'decision', 'adminOrder', 'location'];

export function renderSearch(main, ctx) {
  main.innerHTML = `
    <section class="panel search-panel">
      <form id="searchForm" class="search-grid" novalidate autocomplete="off" role="search">
        <div class="field sg-name">
          <label for="s-name">اسم صاحب القضية</label>
          <div class="control has-icon">${svg('user')}<input id="s-name" name="name" type="text" placeholder="جزء من الاسم، مثل: أحمد منصر"></div>
        </div>
        <div class="field">
          <label for="s-caseNumber">رقم القضية</label>
          <input id="s-caseNumber" name="caseNumber" type="text" inputmode="numeric" dir="ltr" maxlength="10" placeholder="2">
        </div>
        <div class="field">
          <label for="s-caseYear">سنة القضية</label>
          <div class="input-pair">
            <input id="s-caseYear" name="caseYear" type="text" inputmode="numeric" dir="ltr" maxlength="4" placeholder="2000">
            <select name="calendar" aria-label="تقويم السنة"><option value="">الكل</option>${YEAR_CALENDARS.map((c) => `<option value="${c.value}">${c.label}</option>`).join('')}</select>
          </div>
        </div>
        <div class="field">
          <label for="s-caseType">نوع القضية</label>
          <select id="s-caseType" name="caseType"><option value="">الكل</option>${CASE_TYPES.map((c) => `<option value="${c.value}">${c.label}</option>`).join('')}</select>
        </div>
        <div class="field">
          <label for="s-judgment">نوع الحكم</label>
          <select id="s-judgment" name="judgment"><option value="">—</option>${subOptions('judgment')}</select>
        </div>
        <div class="field">
          <label for="s-decision">نوع القرار</label>
          <select id="s-decision" name="decision"><option value="">—</option>${subOptions('decision')}</select>
        </div>
        <div class="field">
          <label for="s-adminOrder">نوع الأمر الإداري</label>
          <select id="s-adminOrder" name="adminOrder"><option value="">—</option>${subOptions('admin_order')}</select>
        </div>
        <div class="field sg-loc">
          <label for="s-location">موقع الملف</label>
          <div class="control has-icon">${svg('pin')}<input id="s-location" name="location" type="text" placeholder="جزء من الموقع، مثل: الخزانة A"></div>
        </div>
        <div class="search-actions">
          <button type="submit" class="btn btn-primary">${svg('search')}<span>بحث</span></button>
          <button type="button" class="btn btn-ghost" id="clearSearch">${svg('close')}<span>مسح المعايير</span></button>
        </div>
      </form>
      <p class="hint search-hint">${svg('info')} تُطبَّق المعايير معاً. إذا اخترت أكثر من نوع (حكم/قرار/أمر إداري) تظهر الملفات المطابقة لأيٍّ منها. البحث في الاسم والموقع جزئي ولا يتأثر بالهمزات والتشكيل.</p>
    </section>
    <section class="panel table-panel">
      <header class="panel-head"><h2>نتائج البحث</h2><span class="result-count" id="resultCount"></span></header>
      <div id="tbl"></div>
      <div id="pager"></div>
    </section>`;

  const form = main.querySelector('#searchForm');
  const tbl = main.querySelector('#tbl');
  const pager = main.querySelector('#pager');
  const countEl = main.querySelector('#resultCount');
  const state = { page: 1, pageSize: prefs.get('pageSize') || 25, sort: 'created', dir: 'desc' };
  let seq = 0;

  // معايير قادمة من الرابط
  if (ctx.param) {
    const p = new URLSearchParams(ctx.param);
    for (const k of FIELDS) if (p.has(k) && form.elements[k]) form.elements[k].value = p.get(k);
  }

  for (const n of ['caseNumber', 'caseYear']) {
    form.elements[n].addEventListener('input', (e) => {
      const c = digitsOnly(e.target.value);
      if (c !== e.target.value) e.target.value = c;
    });
  }

  const criteria = () => Object.fromEntries(FIELDS.map((k) => [k, String(form.elements[k].value || '').trim()]).filter(([, v]) => v));

  async function run() {
    const c = criteria();
    if (!Object.keys(c).length) {
      countEl.textContent = '';
      tbl.innerHTML = `<div class="blank-state small">${svg('search')}<p>حدد معياراً واحداً على الأقل لعرض النتائج.</p></div>`;
      pager.innerHTML = '';
      return;
    }
    if (c.caseYear && c.caseYear.length !== 4) return;
    const my = ++seq;
    tableMessage(tbl, 'loading', 'جارٍ البحث…');
    let data;
    try {
      data = await get('/api/files', { ...c, page: state.page, pageSize: state.pageSize, sort: state.sort, dir: state.dir });
    } catch (err) {
      if (my === seq) { tableMessage(tbl, 'error', err.message); pager.innerHTML = ''; }
      return;
    }
    if (my !== seq) return;
    countEl.textContent = `${num(data.total)} نتيجة`;
    renderTable(tbl, {
      columns: FILE_COLUMNS, rows: data.items, sort: state.sort, dir: state.dir,
      startIndex: (state.page - 1) * state.pageSize, caption: 'نتائج البحث',
      empty: 'لا توجد ملفات مطابقة لمعايير البحث.',
      onSort: (sort, dir) => { Object.assign(state, { sort, dir, page: 1 }); run(); },
      actions: fileActions(ctx.user),
      onAction: (a, row) => handleFileAction(a, row, ctx, run),
    });
    renderPagination(pager, {
      page: state.page, pageSize: state.pageSize, total: data.total,
      onPage: (p) => { state.page = p; run(); },
      onPageSize: (s) => { Object.assign(state, { pageSize: s, page: 1 }); prefs.set('pageSize', s); run(); },
    });
  }

  const live = debounce(() => { state.page = 1; run(); }, 350);
  form.addEventListener('input', live);
  form.addEventListener('change', live);
  form.addEventListener('submit', (e) => { e.preventDefault(); state.page = 1; run(); });
  main.querySelector('#clearSearch').addEventListener('click', () => { form.reset(); state.page = 1; run(); form.elements.name.focus(); });
  run();
}
