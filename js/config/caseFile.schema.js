/**
 * تعريف بنية ملف القضية (Case File Schema)
 * ------------------------------------------------------------
 * المصدر الوحيد للمسميات القانونية والخيارات المعتمدة.
 * أي واجهة أو تحقق أو قاعدة بيانات مستقبلية تقرأ من هنا،
 * فلا تتكرر المسميات في أكثر من مكان.
 *
 * القيم (value) رموز ثابتة بالإنجليزية تُخزَّن في قاعدة البيانات،
 * والمسميات (label) تُعرض كما وردت حرفياً في وثيقة المتطلبات.
 */

export const CASE_TYPES = Object.freeze([
  { value: 'grave', label: 'جسيم', code: 'ج.ج' },
  { value: 'non_grave', label: 'غير جسيم', code: 'غ.ج' },
]);

/** التقويم المستخدم في سنة القضية */
export const YEAR_CALENDARS = Object.freeze([
  { value: 'gregorian', label: 'ميلادي', suffix: '', placeholder: '2000' },
  { value: 'hijri', label: 'هجري', suffix: 'هـ', placeholder: '1420' },
]);
export const DEFAULT_YEAR_CALENDAR = 'gregorian';

export const DOCUMENT_TYPES = Object.freeze([
  {
    value: 'judgment',
    label: 'حكم',
    subtypeTitle: 'درجة الحكم',
    subtypes: Object.freeze([
      { value: 'primary', label: 'ابتدائي' },
      { value: 'appeal', label: 'استئنافي' },
      { value: 'supreme', label: 'عليا' },
    ]),
  },
  {
    value: 'decision',
    label: 'قرار',
    subtypeTitle: 'نوع القرار',
    subtypes: Object.freeze([
      { value: 'no_grounds_final', label: 'قرار بالا وجه نهائي' },
      { value: 'no_grounds_temporary', label: 'قرار بالا وجه مؤقت' },
    ]),
  },
  {
    value: 'admin_order',
    label: 'أمر إداري',
    subtypeTitle: 'نوع الأمر الإداري',
    subtypes: Object.freeze([
      { value: 'archive_final', label: 'أمر إداري بحفظ الأوراق نهائياً' },
      { value: 'archive_temporary', label: 'أمر إداري بحفظ الأوراق مؤقتاً' },
    ]),
  },
]);

/** مسميات الحقول كما تظهر للمستخدم وفي رسائل التحقق */
export const FIELD_LABELS = Object.freeze({
  ownerName: 'اسم صاحب القضية',
  caseNumber: 'رقم القضية',
  caseYear: 'سنة القضية',
  caseYearCalendar: 'تقويم السنة',
  caseType: 'نوع القضية',
  fileLocation: 'موقع الملف',
  documentType: 'نوع المستند التنفيذي',
  documentSubtype: 'التصنيف الفرعي',
});

/** ترتيب الحقول في النموذج (يُستخدم لتحديد أول حقل ناقص) */
export const FIELD_ORDER = Object.freeze([
  'ownerName',
  'caseNumber',
  'caseYear',
  'caseYearCalendar',
  'caseType',
  'fileLocation',
  'documentType',
  'documentSubtype',
]);

/** حدود تقنية للتحقق من سلامة الإدخال (ليست قواعد قانونية) */
export const LIMITS = Object.freeze({
  ownerNameMinParts: 4,
  ownerNameMaxLength: 150,
  caseNumberMaxDigits: 10,
  caseYearMin: 1900,
  hijriYearMin: 1300,
  fileLocationMaxLength: 200,
});

export const findDocumentType = (value) =>
  DOCUMENT_TYPES.find((t) => t.value === value) || null;

export const findYearCalendar = (value) =>
  YEAR_CALENDARS.find((c) => c.value === value) || null;

export const findCaseType = (value) =>
  CASE_TYPES.find((t) => t.value === value) || null;

/** عنوان الحقل الفرعي حسب نوع المستند المختار */
export const subtypeLabelFor = (documentType) =>
  findDocumentType(documentType)?.subtypeTitle || FIELD_LABELS.documentSubtype;
