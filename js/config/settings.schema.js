/**
 * تعريف الإعدادات العامة (Settings Schema) — مشترك بين الخادم والواجهة
 * ------------------------------------------------------------
 * إعدادات تقنية وتنظيمية فقط؛ لا تتضمن أي إعدادات قانونية أو إدارية غير معتمدة.
 * إعدادات المظهر محلية لكل متصفح (لا تُخزَّن في الخادم).
 */
export const SETTINGS_SECTIONS = Object.freeze([
  { key: 'system', title: 'إعدادات النظام الأساسية', icon: 'settings' },
  { key: 'archive', title: 'إعدادات الأرشيف', icon: 'archive' },
  { key: 'users', title: 'إعدادات المستخدمين', icon: 'users' },
  { key: 'backup', title: 'إعدادات النسخ الاحتياطي', icon: 'database' },
  { key: 'appearance', title: 'إعدادات المظهر', icon: 'palette' },
]);

export const SETTINGS = Object.freeze([
  {
    key: 'system.orgName', section: 'system', type: 'text', default: '', maxLength: 120,
    label: 'اسم النيابة', hint: 'يظهر في ترويسة التقارير المطبوعة والمصدّرة. اتركه فارغاً لعدم إظهاره.',
  },
  {
    key: 'archive.nodeTypes', section: 'archive', type: 'list', default: ['خزانة', 'رف', 'قسم', 'جهة / موضع'],
    maxItems: 12, maxLength: 40,
    label: 'أنواع مواضع الحفظ', hint: 'المسميات المتاحة عند بناء هيكل الأرشيف في «دليل مواقع الأرشيف». نوع في كل سطر.',
  },
  {
    key: 'users.sessionHours', section: 'users', type: 'int', default: 8, min: 1, max: 24,
    label: 'مدة صلاحية الجلسة (بالساعات)', hint: 'تنتهي الجلسة بعدها ويُطلب تسجيل الدخول من جديد.',
  },
  {
    key: 'users.passwordMinLength', section: 'users', type: 'int', default: 8, min: 8, max: 64,
    label: 'الحد الأدنى لطول كلمة المرور', hint: 'يُطبَّق عند إنشاء المستخدمين وإعادة تعيين كلمات المرور.',
  },
  {
    key: 'backup.autoEnabled', section: 'backup', type: 'bool', default: true,
    label: 'النسخ الاحتياطي التلقائي', hint: 'ينشئ الخادم نسخة من قاعدة البيانات تلقائياً.',
  },
  {
    key: 'backup.intervalHours', section: 'backup', type: 'int', default: 24, min: 1, max: 168,
    label: 'الفاصل بين النسخ التلقائية (بالساعات)',
  },
  {
    key: 'backup.keep', section: 'backup', type: 'int', default: 14, min: 1, max: 365,
    label: 'عدد النسخ التلقائية المحتفظ بها', hint: 'تُحذف النسخ التلقائية الأقدم بعد تجاوز هذا العدد. النسخ اليدوية لا تُحذف.',
  },
]);

export const SETTINGS_DEFAULTS = Object.freeze(
  Object.fromEntries(SETTINGS.map((s) => [s.key, s.default]))
);

/** التحقق من قيمة إعداد واحد. يعيد {ok, value} أو {ok:false, error} */
export function validateSetting(key, value) {
  const def = SETTINGS.find((s) => s.key === key);
  if (!def) return { ok: false, error: 'إعداد غير معروف.' };
  switch (def.type) {
    case 'text': {
      const v = String(value ?? '').replace(/\s+/g, ' ').trim();
      if (v.length > def.maxLength) return { ok: false, error: `${def.label}: أطول من المسموح.` };
      return { ok: true, value: v };
    }
    case 'int': {
      const n = Number(value);
      if (!Number.isInteger(n) || n < def.min || n > def.max) {
        return { ok: false, error: `${def.label}: يجب أن يكون رقماً صحيحاً بين ${def.min} و${def.max}.` };
      }
      return { ok: true, value: n };
    }
    case 'bool':
      return { ok: true, value: Boolean(value) };
    case 'list': {
      const arr = (Array.isArray(value) ? value : String(value ?? '').split('\n'))
        .map((s) => String(s).replace(/\s+/g, ' ').trim()).filter(Boolean);
      const uniq = [...new Set(arr)];
      if (!uniq.length) return { ok: false, error: `${def.label}: أدخل نوعاً واحداً على الأقل.` };
      if (uniq.length > def.maxItems || uniq.some((s) => s.length > def.maxLength)) {
        return { ok: false, error: `${def.label}: عدد أو طول غير مسموح.` };
      }
      return { ok: true, value: uniq };
    }
    default:
      return { ok: false, error: 'نوع إعداد غير مدعوم.' };
  }
}
