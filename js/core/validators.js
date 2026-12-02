/**
 * التحقق من صحة بيانات ملف القضية (Validation)
 * ------------------------------------------------------------
 * دالة نقية (pure function) لا تعتمد على الواجهة ولا على التخزين،
 * فيمكن استخدامها لاحقاً كما هي في الخادم (Node.js) عند إضافة قاعدة بيانات.
 */
import {
  DEFAULT_YEAR_CALENDAR,
  LIMITS,
  findCaseType,
  findDocumentType,
  findYearCalendar,
} from '../config/caseFile.schema.js';
import { collapseSpaces, currentHijriYear, toLatinDigits } from './text.js';

// الحروف العربية والحركات والمسافات فقط
const ARABIC_NAME_RE = /^[ء-يً-ْٰ-ۓ ]+$/u;

/**
 * @param {object} input القيم الخام من النموذج
 * @param {{ now?: Date }} [options]
 * @returns {{ valid: boolean, errors: Record<string,string>, value: object }}
 */
export function validateCaseFile(input = {}, { now = new Date() } = {}) {
  const errors = {};
  const maxYear = now.getFullYear();

  // أ- اسم صاحب القضية
  const ownerName = collapseSpaces(input.ownerName);
  if (!ownerName) {
    errors.ownerName = 'يرجى إدخال اسم صاحب القضية.';
  } else if (ownerName.length > LIMITS.ownerNameMaxLength) {
    errors.ownerName = `اسم صاحب القضية أطول من المسموح (${LIMITS.ownerNameMaxLength} حرفاً).`;
  } else if (!ARABIC_NAME_RE.test(ownerName)) {
    errors.ownerName = 'يُقبل في اسم صاحب القضية الحروف العربية والمسافات فقط.';
  } else if (ownerName.split(' ').length < LIMITS.ownerNameMinParts) {
    errors.ownerName = 'يرجى إدخال الاسم الرباعي لصاحب القضية (أربعة أجزاء على الأقل).';
  }

  // ب- رقم القضية
  const caseNumberRaw = toLatinDigits(input.caseNumber).trim();
  let caseNumber = null;
  if (!caseNumberRaw) {
    errors.caseNumber = 'يرجى إدخال رقم القضية.';
  } else if (!/^\d+$/.test(caseNumberRaw)) {
    errors.caseNumber = 'رقم القضية يجب أن يتكون من أرقام فقط.';
  } else if (caseNumberRaw.length > LIMITS.caseNumberMaxDigits) {
    errors.caseNumber = 'رقم القضية أطول من المسموح.';
  } else if (Number(caseNumberRaw) <= 0) {
    errors.caseNumber = 'رقم القضية يجب أن يكون أكبر من صفر.';
  } else {
    caseNumber = Number(caseNumberRaw);
  }

  // ب- سنة القضية (ميلادي أو هجري)
  const caseYearCalendar = String(input.caseYearCalendar || DEFAULT_YEAR_CALENDAR);
  const isHijri = caseYearCalendar === 'hijri';
  const yearMin = isHijri ? LIMITS.hijriYearMin : LIMITS.caseYearMin;
  const yearMax = isHijri ? currentHijriYear(now) : maxYear;
  const calLabel = isHijri ? 'هجرية' : 'ميلادية';
  const caseYearRaw = toLatinDigits(input.caseYear).trim();
  let caseYear = null;
  if (!findYearCalendar(caseYearCalendar)) {
    errors.caseYear = 'يرجى اختيار تقويم السنة (ميلادي أو هجري).';
  } else if (!caseYearRaw) {
    errors.caseYear = 'يرجى إدخال سنة القضية.';
  } else if (!/^\d{4}$/.test(caseYearRaw)) {
    errors.caseYear = `سنة القضية يجب أن تتكون من أربعة أرقام، مثل ${isHijri ? '1420' : '2000'}.`;
  } else {
    const y = Number(caseYearRaw);
    if (!isHijri && y >= LIMITS.hijriYearMin && y <= currentHijriYear(now)) {
      errors.caseYear = 'تبدو هذه السنة هجرية؛ اختر «هجري» أو أدخل السنة بالميلادي.';
    } else if (isHijri && y >= LIMITS.caseYearMin) {
      errors.caseYear = 'تبدو هذه السنة ميلادية؛ اختر «ميلادي» أو أدخل السنة بالهجري.';
    } else if (y < yearMin || y > yearMax) {
      errors.caseYear = `السنة ال${calLabel} يجب أن تكون بين ${yearMin} و${yearMax}.`;
    } else {
      caseYear = y;
    }
  }

  // ج- نوع القضية
  const caseType = String(input.caseType ?? '');
  if (!findCaseType(caseType)) {
    errors.caseType = 'يرجى اختيار نوع القضية (جسيم أو غير جسيم).';
  }

  // د- موقع الملف
  const fileLocation = collapseSpaces(input.fileLocation);
  if (!fileLocation) {
    errors.fileLocation = 'يرجى إدخال موقع الملف.';
  } else if (fileLocation.length > LIMITS.fileLocationMaxLength) {
    errors.fileLocation = `موقع الملف أطول من المسموح (${LIMITS.fileLocationMaxLength} حرفاً).`;
  }

  // نوع المستند التنفيذي + التصنيف الفرعي المرتبط به
  const documentType = String(input.documentType ?? '');
  const documentSubtype = String(input.documentSubtype ?? '');
  const docDef = findDocumentType(documentType);
  if (!docDef) {
    errors.documentType = 'يرجى اختيار نوع المستند التنفيذي (حكم، قرار، أمر إداري).';
  } else if (!documentSubtype) {
    errors.documentSubtype = `يرجى اختيار ${docDef.subtypeTitle}.`;
  } else if (!docDef.subtypes.some((s) => s.value === documentSubtype)) {
    // منع تسجيل بيانات متعارضة (مثلاً: قرار + درجة حكم)
    errors.documentSubtype = `الخيار المحدد لا يتبع ${docDef.subtypeTitle}.`;
  }

  const valid = Object.keys(errors).length === 0;
  return {
    valid,
    errors,
    value: valid
      ? { ownerName, caseNumber, caseYear, caseYearCalendar, caseType, fileLocation, documentType, documentSubtype }
      : null,
  };
}
