/**
 * ترقيم الصفحات + اختيار عدد السجلات المعروضة
 */
import { num } from '../format.js';
import { svg } from '../icons.js';

export const PAGE_SIZES = [10, 25, 50, 100];

function pageList(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out = [];
  sorted.forEach((p, i) => { if (i && p - sorted[i - 1] > 1) out.push('…'); out.push(p); });
  return out;
}

export function renderPagination(container, { page, pageSize, total, onPage, onPageSize }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  container.innerHTML = `
    <div class="pager">
      <div class="pager-info">عرض <b>${num(from)}</b>–<b>${num(to)}</b> من <b>${num(total)}</b></div>
      <nav class="pager-pages" aria-label="ترقيم الصفحات">
        <button type="button" class="pg-btn" data-p="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="الصفحة السابقة">${svg('chevronRight')}</button>
        ${pageList(page, pages).map((p) => (p === '…'
    ? '<span class="pg-gap">…</span>'
    : `<button type="button" class="pg-btn ${p === page ? 'active' : ''}" data-p="${p}" ${p === page ? 'aria-current="page"' : ''}>${num(p)}</button>`)).join('')}
        <button type="button" class="pg-btn" data-p="${page + 1}" ${page >= pages ? 'disabled' : ''} aria-label="الصفحة التالية">${svg('chevronLeft')}</button>
      </nav>
      <label class="pager-size">عدد السجلات
        <select>${PAGE_SIZES.map((s) => `<option value="${s}" ${s === pageSize ? 'selected' : ''}>${s}</option>`).join('')}</select>
      </label>
    </div>`;
  container.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => onPage(Number(b.dataset.p))));
  container.querySelector('select').addEventListener('change', (e) => onPageSize(Number(e.target.value)));
}
