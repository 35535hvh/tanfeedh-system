/**
 * تنسيق العرض: المسميات، التواريخ، الأرقام، والهروب من HTML.
 * أي بيانات قادمة من الخادم تمر عبر esc() قبل إدراجها في HTML.
 */
import { CASE_TYPES, DOCUMENT_TYPES, findDocumentType, findYearCalendar } from '../config/caseFile.schema.js';
import { caseRefParts } from '../core/caseRef.js';
import { findRole } from '../config/permissions.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const caseTypeLabel = (v) => CASE_TYPES.find((c) => c.value === v)?.label ?? '—';
export const docTypeLabel = (v) => findDocumentType(v)?.label ?? '—';
export const subtypeLabel = (doc, sub) => findDocumentType(doc)?.subtypes.find((s) => s.value === sub)?.label ?? '—';
export const subtypeTitle = (doc) => findDocumentType(doc)?.subtypeTitle ?? 'التصنيف الفرعي';
export const calendarLabel = (v) => findYearCalendar(v)?.label ?? 'ميلادي';
export const roleLabel = (v) => findRole(v)?.label ?? v;

export const ALL_SUBTYPES = DOCUMENT_TYPES.flatMap((d) => d.subtypes.map((s) => ({ ...s, documentType: d.value })));

const nf = new Intl.NumberFormat('en-US');
export const num = (n) => nf.format(n ?? 0);
export const pct = (part, total) => (total ? `${Math.round((part / total) * 1000) / 10}%` : '0%');

const dateFmt = new Intl.DateTimeFormat('ar-YE-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit' });
const dtFmt = new Intl.DateTimeFormat('ar-YE-u-nu-latn', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
export const fmtDate = (iso) => (iso ? dateFmt.format(new Date(iso)) : '—');
export const fmtDateTime = (iso) => (iso ? dtFmt.format(new Date(iso)) : '—');

export function fmtBytes(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** الرقم النهائي للقضية كـ HTML آمن: الجزء الرقمي معزول LTR + رمز نوع القضية */
export function caseRefHtml(file) {
  const { number, code } = caseRefParts(file);
  return `<span class="ref"><bdi dir="ltr">${esc(number)}</bdi>${code ? ` <span class="ref-code">${esc(code)}</span>` : ''}</span>`;
}

/** بداية/نهاية اليوم المحلي بصيغة ISO لنطاقات التاريخ */
export function dayStartIso(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
}
export function dayEndIso(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 23, 59, 59, 999).toISOString();
}

/** يطبّق العروض النسبية للأشرطة دون استخدام style داخل HTML (متوافق مع سياسة CSP) */
export function applyWidths(root) {
  root.querySelectorAll('[data-w]').forEach((el) => { el.style.width = `${el.dataset.w}%`; });
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}
