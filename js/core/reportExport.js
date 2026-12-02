/**
 * تحويل التقرير إلى ملف Excel — مشترك بين الخادم ونسخة الويب
 */
import { CASE_TYPES, findDocumentType } from '../config/caseFile.schema.js';
import { caseRefText } from './caseRef.js';
import { buildXlsx } from './xlsx.js';

const caseTypeLabel = (v) => CASE_TYPES.find((c) => c.value === v)?.label ?? v;
const docLabel = (v) => findDocumentType(v)?.label ?? v;
const subLabel = (d, s) => findDocumentType(d)?.subtypes.find((x) => x.value === s)?.label ?? s;
const TZ = (typeof process !== 'undefined' && process.env?.TZ) || 'Asia/Aden';
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { timeZone: TZ }) : '');

export function reportToXlsx(report) {
  const range = report.from || report.to
    ? `الفترة: من ${report.from ? fmtDate(report.from) : 'البداية'} إلى ${report.to ? fmtDate(report.to) : 'تاريخه'}`
    : 'الفترة: جميع الفترات';
  const titleRows = [
    report.title,
    ['الجمهورية اليمنية — النيابة العامة', report.orgName, 'قسم التنفيذ'].filter(Boolean).join(' — '),
    range,
    `عدد الملفات: ${report.total} — تاريخ الإصدار: ${fmtDate(report.generatedAt)} — أصدره: ${report.generatedBy.name || report.generatedBy.userId}`,
  ];
  const columns = [
    { label: 'م', width: 6 }, { label: 'اسم صاحب القضية', width: 32 }, { label: 'رقم القضية', width: 18 },
    { label: 'نوع القضية', width: 12 }, { label: 'نوع المستند التنفيذي', width: 16 }, { label: 'التصنيف الفرعي', width: 30 },
    { label: 'موقع الملف', width: 34 }, { label: 'تاريخ التسجيل', width: 14 },
  ];
  const rows = report.rows.map((r, i) => {
    return [i + 1, r.ownerName, caseRefText(r), caseTypeLabel(r.caseType), docLabel(r.documentType),
      subLabel(r.documentType, r.documentSubtype), r.fileLocation, fmtDate(r.createdAt)];
  });
  return buildXlsx({ sheetName: report.title, titleRows, columns, rows });
}
