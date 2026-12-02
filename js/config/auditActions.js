/**
 * أنواع العمليات المسجّلة في سجل العمليات — مشترك بين الخادم والواجهة
 */
export const AUDIT_ACTIONS = Object.freeze({
  'auth.login': 'تسجيل الدخول',
  'auth.logout': 'تسجيل الخروج',
  'auth.login_failed': 'محاولة دخول فاشلة',
  'file.create': 'إضافة ملف',
  'file.update': 'تعديل ملف',
  'file.location_change': 'تغيير موقع ملف',
  'file.delete': 'حذف ملف (نقل إلى سلة المحذوفات)',
  'file.restore': 'استعادة ملف من سلة المحذوفات',
  'file.purge': 'حذف ملف نهائياً',
  'file.import': 'استيراد ملفات من النسخة السابقة',
  'user.create': 'إضافة مستخدم',
  'user.update': 'تعديل بيانات مستخدم',
  'user.status': 'تعطيل أو تفعيل حساب',
  'user.password_reset': 'إعادة تعيين كلمة المرور',
  'settings.update': 'تعديل الإعدادات',
  'archive.create': 'إضافة موضع في الأرشيف',
  'archive.update': 'تعديل موضع في الأرشيف',
  'archive.delete': 'حذف موضع من الأرشيف',
  'backup.create': 'إنشاء نسخة احتياطية',
  'backup.restore': 'استعادة نسخة احتياطية',
  'report.export': 'تصدير تقرير',
});
