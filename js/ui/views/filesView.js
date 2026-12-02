/**
 * سجل الملفات — جدول احترافي بترقيم صفحات وترتيب وتحديد عدد السجلات (من الخادم)،
 * مع تبويب سلة المحذوفات (استعادة / حذف نهائي حسب الصلاحيات).
 */
import { get, post, del, notifyDataChanged } from '../../api/client.js';
import { can } from '../../config/permissions.js';
import { renderTable, tableMessage } from '../components/table.js';
import { renderPagination } from '../components/pagination.js';
import { FILE_COLUMNS, fileActions, handleFileAction } from '../components/files.js';
import { confirmDialog } from '../components/dialog.js';
import { esc, num, caseRefHtml, caseTypeLabel, docTypeLabel, fmtDateTime } from '../format.js';
import { svg } from '../icons.js';
import { prefs } from '../prefs.js';
import { caseRefText } from '../../core/caseRef.js';

const TRASH_COLUMNS = [
  { key: 'serial', label: 'م', className: 'col-serial', cell: (_, i) => num(i + 1) },
  { key: 'ownerName', label: 'اسم صاحب القضية', sortKey: 'ownerName', className: 'col-name', cell: (r) => `<span class="cell-strong">${esc(r.ownerName)}</span>` },
  { key: 'caseRef', label: 'رقم القضية وسنتها', sortKey: 'caseRef', className: 'col-ref', cell: (r) => caseRefHtml(r) },
  { key: 'caseType', label: 'نوع القضية', cell: (r) => esc(caseTypeLabel(r.caseType)) },
  { key: 'documentType', label: 'نوع المستند التنفيذي', cell: (r) => esc(docTypeLabel(r.documentType)) },
  { key: 'deletedAt', label: 'تاريخ الحذف', sortKey: 'deleted', cell: (r) => esc(fmtDateTime(r.deletedAt)) },
  { key: 'deletedBy', label: 'حذفه', cell: (r) => `<bdi>${esc(r.deletedBy ?? '—')}</bdi>` },
];

export async function renderFiles(main, ctx) {
  const { user, toast } = ctx;
  const canTrash = can(user, 'files.delete') || can(user, 'trash.manage');
  const state = { tab: 'active', page: 1, pageSize: prefs.get('pageSize') || 25, sort: 'created', dir: 'desc' };

  main.innerHTML = `
    <div class="toolbar">
      <div class="tabs" role="tablist">
        <button type="button" role="tab" class="tab active" data-tab="active">${svg('folder')}<span>الملفات المسجلة</span><span class="tab-count" id="cActive">—</span></button>
        ${canTrash ? `<button type="button" role="tab" class="tab" data-tab="trash">${svg('trash')}<span>سلة المحذوفات</span><span class="tab-count" id="cTrash">—</span></button>` : ''}
      </div>
      ${can(user, 'files.create') ? `<a class="btn btn-primary btn-sm" href="#new-file">${svg('plus')}<span>إضافة ملف جديد</span></a>` : ''}
    </div>
    <p class="trash-note muted" id="trashNote" hidden>${svg('info')} الملفات المحذوفة لا تظهر في السجل أو الإحصائيات. ${can(user, 'trash.manage') ? 'يمكنك استعادتها أو حذفها نهائياً.' : 'الاستعادة والحذف النهائي لمن يملك صلاحية إدارة سلة المحذوفات.'}</p>
    <section class="panel table-panel">
      <div id="tbl"></div>
      <div id="pager"></div>
    </section>`;

  const tbl = main.querySelector('#tbl');
  const pager = main.querySelector('#pager');

  async function counts() {
    try {
      const s = await get('/api/stats');
      main.querySelector('#cActive').textContent = num(s.total);
      if (canTrash) main.querySelector('#cTrash').textContent = num(s.trash);
    } catch { /* العدادات اختيارية */ }
  }

  async function load() {
    tableMessage(tbl, 'loading', 'جارٍ تحميل الملفات…');
    const trash = state.tab === 'trash';
    let data;
    try {
      data = await get(trash ? '/api/trash' : '/api/files', { page: state.page, pageSize: state.pageSize, sort: state.sort, dir: state.dir });
    } catch (err) {
      tableMessage(tbl, 'error', err.message);
      pager.innerHTML = '';
      return;
    }
    const pages = Math.max(1, Math.ceil(data.total / state.pageSize));
    if (state.page > pages) { state.page = pages; return load(); }
    renderTable(tbl, {
      columns: trash ? TRASH_COLUMNS : FILE_COLUMNS,
      rows: data.items,
      sort: state.sort, dir: state.dir,
      startIndex: (state.page - 1) * state.pageSize,
      caption: trash ? 'سلة المحذوفات' : 'سجل الملفات',
      empty: trash ? 'سلة المحذوفات فارغة.' : 'لا توجد ملفات مسجلة بعد.',
      onSort: (sort, dir) => { Object.assign(state, { sort, dir, page: 1 }); load(); },
      actions: trash
        ? (can(user, 'trash.manage') ? [
          { key: 'restore', label: 'استعادة', icon: 'restore' },
          { key: 'purge', label: 'حذف نهائي', icon: 'trash', kind: 'danger' },
        ] : [])
        : fileActions(user),
      onAction: (action, row) => (trash ? trashAction(action, row) : handleFileAction(action, row, ctx, refresh)),
    });
    renderPagination(pager, {
      page: state.page, pageSize: state.pageSize, total: data.total,
      onPage: (p) => { state.page = p; load(); },
      onPageSize: (s) => { Object.assign(state, { pageSize: s, page: 1 }); prefs.set('pageSize', s); load(); },
    });
  }

  async function trashAction(action, row) {
    try {
      if (action === 'restore') {
        await post(`/api/trash/${encodeURIComponent(row.id)}/restore`);
        toast.show('success', 'تمت استعادة الملف', [`ملف القضية ${caseRefText(row)} عاد إلى سجل الملفات.`]);
      } else if (action === 'purge') {
        const ok = await confirmDialog({
          title: 'حذف نهائي',
          message: `سيُحذف ملف القضية «${caseRefText(row)}» باسم ${row.ownerName} نهائياً ولا يمكن استعادته. تبقى نسخة من بياناته في سجل العمليات.`,
          confirmLabel: 'حذف نهائي', danger: true,
        });
        if (!ok) return;
        await del(`/api/trash/${encodeURIComponent(row.id)}`);
        toast.show('success', 'تم الحذف النهائي');
      }
      notifyDataChanged();
      refresh();
    } catch (err) {
      toast.show('error', 'تعذّر تنفيذ العملية', [err.message]);
    }
  }

  function refresh() { counts(); load(); }

  main.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    if (state.tab === b.dataset.tab) return;
    main.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
    Object.assign(state, { tab: b.dataset.tab, page: 1, sort: b.dataset.tab === 'trash' ? 'deleted' : 'created', dir: 'desc' });
    main.querySelector('#trashNote').hidden = state.tab !== 'trash';
    load();
  }));

  refresh();
}
