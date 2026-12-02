/**
 * جدول بيانات قابل لإعادة الاستخدام: ترتيب بالأعمدة، إجراءات لكل صف، حالة فارغة،
 * وعرض بطاقات على الهاتف (كل خلية تحمل اسم عمودها).
 *
 * columns: [{ key, label, sortKey?, cell(row, index) → HTML, className? }]
 * actions: [{ key, label, icon, kind?, show?(row) }]
 */
import { esc } from '../format.js';
import { svg } from '../icons.js';

export function renderTable(container, { columns, rows, sort, dir, onSort, actions = [], onAction, startIndex = 0, empty = 'لا توجد بيانات.', caption = '' }) {
  const head = columns.map((c) => {
    if (!c.sortKey || !onSort) return `<th scope="col" class="${c.className || ''}">${esc(c.label)}</th>`;
    const active = sort === c.sortKey;
    const aria = active ? (dir === 'asc' ? 'ascending' : 'descending') : 'none';
    return `<th scope="col" class="${c.className || ''}" aria-sort="${aria}">
      <button type="button" class="th-sort ${active ? 'active' : ''}" data-sort="${c.sortKey}">
        <span>${esc(c.label)}</span><span class="sort-ind" aria-hidden="true">${active ? (dir === 'asc' ? '▲' : '▼') : '↕'}</span>
      </button></th>`;
  }).join('') + (actions.length ? '<th scope="col" class="col-actions">الإجراءات</th>' : '');

  const body = rows.length
    ? rows.map((row, i) => `<tr data-id="${esc(row.id ?? '')}">${columns.map((c) =>
      `<td class="${c.className || ''}" data-l="${esc(c.label)}">${c.cell(row, startIndex + i)}</td>`).join('')}${
      actions.length ? `<td class="col-actions" data-l="الإجراءات"><div class="row-actions">${actions
        .filter((a) => !a.show || a.show(row))
        .map((a) => `<button type="button" class="icon-btn ${a.kind ? `icon-btn-${a.kind}` : ''}" data-action="${a.key}" data-id="${esc(row.id)}" title="${esc(a.label)}" aria-label="${esc(a.label)}">${svg(a.icon)}</button>`)
        .join('')}</div></td>` : ''}</tr>`).join('')
    : `<tr class="empty-row"><td colspan="${columns.length + (actions.length ? 1 : 0)}"><div class="empty">${svg('folder')}<span>${esc(empty)}</span></div></td></tr>`;

  container.innerHTML = `<div class="table-wrap"><table class="data-table">${caption ? `<caption class="sr-only">${esc(caption)}</caption>` : ''}<thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;

  container.querySelectorAll('[data-sort]').forEach((b) => b.addEventListener('click', () => {
    const key = b.dataset.sort;
    onSort(key, sort === key && dir === 'asc' ? 'desc' : 'asc');
  }));
  container.querySelectorAll('[data-action]').forEach((b) => b.addEventListener('click', () => {
    const row = rows.find((r) => String(r.id) === b.dataset.id);
    onAction?.(b.dataset.action, row);
  }));
}

/** حالة تحميل/خطأ داخل حاوية الجدول */
export function tableMessage(container, kind, text) {
  container.innerHTML = `<div class="state state-${kind}">${kind === 'loading' ? '<span class="spinner"></span>' : svg('alert')}<span>${esc(text)}</span></div>`;
}
