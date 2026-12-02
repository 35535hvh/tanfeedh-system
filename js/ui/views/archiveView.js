/**
 * دليل مواقع الأرشيف
 * ------------------------------------------------------------
 * 1) المواقع المسجلة للملفات: كل موقع فعلي مسجّل وعدد ملفاته، مع عرض الملفات الموجودة فيه.
 * 2) هيكل الأرشيف: شجرة مرنة (خزائن، رفوف، أقسام، جهات/مواضع...) دون فرض هندسة محددة.
 * 3) مساحة محجوزة للخريطة البصرية التفاعلية (تُفعَّل بعد اعتماد تفاصيل الأرشيف).
 */
import { get, post, put, del } from '../../api/client.js';
import { can } from '../../config/permissions.js';
import { renderTable, tableMessage } from '../components/table.js';
import { renderPagination } from '../components/pagination.js';
import { openDialog, confirmDialog, showFieldErrors } from '../components/dialog.js';
import { FILE_COLUMNS, fileActions, handleFileAction } from '../components/files.js';
import { esc, num, debounce } from '../format.js';
import { svg } from '../icons.js';

export function renderArchive(main, ctx) {
  main.innerHTML = `
    <div class="toolbar">
      <div class="tabs" role="tablist">
        <button type="button" role="tab" class="tab active" data-tab="locations">${svg('pin')}<span>مواقع الملفات المسجلة</span></button>
        <button type="button" role="tab" class="tab" data-tab="structure">${svg('layers')}<span>هيكل الأرشيف</span></button>
        <button type="button" role="tab" class="tab" data-tab="map">${svg('map')}<span>الخريطة التفاعلية</span></button>
      </div>
    </div>
    <div id="tabBody"></div>`;
  const body = main.querySelector('#tabBody');
  const tabs = { locations: () => locationsTab(body, ctx), structure: () => structureTab(body, ctx), map: () => mapTab(body) };
  main.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
    main.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
    tabs[b.dataset.tab]();
  }));
  tabs.locations();
}

// ---------------- المواقع المسجلة ----------------
function locationsTab(body, ctx) {
  body.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <h2>أين توجد الملفات؟</h2>
        <div class="control has-icon search-inline">${svg('search')}<input type="text" id="locQ" placeholder="ابحث عن موقع…" aria-label="بحث في المواقع"></div>
      </header>
      <p class="muted panel-sub">كل موقع مسجّل فعلياً في ملفات القضايا وعدد الملفات فيه. اضغط «عرض الملفات» لمعرفة ما يحتويه الموقع.</p>
      <div id="locList"></div>
      <div id="locPager"></div>
    </section>
    <section class="panel table-panel" id="locFiles" hidden>
      <header class="panel-head"><h2 id="locFilesTitle"></h2><button type="button" class="icon-btn" id="closeLoc" aria-label="إغلاق">${svg('close')}</button></header>
      <div id="locTbl"></div><div id="locTblPager"></div>
    </section>`;
  const list = body.querySelector('#locList');
  const pager = body.querySelector('#locPager');
  const state = { page: 1, pageSize: 25, q: '' };

  async function load() {
    tableMessage(list, 'loading', 'جارٍ التحميل…');
    try {
      const data = await get('/api/files/locations', { q: state.q, page: state.page, pageSize: state.pageSize });
      const max = Math.max(1, ...data.items.map((i) => i.count));
      list.innerHTML = data.items.length
        ? `<ul class="loc-list">${data.items.map((l) => `<li>
            <span class="loc-name">${svg('pin')}<span>${esc(l.location)}</span></span>
            <span class="loc-meter"><span class="bar-track"><span class="bar-fill" data-w="${((l.count / max) * 100).toFixed(1)}"></span></span><b>${num(l.count)}</b> ملف</span>
            <button type="button" class="btn btn-ghost btn-sm" data-loc="${esc(l.location)}">عرض الملفات</button></li>`).join('')}</ul>`
        : `<div class="empty">${svg('pin')}<span>${state.q ? 'لا توجد مواقع مطابقة.' : 'لا توجد ملفات مسجلة بعد.'}</span></div>`;
      list.querySelectorAll('[data-w]').forEach((el) => { el.style.width = `${el.dataset.w}%`; });
      list.querySelectorAll('[data-loc]').forEach((b) => b.addEventListener('click', () => showFiles(b.dataset.loc)));
      renderPagination(pager, {
        page: state.page, pageSize: state.pageSize, total: data.total,
        onPage: (p) => { state.page = p; load(); }, onPageSize: (s) => { state.pageSize = s; state.page = 1; load(); },
      });
    } catch (err) { tableMessage(list, 'error', err.message); }
  }

  const fstate = { page: 1, pageSize: 25, sort: 'ownerName', dir: 'asc', loc: '' };
  async function showFiles(loc) {
    if (loc !== undefined) Object.assign(fstate, { loc, page: 1 });
    const panel = body.querySelector('#locFiles');
    panel.hidden = false;
    body.querySelector('#locFilesTitle').textContent = `الملفات في: ${fstate.loc}`;
    const tbl = body.querySelector('#locTbl');
    tableMessage(tbl, 'loading', 'جارٍ التحميل…');
    try {
      const data = await get('/api/files', { locationExact: fstate.loc, page: fstate.page, pageSize: fstate.pageSize, sort: fstate.sort, dir: fstate.dir });
      renderTable(tbl, {
        columns: FILE_COLUMNS, rows: data.items, sort: fstate.sort, dir: fstate.dir, startIndex: (fstate.page - 1) * fstate.pageSize,
        onSort: (sort, dir) => { Object.assign(fstate, { sort, dir }); showFiles(); },
        actions: fileActions(ctx.user), onAction: (a, row) => handleFileAction(a, row, ctx, () => { load(); showFiles(); }),
      });
      renderPagination(body.querySelector('#locTblPager'), {
        page: fstate.page, pageSize: fstate.pageSize, total: data.total,
        onPage: (p) => { fstate.page = p; showFiles(); }, onPageSize: (s) => { fstate.pageSize = s; fstate.page = 1; showFiles(); },
      });
      if (loc !== undefined) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { tableMessage(tbl, 'error', err.message); }
  }
  body.querySelector('#closeLoc').addEventListener('click', () => { body.querySelector('#locFiles').hidden = true; });
  body.querySelector('#locQ').addEventListener('input', debounce((e) => { state.q = e.target.value.trim(); state.page = 1; load(); }, 300));
  load();
}

// ---------------- هيكل الأرشيف ----------------
function structureTab(body, ctx) {
  const manage = can(ctx.user, 'archive.manage');
  const types = ctx.settings.archiveNodeTypes;
  body.innerHTML = `
    <section class="panel">
      <header class="panel-head">
        <h2>هيكل الأرشيف</h2>
        ${manage ? `<button type="button" class="btn btn-primary btn-sm" id="addRoot">${svg('plus')}<span>إضافة موضع رئيسي</span></button>` : ''}
      </header>
      <p class="muted panel-sub">سجّل مواضع الحفظ كما هي في الأرشيف فعلياً. يمكن لأي موضع أن يحتوي مواضع أخرى (مثلاً: خزانة ← رف ← جهة). الأنواع المتاحة: ${types.map(esc).join('، ')} — وتُعدَّل من الإعدادات. تظهر هذه المسارات كاقتراحات عند إدخال موقع الملف.</p>
      <div id="tree"></div>
    </section>`;
  const tree = body.querySelector('#tree');
  let nodes = [];

  const pathOf = (n) => { const byId = new Map(nodes.map((x) => [x.id, x])); const p = []; let c = n; let g = 0; while (c && g++ < 20) { p.unshift(`${c.type} ${c.name}`); c = byId.get(c.parentId); } return p.join(' - '); };

  function branch(parentId, depth) {
    const kids = nodes.filter((n) => (n.parentId ?? null) === parentId);
    if (!kids.length) return '';
    return `<ul class="tree ${depth ? '' : 'tree-root'}">${kids.map((n) => `<li>
      <div class="tree-node">
        <span class="tree-type">${esc(n.type)}</span>
        <span class="tree-name">${esc(n.name)}</span>
        ${n.notes ? `<span class="tree-notes">${esc(n.notes)}</span>` : ''}
        <span class="tree-path" title="المسار الكامل">${esc(pathOf(n))}</span>
        ${manage ? `<span class="row-actions">
          <button type="button" class="icon-btn" data-act="add" data-id="${n.id}" title="إضافة موضع داخلي" aria-label="إضافة موضع داخل ${esc(n.name)}">${svg('plus')}</button>
          <button type="button" class="icon-btn" data-act="edit" data-id="${n.id}" title="تعديل" aria-label="تعديل ${esc(n.name)}">${svg('edit')}</button>
          <button type="button" class="icon-btn icon-btn-danger" data-act="del" data-id="${n.id}" title="حذف" aria-label="حذف ${esc(n.name)}">${svg('trash')}</button>
        </span>` : ''}
      </div>${branch(n.id, depth + 1)}</li>`).join('')}</ul>`;
  }

  async function load() {
    tableMessage(tree, 'loading', 'جارٍ التحميل…');
    try {
      nodes = (await get('/api/archive/nodes')).items;
      tree.innerHTML = nodes.length ? branch(null, 0)
        : `<div class="empty">${svg('layers')}<span>لم يُسجَّل هيكل الأرشيف بعد.${manage ? ' ابدأ بإضافة موضع رئيسي (مثل خزانة).' : ''}</span></div>`;
      tree.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
        const node = nodes.find((n) => n.id === Number(b.dataset.id));
        if (b.dataset.act === 'add') nodeDialog({ parent: node });
        if (b.dataset.act === 'edit') nodeDialog({ node });
        if (b.dataset.act === 'del') removeNode(node);
      }));
    } catch (err) { tableMessage(tree, 'error', err.message); }
  }

  function nodeDialog({ parent = null, node = null }) {
    const d = openDialog({
      title: node ? 'تعديل موضع' : parent ? `إضافة موضع داخل: ${pathOf(parent)}` : 'إضافة موضع رئيسي',
      size: 'sm',
      body: `<form class="dlg-form" novalidate>
        <div class="field"><label for="n-type">نوع الموضع</label>
          <select id="n-type" name="type">${types.map((t) => `<option ${node?.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
          <p class="err" data-err="type"></p></div>
        <div class="field"><label for="n-name">الاسم أو الرقم</label>
          <input id="n-name" name="name" type="text" maxlength="60" value="${esc(node?.name ?? '')}" placeholder="مثل: A أو 2 أو اليمنى">
          <p class="err" data-err="name"></p></div>
        <div class="field"><label for="n-notes">ملاحظات (اختياري)</label>
          <input id="n-notes" name="notes" type="text" maxlength="300" value="${esc(node?.notes ?? '')}"></div>
      </form>`,
      actions: [
        { label: 'إلغاء', kind: 'ghost' },
        { label: 'حفظ', kind: 'primary', icon: 'check', onClick: async ({ body: b }) => {
          const f = b.querySelector('form');
          const payload = { type: f.elements.type.value, name: f.elements.name.value, notes: f.elements.notes.value, parentId: parent?.id ?? null };
          try {
            if (node) await put(`/api/archive/nodes/${node.id}`, payload); else await post('/api/archive/nodes', payload);
            ctx.toast.show('success', 'تم حفظ الموضع');
            load();
            return true;
          } catch (err) {
            showFieldErrors(b, err.body?.errors || {});
            if (!err.body?.errors) ctx.toast.show('error', 'تعذّر الحفظ', [err.message]);
            return false;
          }
        } },
      ],
    });
    d.body.querySelector('#n-name').focus();
  }

  async function removeNode(node) {
    if (!(await confirmDialog({ title: 'حذف موضع', message: `حذف «${pathOf(node)}» من هيكل الأرشيف؟ لا يؤثر ذلك على بيانات الملفات.`, confirmLabel: 'حذف', danger: true }))) return;
    try { await del(`/api/archive/nodes/${node.id}`); ctx.toast.show('success', 'تم حذف الموضع'); load(); } catch (err) { ctx.toast.show('error', 'تعذّر الحذف', [err.message]); }
  }

  body.querySelector('#addRoot')?.addEventListener('click', () => nodeDialog({}));
  load();
}

// ---------------- الخريطة (مساحة محجوزة) ----------------
function mapTab(body) {
  body.innerHTML = `
    <section class="panel map-placeholder">
      <span class="exec-icon">${svg('map')}</span>
      <h2>الخريطة البصرية التفاعلية للخزائن والرفوف</h2>
      <p>مساحة مخصصة لعرض الأرشيف بصرياً وتحديد موضع أي ملف على الخريطة. تُفعَّل بعد اعتماد تفاصيل هندسة الأرشيف (المخطط، أبعاد الخزائن، وترتيب الرفوف)، وتعتمد على «هيكل الأرشيف» المسجّل في التبويب السابق.</p>
    </section>`;
}
