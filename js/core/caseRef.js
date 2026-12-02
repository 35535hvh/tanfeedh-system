/**
 * الرقم النهائي للقضية (Case Reference)
 * الشكل: «رقم - سنة» ثم رمز نوع القضية، مثال: 2 - 2000 ج.ج  /  15 - 1420هـ غ.ج
 * يُعاد في جزأين لأن الجزء الرقمي يجب أن يُعرض داخل عزل اتجاه LTR
 * حتى لا ينقلب داخل النص العربي.
 */
import {
  DEFAULT_YEAR_CALENDAR,
  findCaseType,
  findYearCalendar,
} from '../config/caseFile.schema.js';

export function caseRefParts({ caseNumber, caseYear, caseYearCalendar, caseType } = {}) {
  const cal = findYearCalendar(caseYearCalendar) || findYearCalendar(DEFAULT_YEAR_CALENDAR);
  const n = caseNumber ? String(caseNumber) : '';
  const y = caseYear ? `${caseYear}${cal.suffix}` : '';
  return {
    number: n || y ? `${n || '—'} - ${y || '—'}` : '',
    code: findCaseType(caseType)?.code || '',
  };
}

/**
 * الرقم النهائي كنص داخل جملة عربية (سجل العمليات، الرسائل، Excel):
 * يُحاط الجزء الرقمي بعلامتي اتجاه (LRE…PDF) حتى لا ينقلب «7 - 2021» إلى «2021 - 7».
 */
export function caseRefText(values) {
  const { number, code } = caseRefParts(values);
  return [number ? `\u202A${number}\u202C` : '', code].filter(Boolean).join(' ');
}

/** النص الكامل للتخزين والعرض النصي */
export function formatCaseRef(values) {
  const { number, code } = caseRefParts(values);
  return [number, code].filter(Boolean).join(' ');
}
