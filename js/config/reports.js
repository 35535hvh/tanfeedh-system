/**
 * أنواع التقارير الإدارية — مشترك بين الخادم والواجهة
 * filter: معايير الاستعلام نفسها المستخدمة في البحث (buildFilter في الخادم)
 */
export const REPORT_TYPES = Object.freeze([
  { value: 'all', title: 'تقرير بجميع الملفات', filter: {} },
  { value: 'grave', title: 'تقرير القضايا الجسيمة', filter: { caseType: 'grave' } },
  { value: 'non_grave', title: 'تقرير القضايا غير الجسيمة', filter: { caseType: 'non_grave' } },
  { value: 'judgment_primary', title: 'تقرير الأحكام الابتدائية', filter: { documentType: 'judgment', subtype: 'primary' } },
  { value: 'judgment_appeal', title: 'تقرير الأحكام الاستئنافية', filter: { documentType: 'judgment', subtype: 'appeal' } },
  { value: 'judgment_supreme', title: 'تقرير الأحكام العليا', filter: { documentType: 'judgment', subtype: 'supreme' } },
  { value: 'decisions', title: 'تقرير القرارات', filter: { documentType: 'decision' } },
  { value: 'admin_orders', title: 'تقرير الأوامر الإدارية', filter: { documentType: 'admin_order' } },
  { value: 'by_location', title: 'تقرير الملفات حسب مواقع الأرشيف', filter: {}, groupBy: 'fileLocation' },
]);

export const findReportType = (v) => REPORT_TYPES.find((r) => r.value === v) || null;
