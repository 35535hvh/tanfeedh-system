/**
 * مكونات مشتركة لعرض ملفات القضايا: أعمدة الجدول، نافذة التفاصيل، الحذف.
 * تُستخدم في: سجل الملفات، البحث والاستعلام، دليل مواقع الأرشيف، لوحة التحكم.
 */
import { get, del, notifyDataChanged } from '../../api/client.js';
import { can } from '../../config/permissions.js';
import {
  esc, caseRefHtml, caseTypeLabel, docTypeLabel, subtypeLabel, subtypeTitle, fmtDateTime, calendarLabel, num,
} from '../format.js';
import { openDialog, confirmDialog } from './dialog.js';
import { svg } from '../icons.js';
import { caseRefText } from '../../core/caseRef.js';

/** أعمدة سجل الملفات بالترتيب المعتمد */
export const FILE_COLUMNS = [
  { key: 'serial', label: 'م', className: 'col-serial', cell: (_, i) => num(i + 1) },
  { key: 'ownerName', label: 'اسم صاحب القضية', sortKey: 'ownerName', className: 'col-name', cell: (r) => `<span class="cell-strong">${esc(r.ownerName)}</span>` },
  { key: 'caseRef', label: 'رقم القضية وسنتها', sortKey: 'caseRef', className: 'col-ref', cell: (r) => caseRefHtml(r) },
  { key: 'caseType', label: 'نوع القضية', sortKey: 'caseType', cell: (r) => `<span class="badge badge-${r.caseType === 'grave' ? 'grave' : 'plain'}">${esc(caseTypeLabel(r.caseType))}</span>` },
  { key: 'documentType', label: 'نوع المستند التنفيذي', sortKey: 'documentType', cell: (r) => esc(docTypeLabel(r.documentType)) },
  { key: 'documentSubtype', label: 'التصنيف الفرعي', sortKey: 'documentSubtype', className: 'col-sub', cell: (r) => esc(subtypeLabel(r.documentType, r.documentSubtype)) },
  { key: 'fileLocation', label: 'موقع الملف', sortKey: 'fileLocation', className: 'col-loc', cell: (r) => `<span class="loc">${svg('pin')}${esc(r.fileLocation)}</span>` },
];

export function fileActions(user) {
  return [
    { key: 'view', label: 'عرض التفاصيل', icon: 'eye' },
    can(user, 'files.edit') && { key: 'edit', label: 'تعديل', icon: 'edit' },
    can(user, 'files.delete') && { key: 'delete', label: 'حذف', icon: 'trash', kind: 'danger' },
  ].filter(Boolean);
}

/** معالج موحّد لإجراءات الصفوف */
export function handleFileAction(action, file, ctx, onChanged) {
  if (action === 'view') return openFileDetails(file.id, ctx, onChanged);
  if (action === 'edit') return ctx.navigate(`edit-file/${file.id}`);
  if (action === 'delete') return deleteFile(file, ctx, onChanged);
  return null;
}

export async function deleteFile(file, ctx, onChanged) {
  const ok = await confirmDialog({
    title: 'حذف ملف',
    message: `سيُنقل ملف القضية «${caseRefText(file)}» باسم ${file.ownerName} إلى سلة المحذوفات. يمكن استعادته لاحقاً.`,
    confirmLabel: 'نقل إلى سلة المحذوفات',
    danger: true,
  });
  if (!ok) return false;
  try {
    await del(`/api/files/${encodeURIComponent(file.id)}`);
    ctx.toast.show('success', 'تم نقل الملف إلى سلة المحذوفات');
    notifyDataChanged();
    onChanged?.();
    return true;
  } catch (err) {
    ctx.toast.show('error', 'تعذّر حذف الملف', [err.message]);
    return false;
  }
}

/** نافذة تفاصيل الملف: البيانات، سجل المواقع، السجلات المشابهة */
export async function openFileDetails(id, ctx, onChanged) {
  let data;
  try {
    data = await get(`/api/files/${encodeURIComponent(id)}`);
  } catch (err) {
    ctx.toast.show('error', 'تعذّر فتح الملف', [err.message]);
    return;
  }
  const f = data.file;
  const row = (label, value) => `<div class="dl-row"><dt>${esc(label)}</dt><dd>${value}</dd></div>`;
  const history = data.locationHistory.length
    ? `<ol class="timeline">${data.locationHistory.map((h) => `<li>
        <span class="tl-date">${esc(fmtDateTime(h.movedAt))}</span>
        <span>من <b>${esc(h.oldLocation)}</b> إلى <b>${esc(h.newLocation)}</b></span>
        <span class="tl-by">بواسطة المستخدم <bdi>${esc(h.movedBy ?? '—')}</bdi></span></li>`).join('')}</ol>`
    : '<p class="muted">لم يُنقل الملف منذ تسجيله.</p>';
  const dups = data.duplicates.length
    ? `<div class="notice notice-warn">${svg('warning')}<div><b>توجد سجلات أخرى بنفس رقم القضية وسنتها:</b>
        <ul>${data.duplicates.map((d) => `<li>${esc(d.ownerName)} — ${esc(d.fileLocation)}</li>`).join('')}</ul></div></div>`
    : '';

  const user = ctx.user;
  const actions = [{ label: 'إغلاق', kind: 'ghost' }];
  if (can(user, 'files.delete')) {
    actions.unshift({ label: 'حذف', kind: 'danger', icon: 'trash', onClick: async ({ close }) => { if (await deleteFile(f, ctx, onChanged)) close(); return false; } });
  }
  if (can(user, 'files.edit')) {
    actions.unshift({ label: 'تعديل', kind: 'primary', icon: 'edit', onClick: ({ close }) => { close(); ctx.navigate(`edit-file/${f.id}`); } });
  }

  openDialog({
    title: 'تفاصيل الملف',
    size: 'lg',
    body: `
      <div class="file-hero">
        <div><span class="muted">رقم القضية</span><div class="file-hero-ref">${caseRefHtml(f)}</div></div>
        <div><span class="muted">صاحب القضية</span><div class="file-hero-name">${esc(f.ownerName)}</div></div>
      </div>
      ${dups}
      <dl class="dl">
        ${row('نوع القضية', esc(caseTypeLabel(f.caseType)))}
        ${row('تقويم السنة', esc(calendarLabel(f.caseYearCalendar)))}
        ${row('نوع المستند التنفيذي', esc(docTypeLabel(f.documentType)))}
        ${row(subtypeTitle(f.documentType), esc(subtypeLabel(f.documentType, f.documentSubtype)))}
        ${row('موقع الملف', `<span class="loc">${svg('pin')}${esc(f.fileLocation)}</span>`)}
        ${row('تاريخ التسجيل', `${esc(fmtDateTime(f.createdAt))} — المستخدم <bdi>${esc(f.createdBy ?? '—')}</bdi>`)}
        ${f.updatedAt ? row('آخر تعديل', `${esc(fmtDateTime(f.updatedAt))} — المستخدم <bdi>${esc(f.updatedBy ?? '—')}</bdi>`) : ''}
      </dl>
      <h3 class="dlg-sub">${svg('history')} سجل مواقع الملف</h3>
      ${history}`,
    actions,
  });
}
