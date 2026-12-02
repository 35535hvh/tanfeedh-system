/**
 * إعدادات التطبيق العامة
 */
export const STORAGE_KEYS = Object.freeze({
  caseFiles: 'yemen-pp.execution.caseFiles',
  users: 'yemen-pp.execution.users',
  session: 'yemen-pp.execution.session',
});

export const SESSION = Object.freeze({
  // مدة صلاحية الجلسة. تنتهي أيضاً بتسجيل الخروج أو بإغلاق نافذة المتصفح.
  ttlMs: 8 * 60 * 60 * 1000,
});

export const PASSWORD_POLICY = Object.freeze({
  minLength: 8,
});

export const USER_ID_RULES = Object.freeze({
  pattern: /^\d{1,20}$/, // رقم المستخدم: أرقام فقط
});

export const BRAND = Object.freeze({
  systemName: 'نظام إدارة ملفات قسم التنفيذ',
  orgLine: 'النيابة العامة – الجمهورية اليمنية',
  // ضع مسار الشعار الرسمي هنا (مثل 'assets/logo.png') ليظهر بدل الرمز المؤقت
  logoSrc: null,
});
