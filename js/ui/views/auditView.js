/**
 * سجل العمليات — للقراءة فقط. لا توجد في النظام أي وظيفة لتعديله أو حذفه،
 * وقاعدة البيانات نفسها ترفض ذلك.
 */
import { get } from '../../api/client.js';
import { AUDIT_ACTIONS } from '../../config/auditActions.js';
import { renderPagination } from '../components/pagination.js';
import { tableMessage } from '../components/table.js';
import { esc, fmtDateTime, dayStartIso, dayEndIso, debounce } from '../format.js';
import { digitsOnly } from '../../core/text.js';
import { svg } from '../icons.js';

const fmtVal = (v) => (Array.isArray(v) ? v.join('، ') : v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function detailsHtml(d) {
  if (!d) return '';
  if (Array.isArray(d.changes) && d.changes.length) {
    return `<table class="changes"><thead><tr><th>الحقل</th><th>قبل</th><th>بعد</th></tr></thead><tbody>${
      d.changes.map((c) => `<tr><td>${esc(c.field)}</td><td class="before">${esc(fmtVal(c.before))}</td><td class="after">${esc(fmtVal(c.after))}</td></tr>`).join('')}</tbody></table>`;
  }
  const labels = { role: 'نوع المستخدم', permissions: 'الصلاحيات', imported: 'المستورد', skipped: 'المتجاهل', invalid: 'غير مكتمل', safetyBackup: 'نسخة الأمان' };
  const rows = Object.entries(d).filter(([k]) => labels[k]).map(([k, v]) => `<tr><td>${esc(labels[k])}</td><td colspan="2">${esc(fmtVal(v))}</td></tr>`);
  if (d.file) rows.push(`<tr><td>بيانات الملف</td><td colspan="2">${esc(d.file.ownerName)} — ${esc(d.file.caseRef)} — ${esc(d.file.fileLocation)}</td></tr>`);
  return rows.length ? `<table class="changes"><tbody>${rows.join('')}</tbody></table>` : '';
}

export function renderAudit(main) {
  main.innerHTML = `
    <p class="notice notice-info">${svg('lock')}<span>سجل العمليات محمي: يوثّق العمليات المهمة تلقائياً، ولا يمكن لأي مستخدم تعديله أو حذفه.</span></p>
    <section class="panel">
      <form class="filters" id="auditFilters" novalidate>
        <label>العملية<select name="action"><option value="">كل العمليات</option>${Object.entries(AUDIT_ACTIONS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>رقم المستخدم<input type="text" name="userId" inputmode="numeric" dir="ltr" maxlength="20" placeholder="الكل"></label>
        <label>من<input type="date" name="from"></label>
        <label>إلى<input type="date" name="to"></label>
        <button type="reset" class="btn btn-ghost btn-sm">مسح</button>
      </form>
    </section>
    <section class="panel table-panel">
      <div id="log"></div>
      <div id="pager"></div>
    </section>`;

  const form = main.querySelector('#auditFilters');
  const log = main.querySelector('#log');
  const pager = main.querySelector('#pager');
  const state = { page: 1, pageSize: 50 };

  async function load() {
    tableMessage(log, 'loading', 'جارٍ التحميل…');
    try {
      const data = await get('/api/audit', {
        page: state.page, pageSize: state.pageSize, action: form.elements.action.value,
        userId: form.elements.userId.value, from: dayStartIso(form.elements.from.value), to: dayEndIso(form.elements.to.value),
      });
      log.innerHTML = data.items.length ? `<div class="table-wrap"><table class="data-table audit-table">
        <thead><tr><th>التاريخ والوقت</th><th>المستخدم</th><th>العملية</th><th>الوصف</th><th class="col-actions">التفاصيل</th></tr></thead>
        <tbody>${data.items.map((e) => `
          <tr>
            <td data-l="التاريخ والوقت" class="nowrap">${esc(fmtDateTime(e.at))}</td>
            <td data-l="المستخدم">${e.userId ? `${esc(e.userName || '')} <bdi class="muted">${esc(e.userId)}</bdi>` : '<span class="muted">—</span>'}</td>
            <td data-l="العملية"><span class="badge badge-act act-${esc(e.action.split('.')[0])}">${esc(AUDIT_ACTIONS[e.action] || e.action)}</span></td>
            <td data-l="الوصف">${esc(e.summary)}</td>
            <td data-l="التفاصيل" class="col-actions">${detailsHtml(e.details) ? `<button type="button" class="icon-btn" data-toggle="${e.id}" aria-expanded="false" aria-label="عرض التفاصيل">${svg('eye')}</button>` : ''}</td>
          </tr>
          ${detailsHtml(e.details) ? `<tr class="details-row" id="d-${e.id}" hidden><td colspan="5">${detailsHtml(e.details)}</td></tr>` : ''}`).join('')}
        </tbody></table></div>`
        : `<div class="empty">${svg('history')}<span>لا توجد عمليات مطابقة.</span></div>`;
      log.querySelectorAll('[data-toggle]').forEach((b) => b.addEventListener('click', () => {
        const row = log.querySelector(`#d-${b.dataset.toggle}`);
        row.hidden = !row.hidden;
        b.setAttribute('aria-expanded', String(!row.hidden));
      }));
      renderPagination(pager, {
        page: state.page, pageSize: state.pageSize, total: data.total,
        onPage: (p) => { state.page = p; load(); }, onPageSize: (s) => { state.pageSize = s; state.page = 1; load(); },
      });
    } catch (err) { tableMessage(log, 'error', err.message); }
  }

  form.elements.userId.addEventListener('input', (e) => { e.target.value = digitsOnly(e.target.value); });
  const reload = debounce(() => { state.page = 1; load(); }, 300);
  form.addEventListener('input', reload);
  form.addEventListener('change', reload);
  form.addEventListener('reset', () => setTimeout(reload, 0));
  load();
}
